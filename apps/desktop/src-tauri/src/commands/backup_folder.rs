use tauri::{Manager, State};
use std::path::PathBuf;
use base64::Engine as _;

// ---- Respaldo en carpeta local (acotado a la carpeta elegida) y retorno de OAuth por bucle local ----

pub(crate) fn b64() -> base64::engine::GeneralPurpose { base64::engine::general_purpose::STANDARD }

/// Única carpeta de respaldo autorizada: la que la persona eligió en el diálogo nativo (se recuerda en la configuración de la app).
#[derive(Default)]
pub(crate) struct BackupFolder(pub(crate) std::sync::Mutex<Option<String>>);

pub(crate) fn backup_folder_file(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(super::app_fs::dir_from(app, "VNOTE_CONFIG_DIR", app.path().app_config_dir())?.join("backup-folder.txt"))
}

pub(crate) fn check_root(state: &State<BackupFolder>, root: &str) -> Result<(), String> {
    if vnote_db::backup_fs::is_authorized_root(state.0.lock().unwrap().as_deref(), root) { Ok(()) } else { Err("Carpeta de respaldo no autorizada".into()) }
}

/// Diálogo nativo para elegir la carpeta de respaldo; solo esa carpeta queda autorizada para los comandos `folder_*`.
#[tauri::command]
pub(crate) async fn pick_backup_folder(app: tauri::AppHandle, state: State<'_, BackupFolder>) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    let picked = tauri::async_runtime::spawn_blocking({ let app = app.clone(); move || app.dialog().file().blocking_pick_folder() }).await.map_err(|e| e.to_string())?;
    let Some(path) = picked else { return Ok(None) };
    let path = path.into_path().map_err(|e| e.to_string())?.to_string_lossy().to_string();
    let file = backup_folder_file(&app)?;
    vnote_db::fsutil::atomic_write(&file, &path)?;
    *state.0.lock().unwrap() = Some(path.clone());
    Ok(Some(path))
}

/// Al abrir la app: vuelve a autorizar la carpeta que la persona eligió antes (si `path` coincide con la guardada).
#[tauri::command]
pub(crate) fn restore_backup_folder(app: tauri::AppHandle, state: State<BackupFolder>, path: String) -> Result<bool, String> {
    let saved = vnote_db::fsutil::read_text(&backup_folder_file(&app)?)?
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());
    let matches = saved.as_deref() == Some(path.as_str())
        || vnote_db::backup_fs::is_authorized_root(saved.as_deref(), &path);
    if matches { *state.0.lock().unwrap() = Some(path); Ok(true) } else { Ok(false) }
}

/// Carpeta de respaldo por defecto: la que la persona eligió antes o, si no hay, `Documentos/<name>` (se crea y se autoriza).
#[tauri::command]
pub(crate) fn default_backup_folder(app: tauri::AppHandle, state: State<BackupFolder>, name: String) -> Result<String, String> {
    let file = backup_folder_file(&app)?;
    if let Some(saved) = vnote_db::fsutil::read_text(&file)?.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()) {
        *state.0.lock().unwrap() = Some(saved.clone());
        return Ok(saved);
    }
    if name.is_empty() || name.contains(['/', '\\']) || name.starts_with('.') { return Err("Nombre de carpeta no válido".into()); }
    let dir = app.path().document_dir().map_err(|e| e.to_string())?.join(&name);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let path = dir.to_string_lossy().to_string();
    vnote_db::fsutil::atomic_write(&file, &path)?;
    *state.0.lock().unwrap() = Some(path.clone());
    Ok(path)
}

#[tauri::command]
pub(crate) fn folder_read(state: State<BackupFolder>, root: String, rel: String) -> Result<Option<String>, String> {
    check_root(&state, &root)?;
    vnote_db::backup_fs::folder_read(std::path::Path::new(&root), &rel).map(|o| o.map(|b| b64().encode(b)))
}

#[tauri::command]
pub(crate) fn folder_write(state: State<BackupFolder>, root: String, rel: String, data: String) -> Result<(), String> {
    check_root(&state, &root)?;
    let bytes = b64().decode(data).map_err(|e| e.to_string())?;
    vnote_db::backup_fs::folder_write(std::path::Path::new(&root), &rel, &bytes)
}

#[tauri::command]
pub(crate) fn folder_remove(state: State<BackupFolder>, root: String, rel: String) -> Result<(), String> { check_root(&state, &root)?; vnote_db::backup_fs::folder_remove(std::path::Path::new(&root), &rel) }

#[tauri::command]
pub(crate) fn folder_list(state: State<BackupFolder>, root: String) -> Result<Vec<String>, String> { check_root(&state, &root)?; vnote_db::backup_fs::folder_list(std::path::Path::new(&root)) }
