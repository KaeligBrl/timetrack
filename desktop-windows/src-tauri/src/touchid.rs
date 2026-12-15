//! Touch ID (Mac) : la puce signe un défi du serveur après lecture de l'empreinte.
//! Ailleurs, `touch_id_available` répond non et l'app demande le mot de passe.

#[cfg(target_os = "macos")]
mod native {
    use std::ffi::{c_char, CStr, CString};

    unsafe extern "C" {
        fn tt_free(p: *mut c_char);
        fn tt_touchid_available() -> bool;
        fn tt_touchid_create() -> *mut c_char;
        fn tt_touchid_sign(blob: *const c_char, message: *const c_char, reason: *const c_char) -> *mut c_char;
    }

    fn take(p: *mut c_char) -> Result<String, String> {
        if p.is_null() {
            return Err("Touch ID indisponible".into());
        }
        // SAFETY : chaîne C valide allouée par le module Swift, libérée une seule fois ici.
        let s = unsafe {
            let s = CStr::from_ptr(p).to_string_lossy().into_owned();
            tt_free(p);
            s
        };
        s.strip_prefix("ok:").map(str::to_owned).ok_or_else(|| "Touch ID annulé ou refusé".into())
    }

    pub fn available() -> bool {
        unsafe { tt_touchid_available() }
    }
    pub fn create() -> Result<String, String> {
        take(unsafe { tt_touchid_create() })
    }
    pub fn sign(blob: String, message: String, reason: String) -> Result<String, String> {
        let c = |s: String| CString::new(s).map_err(|e| e.to_string());
        let (blob, message, reason) = (c(blob)?, c(message)?, c(reason)?);
        take(unsafe { tt_touchid_sign(blob.as_ptr(), message.as_ptr(), reason.as_ptr()) })
    }
}

#[cfg(not(target_os = "macos"))]
mod native {
    const NO: &str = "Touch ID n'existe que sur Mac";
    pub fn available() -> bool {
        false
    }
    pub fn create() -> Result<String, String> {
        Err(NO.into())
    }
    pub fn sign(_: String, _: String, _: String) -> Result<String, String> {
        Err(NO.into())
    }
}

#[tauri::command]
pub fn touch_id_available() -> bool {
    native::available()
}

/// Renvoie « clé protégée:clé publique » (base64).
#[tauri::command]
pub async fn touch_id_create() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(native::create).await.map_err(|e| e.to_string())?
}

/// Affiche la demande d'empreinte puis signe `message`. Bloquant, donc hors du fil principal.
#[tauri::command]
pub async fn touch_id_sign(blob: String, message: String, reason: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || native::sign(blob, message, reason)).await.map_err(|e| e.to_string())?
}
