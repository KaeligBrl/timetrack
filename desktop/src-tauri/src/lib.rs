mod supabase;

use supabase::{AuthResponse, Branch, Project, SupabaseConfig, TimeEntry};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager, State,
};
use std::sync::Mutex;
use std::time::{Instant, Duration};
use reqwest;

// ── État global ──────────────────────────────────────────────────────────────

pub struct AppState {
    pub config: Mutex<Option<SupabaseConfig>>,
    pub access_token: Mutex<Option<String>>,
    pub active_entry_id: Mutex<Option<String>>,
    pub popup_visible: Mutex<bool>,
    // Timestamp de la dernière fermeture par blur (anti-bounce avec clic tray)
    pub last_hidden_at: Mutex<Option<Instant>>,
}

impl Default for AppState {
    fn default() -> Self {
        Self {
            config: Mutex::new(None),
            access_token: Mutex::new(None),
            active_entry_id: Mutex::new(None),
            popup_visible: Mutex::new(false),
            last_hidden_at: Mutex::new(None),
        }
    }
}

// ── Commandes Tauri ──────────────────────────────────────────────────────────

#[tauri::command]
fn get_platform() -> String {
    #[cfg(target_os = "macos")]
    return "macos".to_string();
    #[cfg(target_os = "windows")]
    return "windows".to_string();
    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    return "other".to_string();
}

#[tauri::command]
async fn set_supabase_config(
    state: State<'_, AppState>,
    url: String,
    anon_key: String,
) -> Result<(), String> {
    let mut config = state.config.lock().map_err(|e| e.to_string())?;
    *config = Some(SupabaseConfig { url, anon_key, access_token: None });
    Ok(())
}

#[tauri::command]
async fn sign_in(
    state: State<'_, AppState>,
    email: String,
    password: String,
) -> Result<AuthResponse, String> {
    let url = {
        let config = state.config.lock().map_err(|e| e.to_string())?;
        let cfg = config.as_ref().ok_or("Supabase non configuré")?;
        format!("{}/auth/v1/token?grant_type=password", cfg.url)
    };

    let anon_key = {
        let config = state.config.lock().map_err(|e| e.to_string())?;
        config.as_ref().unwrap().anon_key.clone()
    };

    let client = reqwest::Client::new();
    let resp = client
        .post(&url)
        .header("apikey", &anon_key)
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({ "email": email, "password": password }))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Authentification échouée : {}", body));
    }

    let auth: AuthResponse = resp.json().await.map_err(|e| e.to_string())?;

    let mut token = state.access_token.lock().map_err(|e| e.to_string())?;
    *token = Some(auth.access_token.clone());

    Ok(auth)
}

#[tauri::command]
async fn get_projects(state: State<'_, AppState>) -> Result<Vec<Project>, String> {
    let (url, anon_key, token) = get_auth_headers(&state)?;
    let endpoint = format!("{}/rest/v1/projects?status=eq.active&select=id,name,status", url);

    let client = reqwest::Client::new();
    let resp = client
        .get(&endpoint)
        .header("apikey", &anon_key)
        .header("Authorization", format!("Bearer {}", token))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    resp.json::<Vec<Project>>().await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn get_branches(state: State<'_, AppState>, project_id: String) -> Result<Vec<Branch>, String> {
    let (url, anon_key, token) = get_auth_headers(&state)?;
    let endpoint = format!(
        "{}/rest/v1/branches?project_id=eq.{}&select=id,project_id,name,allocated_hours",
        url, project_id
    );

    let client = reqwest::Client::new();
    let resp = client
        .get(&endpoint)
        .header("apikey", &anon_key)
        .header("Authorization", format!("Bearer {}", token))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    resp.json::<Vec<Branch>>().await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn start_timer(
    state: State<'_, AppState>,
    branch_id: String,
) -> Result<TimeEntry, String> {
    let (url, anon_key, token) = get_auth_headers(&state)?;
    let endpoint = format!("{}/rest/v1/rpc/start_timer", url);

    let client = reqwest::Client::new();
    let resp = client
        .post(&endpoint)
        .header("apikey", &anon_key)
        .header("Authorization", format!("Bearer {}", token))
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({ "p_branch_id": branch_id }))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Impossible de démarrer le timer : {}", body));
    }

    let entries: Vec<TimeEntry> = resp.json().await.map_err(|e| e.to_string())?;
    let entry = entries.into_iter().next().ok_or("Aucune entrée retournée")?;

    let mut active = state.active_entry_id.lock().map_err(|e| e.to_string())?;
    *active = Some(entry.id.clone());

    Ok(entry)
}

#[tauri::command]
async fn stop_timer(state: State<'_, AppState>) -> Result<TimeEntry, String> {
    let (url, anon_key, token) = get_auth_headers(&state)?;
    let endpoint = format!("{}/rest/v1/rpc/stop_timer", url);

    let client = reqwest::Client::new();
    let resp = client
        .post(&endpoint)
        .header("apikey", &anon_key)
        .header("Authorization", format!("Bearer {}", token))
        .header("Content-Type", "application/json")
        .json(&serde_json::json!({}))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !resp.status().is_success() {
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Impossible d'arrêter le timer : {}", body));
    }

    let entries: Vec<TimeEntry> = resp.json().await.map_err(|e| e.to_string())?;
    let entry = entries.into_iter().next().ok_or("Aucun timer actif")?;

    let mut active = state.active_entry_id.lock().map_err(|e| e.to_string())?;
    *active = None;

    Ok(entry)
}

#[tauri::command]
async fn get_active_timer(state: State<'_, AppState>) -> Result<Option<TimeEntry>, String> {
    let (url, anon_key, token) = get_auth_headers(&state)?;
    let endpoint = format!(
        "{}/rest/v1/time_entries?ended_at=is.null&select=id,branch_id,user_id,started_at,ended_at,duration_seconds",
        url
    );

    let client = reqwest::Client::new();
    let resp = client
        .get(&endpoint)
        .header("apikey", &anon_key)
        .header("Authorization", format!("Bearer {}", token))
        .send()
        .await
        .map_err(|e| e.to_string())?;

    let entries: Vec<TimeEntry> = resp.json().await.map_err(|e| e.to_string())?;
    Ok(entries.into_iter().next())
}

#[tauri::command]
async fn open_main_window(app: AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.set_focus();
    } else {
        let _ = tauri::WebviewWindowBuilder::new(
            &app,
            "main",
            tauri::WebviewUrl::App("index.html".into()),
        )
        .title("TimeTrack")
        .inner_size(1280.0, 820.0)
        .center()
        .build();
    }
}

// Appelé depuis le blur JS — enregistre le timestamp de fermeture
#[tauri::command]
async fn hide_popup(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let mut visible = state.popup_visible.lock().map_err(|e| e.to_string())?;
    let mut last_hidden = state.last_hidden_at.lock().map_err(|e| e.to_string())?;
    if let Some(popup) = app.get_webview_window("popup") {
        let _ = popup.hide();
    }
    *visible = false;
    *last_hidden = Some(Instant::now());
    Ok(())
}

// Appelé depuis le clic tray — ignore si la popup vient d'être fermée par blur
#[tauri::command]
async fn toggle_popup(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let mut visible = state.popup_visible.lock().map_err(|e| e.to_string())?;
    let last_hidden = state.last_hidden_at.lock().map_err(|e| e.to_string())?;

    // Si fermée par blur il y a moins de 300ms, c'est le même clic tray → ne pas rouvrir
    let just_closed = last_hidden
        .map(|t| t.elapsed() < Duration::from_millis(300))
        .unwrap_or(false);

    if let Some(popup) = app.get_webview_window("popup") {
        if *visible || just_closed {
            let _ = popup.hide();
            *visible = false;
        } else {
            let _ = popup.show();
            let _ = popup.set_focus();
            *visible = true;
        }
    }
    Ok(())
}

// ── Helpers ──────────────────────────────────────────────────────────────────

fn get_auth_headers(state: &State<'_, AppState>) -> Result<(String, String, String), String> {
    let config = state.config.lock().map_err(|e| e.to_string())?;
    let cfg = config.as_ref().ok_or("Supabase non configuré")?;
    let url = cfg.url.clone();
    let anon_key = cfg.anon_key.clone();
    drop(config);

    let token_guard = state.access_token.lock().map_err(|e| e.to_string())?;
    let token = token_guard.as_ref().ok_or("Non connecté")?.clone();

    Ok((url, anon_key, token))
}

// ── Setup ────────────────────────────────────────────────────────────────────

fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let handle = app.handle();

    let open_i = MenuItem::with_id(handle, "open", "Ouvrir TimeTrack", true, None::<&str>)?;
    let sep = tauri::menu::PredefinedMenuItem::separator(handle)?;
    let quit_i = MenuItem::with_id(handle, "quit", "Quitter", true, None::<&str>)?;

    let menu = Menu::with_items(handle, &[&open_i, &sep, &quit_i])?;

    let _tray = TrayIconBuilder::new()
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle().clone();
                let state = app.state::<AppState>();
                let mut visible = state.popup_visible.lock().unwrap();
                let last_hidden = state.last_hidden_at.lock().unwrap();
                let just_closed = last_hidden
                    .map(|t| t.elapsed() < Duration::from_millis(300))
                    .unwrap_or(false);
                drop(last_hidden);
                if let Some(popup) = app.get_webview_window("popup") {
                    if *visible || just_closed {
                        let _ = popup.hide();
                        *visible = false;
                    } else {
                        let _ = popup.show();
                        let _ = popup.set_focus();
                        *visible = true;
                    }
                }
            }
        })
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    open_main_window(app).await;
                });
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .build(handle)?;

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState::default())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .setup(|app| {
            setup_tray(app)?;

            if let Some(popup) = app.get_webview_window("popup") {
                let _ = popup.show();
                let _ = popup.set_focus();
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_platform,
            set_supabase_config,
            sign_in,
            get_projects,
            get_branches,
            start_timer,
            stop_timer,
            get_active_timer,
            open_main_window,
            toggle_popup,
            hide_popup,
        ])
        .run(tauri::generate_context!())
        .expect("error while running TimeTrack desktop");
}
