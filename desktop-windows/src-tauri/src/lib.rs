use std::sync::Mutex;
use std::time::{Duration, Instant};

use tauri::{
    AppHandle, Emitter, Manager, State,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{TrayIcon, TrayIconBuilder},
};
use tauri_plugin_updater::UpdaterExt;

mod touchid;

#[tauri::command]
async fn check_for_update(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let updater = app.updater().map_err(|e| e.to_string())?;
    match updater.check().await {
        Ok(Some(update)) => Ok(Some(update.version.to_string())),
        Ok(None) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
async fn install_update(app: tauri::AppHandle) -> Result<(), String> {
    let updater = app.updater().map_err(|e| e.to_string())?;
    if let Some(update) = updater.check().await.map_err(|e| e.to_string())? {
        update
            .download_and_install(|_, _| {}, || {})
            .await
            .map_err(|e| e.to_string())?;
        app.restart();
    }
    Ok(())
}

// ── Chrono dans la barre des menus (macOS) / zone de notification (Windows) ──

/// Icône créée quand un chrono tourne ou est en pause, retirée à l'arrêt.
/// `running` : (instant de référence, secondes déjà écoulées à cet instant) —
/// le compte des secondes se fait ici, pas dans la page web (qui peut être
/// ralentie par macOS quand la fenêtre est cachée).
#[derive(Default)]
struct Tray {
    icon: Option<TrayIcon>,
    running: Option<(Instant, u64)>,
}
struct TrayState(Mutex<Tray>);

fn clock(sec: u64) -> String {
    format!("⏱ {}:{:02}:{:02}", sec / 3600, (sec % 3600) / 60, sec % 60)
}

/// Met à jour le titre chaque seconde tant qu'un chrono tourne.
fn spawn_ticker(app: AppHandle) {
    std::thread::spawn(move || {
        loop {
            std::thread::sleep(Duration::from_millis(1000 - (chrono_ms() % 1000)));
            // Copier puis relâcher le verrou avant de toucher l'icône (évite un
            // interblocage avec la commande qui tourne sur le thread principal).
            let snapshot = {
                let state = app.state::<TrayState>();
                let Ok(tray) = state.0.lock() else { continue };
                tray.icon.clone().zip(tray.running)
            };
            if let Some((icon, (at, base))) = snapshot {
                let text = clock(base + at.elapsed().as_secs());
                #[cfg(target_os = "macos")]
                let _ = icon.set_title(Some(&text));
                #[cfg(not(target_os = "macos"))]
                let _ = icon.set_tooltip(Some(&text));
            }
        }
    });
}

fn chrono_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn show_main_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// `title` : texte en pause (ex. « ⏸ 0:42:10 ») ; `elapsed` : secondes écoulées
/// d'un chrono qui tourne (le natif compte ensuite seul) ; rien = icône retirée.
#[tauri::command]
fn set_tray_timer(
    app: AppHandle,
    state: State<'_, TrayState>,
    title: Option<String>,
    tooltip: Option<String>,
    paused: bool,
    elapsed: Option<u64>,
) -> Result<(), String> {
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;

    guard.running = if paused {
        None
    } else {
        elapsed.map(|e| (Instant::now(), e))
    };
    let title = match (title, guard.running) {
        (Some(t), _) => t,
        (None, Some((_, base))) => clock(base),
        (None, None) => {
            if let Some(tray) = guard.icon.take() {
                let _ = app.remove_tray_by_id(tray.id());
            }
            return Ok(());
        }
    };

    let err = |e: tauri::Error| e.to_string();
    let label = MenuItem::with_id(
        &app,
        "label",
        tooltip.clone().unwrap_or_default(),
        false,
        None::<&str>,
    )
    .map_err(err)?;
    let toggle = MenuItem::with_id(
        &app,
        "toggle",
        if paused { "Reprendre" } else { "Pause" },
        true,
        None::<&str>,
    )
    .map_err(err)?;
    let stop =
        MenuItem::with_id(&app, "stop", "Arrêter le chrono", true, None::<&str>).map_err(err)?;
    let open =
        MenuItem::with_id(&app, "open", "Ouvrir Sheb’app", true, None::<&str>).map_err(err)?;
    let sep1 = PredefinedMenuItem::separator(&app).map_err(err)?;
    let sep2 = PredefinedMenuItem::separator(&app).map_err(err)?;
    let menu =
        Menu::with_items(&app, &[&label, &sep1, &toggle, &stop, &sep2, &open]).map_err(err)?;

    if guard.icon.is_none() {
        #[allow(unused_mut)]
        let mut builder = TrayIconBuilder::with_id("timer")
            .show_menu_on_left_click(true)
            .on_menu_event(|app, event| match event.id().as_ref() {
                "open" => show_main_window(app),
                "stop" => {
                    let _ = app.emit("tray-timer", "stop");
                }
                "toggle" => {
                    let _ = app.emit("tray-timer", "toggle");
                }
                _ => {}
            });
        // macOS : texte seul dans la barre des menus. Windows : une icône est nécessaire.
        #[cfg(not(target_os = "macos"))]
        if let Some(icon) = app.default_window_icon() {
            builder = builder.icon(icon.clone());
        }
        guard.icon = Some(builder.build(&app).map_err(err)?);
    }

    if let Some(tray) = guard.icon.as_ref() {
        tray.set_menu(Some(menu)).map_err(err)?;
        #[cfg(target_os = "macos")]
        tray.set_title(Some(&title)).map_err(err)?;
        tray.set_tooltip(Some(tooltip.as_deref().unwrap_or(&title)))
            .map_err(err)?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(TrayState(Mutex::new(Tray::default())))
        .setup(|app| {
            spawn_ticker(app.handle().clone());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            check_for_update,
            install_update,
            set_tray_timer,
            touchid::touch_id_available,
            touchid::touch_id_create,
            touchid::touch_id_sign
        ])
        // macOS : la croix cache la fenêtre au lieu de quitter (le chrono continue ;
        // on la rouvre via le Dock ou le menu du chrono). Cmd+Q quitte toujours.
        .on_window_event(|window, event| {
            #[cfg(target_os = "macos")]
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (window, event);
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // Clic sur l'icône du Dock : réafficher la fenêtre cachée.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                show_main_window(app);
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app, event);
        });
}
