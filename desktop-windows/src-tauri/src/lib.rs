use std::sync::Mutex;

use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{TrayIcon, TrayIconBuilder},
    AppHandle, Emitter, Manager, State,
};
use tauri_plugin_updater::UpdaterExt;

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
        update.download_and_install(|_, _| {}, || {}).await.map_err(|e| e.to_string())?;
        app.restart();
    }
    Ok(())
}

// ── Chrono dans la barre des menus (macOS) / zone de notification (Windows) ──

/// Icône créée quand un chrono tourne ou est en pause, retirée à l'arrêt.
struct TrayState(Mutex<Option<TrayIcon>>);

fn show_main_window(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

/// `title` : texte affiché (ex. « ⏱ 1:05 ») ; `None` = aucun chrono → icône retirée.
#[tauri::command]
fn set_tray_timer(
    app: AppHandle,
    state: State<'_, TrayState>,
    title: Option<String>,
    tooltip: Option<String>,
    paused: bool,
) -> Result<(), String> {
    let mut guard = state.0.lock().map_err(|e| e.to_string())?;

    let Some(title) = title else {
        if let Some(tray) = guard.take() {
            let _ = app.remove_tray_by_id(tray.id());
        }
        return Ok(());
    };

    let err = |e: tauri::Error| e.to_string();
    let label = MenuItem::with_id(&app, "label", tooltip.clone().unwrap_or_default(), false, None::<&str>).map_err(err)?;
    let toggle = MenuItem::with_id(&app, "toggle", if paused { "Reprendre" } else { "Pause" }, true, None::<&str>).map_err(err)?;
    let stop = MenuItem::with_id(&app, "stop", "Arrêter le chrono", true, None::<&str>).map_err(err)?;
    let open = MenuItem::with_id(&app, "open", "Ouvrir SheTime", true, None::<&str>).map_err(err)?;
    let sep1 = PredefinedMenuItem::separator(&app).map_err(err)?;
    let sep2 = PredefinedMenuItem::separator(&app).map_err(err)?;
    let menu = Menu::with_items(&app, &[&label, &sep1, &toggle, &stop, &sep2, &open]).map_err(err)?;

    if guard.is_none() {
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
        *guard = Some(builder.build(&app).map_err(err)?);
    }

    if let Some(tray) = guard.as_ref() {
        tray.set_menu(Some(menu)).map_err(err)?;
        #[cfg(target_os = "macos")]
        tray.set_title(Some(&title)).map_err(err)?;
        tray.set_tooltip(Some(tooltip.as_deref().unwrap_or(&title))).map_err(err)?;
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(TrayState(Mutex::new(None)))
        .invoke_handler(tauri::generate_handler![check_for_update, install_update, set_tray_timer])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
