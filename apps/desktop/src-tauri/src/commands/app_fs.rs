use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};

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
