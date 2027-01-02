use std::path::PathBuf;
use base64::Engine as _;
use tauri::Manager;
use vnote_db::fsutil;
use crate::b64;

// ---- Configuración y carpetas de la aplicación ----


pub fn dir_from(app: &tauri::AppHandle, env: &str, default: Result<PathBuf, tauri::Error>) -> Result<PathBuf, String> {
    // La variable de entorno permite aislar los datos en pruebas automáticas sin tocar los de la persona usuaria.
    match std::env::var(env) {
        Ok(v) if !v.is_empty() => Ok(PathBuf::from(v)),
        _ => default.map_err(|e| e.to_string()),
    }
    .map(|p| { let _ = app; p })
}

pub fn current_os() -> vnote_db::fsutil::Os {
    if cfg!(target_os = "windows") { vnote_db::fsutil::Os::Windows }
    else if cfg!(target_os = "macos") { vnote_db::fsutil::Os::MacOs }
    else { vnote_db::fsutil::Os::Linux }
}

pub fn data_dir_env() -> vnote_db::fsutil::DataDirEnv {
    let var = |k: &str| std::env::var_os(k).filter(|v| !v.is_empty()).map(PathBuf::from);
    vnote_db::fsutil::DataDirEnv {
        home: var(if cfg!(target_os = "windows") { "USERPROFILE" } else { "HOME" }),
        xdg_data_home: var("XDG_DATA_HOME"),
        appdata: var("APPDATA"),
    }
}

/// Carpeta de datos. En móvil solo vale la privada de la app: `HOME`/XDG no apuntan a un lugar escribible (spec 021, RF-2).
fn data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let standard = if cfg!(any(target_os = "android", target_os = "ios")) { None }
        else { vnote_db::fsutil::standard_data_dir(current_os(), &data_dir_env(), &app.config().identifier) };
    let default = match standard {
        Some(p) => Ok(p),
        None => app.path().app_data_dir(),
    };
    dir_from(app, "VNOTE_DATA_DIR", default)
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppDirs {
    data_dir: String,
}

#[tauri::command]
pub fn app_dirs(app: tauri::AppHandle) -> Result<AppDirs, String> {
    let dir = data_dir(&app)?;
    Ok(AppDirs { data_dir: dir.to_string_lossy().to_string() })
}

#[tauri::command]
pub fn config_read(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let dir = dir_from(&app, "VNOTE_CONFIG_DIR", app.path().app_config_dir())?;
    fsutil::read_text(&dir.join("config.json"))
}

#[tauri::command]
pub fn config_write(app: tauri::AppHandle, text: String) -> Result<(), String> {
    let dir = dir_from(&app, "VNOTE_CONFIG_DIR", app.path().app_config_dir())?;
    fsutil::atomic_write(&dir.join("config.json"), &text)
}

#[tauri::command]
pub fn path_exists(path: String) -> bool { std::path::Path::new(&path).exists() }

/// Guarda una exportación HTML en la carpeta de Descargas sin sobrescribir nada y devuelve la ruta final.
#[tauri::command]
pub fn export_save(app: tauri::AppHandle, file_name: String, content: String) -> Result<String, String> {
    let dir = dir_from(&app, "VNOTE_EXPORT_DIR", app.path().download_dir())?;
    vnote_db::fsutil::write_new_unique(&dir, &file_name, &content).map(|p| p.to_string_lossy().to_string())
}

/// Guarda una gráfica exportada (PNG, SVG o CSV, recibida en base64) en Descargas sin sobrescribir nada y devuelve la ruta final.
#[tauri::command]
pub fn export_save_file(app: tauri::AppHandle, file_name: String, base64: String) -> Result<String, String> {
    let bytes = b64().decode(base64.as_bytes()).map_err(|e| e.to_string())?;
    let dir = dir_from(&app, "VNOTE_EXPORT_DIR", app.path().download_dir())?;
    vnote_db::fsutil::write_new_unique_bytes(&dir, &file_name, &bytes, &["png", "svg", "csv"]).map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
pub fn workspace_remove(dir: String) -> Result<(), String> { fsutil::remove_workspace_files(std::path::Path::new(&dir)) }

// ---- Almacén local de estado en disco (`<app_data_dir>/state/`): evita el límite de ~5 MB de localStorage ----

fn state_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(data_dir(app)?.join("state"))
}

#[tauri::command]
pub fn state_fs_read(app: tauri::AppHandle, path: String) -> Result<Option<String>, String> {
    let dir = state_dir(&app)?;
    vnote_db::backup_fs::folder_read(&dir, &path).map(|o| o.map(|b| b64().encode(b)))
}

#[tauri::command]
pub fn state_fs_write(app: tauri::AppHandle, path: String, data: String) -> Result<(), String> {
    let dir = state_dir(&app)?;
    let bytes = b64().decode(data).map_err(|e| e.to_string())?;
    vnote_db::backup_fs::folder_write(&dir, &path, &bytes)
}

#[tauri::command]
pub fn state_fs_rename(app: tauri::AppHandle, from: String, to: String) -> Result<(), String> {
    let dir = state_dir(&app)?;
    vnote_db::backup_fs::folder_rename(&dir, &from, &to)
}

#[tauri::command]
pub fn state_fs_remove(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let dir = state_dir(&app)?;
    vnote_db::backup_fs::folder_remove(&dir, &path)
}
