use super::*;
use tauri::{Manager, State};

#[derive(Default)]
pub(crate) struct OAuthListener(pub(crate) std::sync::Mutex<Option<std::net::TcpListener>>, pub(crate) std::sync::Arc<std::sync::atomic::AtomicBool>);

/// Abre un puerto local efímero (solo 127.0.0.1) para recibir la redirección de OAuth y devuelve el puerto.
#[tauri::command]
pub(crate) fn oauth_listen(state: State<OAuthListener>) -> Result<u16, String> {
    let l = std::net::TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = l.local_addr().map_err(|e| e.to_string())?.port();
    *state.0.lock().unwrap() = Some(l);
    state.1.store(false, std::sync::atomic::Ordering::SeqCst);
    Ok(port)
}

/// Abre en el navegador la página de autorización (solo Google o Dropbox).
#[tauri::command]
pub(crate) fn open_oauth_url(url: String) -> Result<(), String> {
    if !vnote_db::backup_fs::is_oauth_url(&url) { return Err("Dirección no permitida".into()); }
    open_in_browser(&url)
}

/// Espera (máx. 3 minutos) la redirección, responde una página breve y devuelve la ruta con `code` y `state`.
#[tauri::command]
pub(crate) async fn oauth_wait(app: tauri::AppHandle, state: State<'_, OAuthListener>, expected_state: String) -> Result<String, String> {
    let listener = state.0.lock().unwrap().take().ok_or("No hay una conexión en curso")?;
    let cancelled = state.1.clone();
    tauri::async_runtime::spawn_blocking(move || {
        use std::io::{Read, Write};
        listener.set_nonblocking(true).map_err(|e| e.to_string())?;
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(180);
        loop {
            if cancelled.load(std::sync::atomic::Ordering::SeqCst) { return Err("Conexión cancelada".to_string()); }
            match listener.accept() {
                Ok((mut s, _)) => {
                    s.set_nonblocking(false).ok();
                    s.set_read_timeout(Some(std::time::Duration::from_secs(5))).ok();
                    let mut buf = [0u8; 4096];
                    let n = s.read(&mut buf).unwrap_or(0);
                    let req = String::from_utf8_lossy(&buf[..n]).to_string();
                    let target = vnote_db::backup_fs::redirect_target(&req).filter(|t| vnote_db::backup_fs::has_state(t, &expected_state));
                    let body = if target.is_some() { "<html><head><meta charset=\"utf-8\"><title>Conexión lista</title></head><body style=\"font-family:sans-serif;text-align:center;margin-top:20vh\"><h2>✓ Conexión lista</h2><p>Ya puedes cerrar esta pestaña. Te llevamos de vuelta a la aplicación.</p></body></html>" } else { "" };
                    let _ = write!(s, "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", body.len(), body);
                    if let Some(t) = target { return Ok(t); }
                }
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    if std::time::Instant::now() > deadline { return Err("Tiempo de espera agotado".to_string()); }
                    std::thread::sleep(std::time::Duration::from_millis(100));
                }
                Err(e) => return Err(e.to_string()),
            }
        }
    }).await.map_err(|e| e.to_string())?.map(|target| {
        // Al terminar la autorización, la ventana principal vuelve al frente para que se vea el resultado.
        if let Some(w) = app.get_webview_window("main") { let _ = w.show(); let _ = w.unminimize(); let _ = w.set_focus(); }
        target
    })
}

/// Abandona la espera en curso (botón «Cancelar» o al salir de la pantalla).
#[tauri::command]
pub(crate) fn oauth_cancel(state: State<OAuthListener>) {
    state.1.store(true, std::sync::atomic::Ordering::SeqCst);
    state.0.lock().unwrap().take();
}
