use super::*;
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
use vnote_db::fsutil;
use std::path::PathBuf;
use base64::Engine as _;

// ---- Configuración y carpetas de la aplicación ----


pub(crate) fn dir_from(app: &tauri::AppHandle, env: &str, default: Result<PathBuf, tauri::Error>) -> Result<PathBuf, String> {
    // La variable de entorno permite aislar los datos en pruebas automáticas sin tocar los de la persona usuaria.
    match std::env::var(env) {
        Ok(v) if !v.is_empty() => Ok(PathBuf::from(v)),
        _ => default.map_err(|e| e.to_string()),
    }
    .map(|p| { let _ = app; p })
}

pub(crate) fn current_os() -> vnote_db::fsutil::Os {
    if cfg!(target_os = "windows") { vnote_db::fsutil::Os::Windows }
    else if cfg!(target_os = "macos") { vnote_db::fsutil::Os::MacOs }
    else { vnote_db::fsutil::Os::Linux }
}

pub(crate) fn data_dir_env() -> vnote_db::fsutil::DataDirEnv {
    let var = |k: &str| std::env::var_os(k).filter(|v| !v.is_empty()).map(PathBuf::from);
    vnote_db::fsutil::DataDirEnv {
        home: var(if cfg!(target_os = "windows") { "USERPROFILE" } else { "HOME" }),
        xdg_data_home: var("XDG_DATA_HOME"),
        appdata: var("APPDATA"),
    }
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AppDirs {
    data_dir: String,
}

#[tauri::command]
pub(crate) fn app_dirs(app: tauri::AppHandle) -> Result<AppDirs, String> {
    let standard = vnote_db::fsutil::standard_data_dir(current_os(), &data_dir_env(), &app.config().identifier);
    let default = match standard {
        Some(p) => Ok(p),
        None => app.path().app_data_dir(),
    };
    let dir = dir_from(&app, "VNOTE_DATA_DIR", default)?;
    Ok(AppDirs { data_dir: dir.to_string_lossy().to_string() })
}

#[tauri::command]
pub(crate) fn config_read(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let dir = dir_from(&app, "VNOTE_CONFIG_DIR", app.path().app_config_dir())?;
    fsutil::read_text(&dir.join("config.json"))
}

#[tauri::command]
pub(crate) fn config_write(app: tauri::AppHandle, text: String) -> Result<(), String> {
    let dir = dir_from(&app, "VNOTE_CONFIG_DIR", app.path().app_config_dir())?;
    fsutil::atomic_write(&dir.join("config.json"), &text)
}

#[tauri::command]
pub(crate) fn path_exists(path: String) -> bool { std::path::Path::new(&path).exists() }

/// Abre una carpeta en el explorador de archivos del sistema (sin dependencias adicionales). Solo acepta carpetas existentes.
#[tauri::command]
pub(crate) fn reveal_path(path: String) -> Result<(), String> {
    // El explorador de Windows ignora rutas con «/» (abre Documentos): se unifican los separadores.
    let path = if cfg!(windows) { path.replace('/', "\\") } else { path };
    let p = std::path::Path::new(&path);
    if !p.is_dir() { return Err("La carpeta no existe".into()); }
    #[cfg(target_os = "linux")]
    let cmd = "xdg-open";
    #[cfg(target_os = "macos")]
    let cmd = "open";
    #[cfg(target_os = "windows")]
    let cmd = "explorer";
    std::process::Command::new(cmd).arg(p).spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Guarda una exportación HTML en la carpeta de Descargas sin sobrescribir nada y devuelve la ruta final.
#[tauri::command]
pub(crate) fn export_save(app: tauri::AppHandle, file_name: String, content: String) -> Result<String, String> {
    let dir = dir_from(&app, "VNOTE_EXPORT_DIR", app.path().download_dir())?;
    vnote_db::fsutil::write_new_unique(&dir, &file_name, &content).map(|p| p.to_string_lossy().to_string())
}

/// Guarda una gráfica exportada (PNG, SVG o CSV, recibida en base64) en Descargas sin sobrescribir nada y devuelve la ruta final.
#[tauri::command]
pub(crate) fn export_save_file(app: tauri::AppHandle, file_name: String, base64: String) -> Result<String, String> {
    let bytes = b64().decode(base64.as_bytes()).map_err(|e| e.to_string())?;
    let dir = dir_from(&app, "VNOTE_EXPORT_DIR", app.path().download_dir())?;
    vnote_db::fsutil::write_new_unique_bytes(&dir, &file_name, &bytes, &["png", "svg", "csv"]).map(|p| p.to_string_lossy().to_string())
}

/// Exportar a PDF (RF-24, T-409): carga el documento exportado en una ventana propia y abre el diálogo de impresión del sistema («Guardar como PDF»).
#[tauri::command]
pub(crate) fn print_html(app: tauri::AppHandle, html: String) -> Result<(), String> {
    use std::sync::atomic::{AtomicU64, Ordering};
    use tauri::webview::PageLoadEvent;
    static PRINT_SEQ: AtomicU64 = AtomicU64::new(0);
    let seq = PRINT_SEQ.fetch_add(1, Ordering::SeqCst);
    let path = std::env::temp_dir().join(format!("vnote-print-{}-{seq}.html", std::process::id()));
    std::fs::write(&path, html).map_err(|e| e.to_string())?;
    let url = tauri::Url::from_file_path(&path).map_err(|_| "ruta de impresión no válida".to_string())?;
    if let Some(old) = app.get_webview_window("print") { let _ = old.close(); }
    let cleanup_path = path.clone();
    WebviewWindowBuilder::new(&app, "print", WebviewUrl::External(url))
        .title("Documento exportado")
        .inner_size(800.0, 600.0)
        .on_page_load(move |webview, payload| {
            if !matches!(payload.event(), PageLoadEvent::Finished) { return; }
            let wv = webview.clone();
            std::thread::spawn(move || {
                let _ = wv.print();
                // En Windows WebView2, `print()` es asíncrono: cerrar de inmediato aborta el diálogo de impresión.
                #[cfg(not(target_os = "windows"))]
                let _ = wv.close();
            });
        })
        .build()
        .map(|win| {
            win.on_window_event(move |event| {
                if matches!(event, tauri::WindowEvent::Destroyed) {
                    let _ = std::fs::remove_file(&cleanup_path);
                }
            });
        })
        .map_err(|e| {
            let _ = std::fs::remove_file(&path);
            e.to_string()
        })
}

pub(crate) fn open_in_browser(url: &str) -> Result<(), String> {
    #[cfg(target_os = "linux")]
    let mut cmd = {
        let mut c = std::process::Command::new("xdg-open");
        c.arg(url);
        // En AppImage, estas variables pueden hacer que el navegador del sistema falle al cargar sus propias bibliotecas.
        for var in ["LD_LIBRARY_PATH", "GIO_EXTRA_MODULES", "APPIMAGE", "APPDIR", "PYTHONHOME", "PYTHONPATH"] {
            c.env_remove(var);
        }
        c
    };
    #[cfg(target_os = "macos")]
    let mut cmd = {
        let mut c = std::process::Command::new("open");
        c.arg(url);
        c
    };
    // `explorer` no abre direcciones con parámetros (como la de autorización de Google); el manejador de protocolos sí.
    #[cfg(target_os = "windows")]
    let mut cmd = {
        use std::os::windows::process::CommandExt;
        let mut c = std::process::Command::new("rundll32");
        c.args(["url.dll,FileProtocolHandler", url]).creation_flags(0x0800_0000); // CREATE_NO_WINDOW
        c
    };
    cmd.spawn().map(|_| ()).map_err(|e| e.to_string())
}

/// Abre en el navegador la página de descarga de una versión nueva. Solo acepta páginas de GitHub Releases.
#[tauri::command]
pub(crate) fn open_release_url(url: String) -> Result<(), String> {
    if !vnote_db::fsutil::is_release_url(&url) { return Err("Dirección no permitida".into()); }
    open_in_browser(&url)
}

/// Abre en el navegador una dirección de Unsplash (obtener la clave, créditos de las fotos). Nada más.
#[tauri::command]
pub(crate) fn open_unsplash_url(url: String) -> Result<(), String> {
    if !vnote_db::fsutil::is_unsplash_url(&url) { return Err("Dirección no permitida".into()); }
    open_in_browser(&url)
}

/// Abre en el navegador del sistema una liga web externa (`http://` o `https://`).
#[tauri::command]
pub(crate) fn open_web_url(url: String) -> Result<(), String> {
    if !vnote_db::fsutil::is_web_url(&url) { return Err("Dirección no permitida".into()); }
    open_in_browser(&url)
}

#[tauri::command]
pub(crate) fn workspace_remove(dir: String) -> Result<(), String> { fsutil::remove_workspace_files(std::path::Path::new(&dir)) }

// ---- Almacén local de estado en disco (`<app_data_dir>/state/`): evita el límite de ~5 MB de localStorage ----

fn state_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let standard = vnote_db::fsutil::standard_data_dir(current_os(), &data_dir_env(), &app.config().identifier);
    let default = match standard {
        Some(p) => Ok(p),
        None => app.path().app_data_dir(),
    };
    Ok(dir_from(app, "VNOTE_DATA_DIR", default)?.join("state"))
}

#[tauri::command]
pub(crate) fn state_fs_read(app: tauri::AppHandle, path: String) -> Result<Option<String>, String> {
    let dir = state_dir(&app)?;
    vnote_db::backup_fs::folder_read(&dir, &path).map(|o| o.map(|b| b64().encode(b)))
}

#[tauri::command]
pub(crate) fn state_fs_write(app: tauri::AppHandle, path: String, data: String) -> Result<(), String> {
    let dir = state_dir(&app)?;
    let bytes = b64().decode(data).map_err(|e| e.to_string())?;
    vnote_db::backup_fs::folder_write(&dir, &path, &bytes)
}

#[tauri::command]
pub(crate) fn state_fs_rename(app: tauri::AppHandle, from: String, to: String) -> Result<(), String> {
    let dir = state_dir(&app)?;
    vnote_db::backup_fs::folder_rename(&dir, &from, &to)
}

#[tauri::command]
pub(crate) fn state_fs_remove(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let dir = state_dir(&app)?;
    vnote_db::backup_fs::folder_remove(&dir, &path)
}
