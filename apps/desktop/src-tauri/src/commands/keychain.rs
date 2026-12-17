
// ---- Llavero del sistema: el token de GitHub nunca se guarda en archivos ----

pub(crate) fn keychain_entry(service: &str, account: &str) -> Result<keyring::Entry, String> {
    keyring::Entry::new(service, account).map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn keychain_set(service: String, account: String, secret: String) -> Result<(), String> {
    keychain_entry(&service, &account)?.set_password(&secret).map_err(|e| e.to_string())
}

#[tauri::command]
pub(crate) fn keychain_get(service: String, account: String) -> Result<Option<String>, String> {
    match keychain_entry(&service, &account)?.get_password() {
        Ok(p) => Ok(Some(p)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command]
pub(crate) fn keychain_delete(service: String, account: String) -> Result<(), String> {
    match keychain_entry(&service, &account)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}
