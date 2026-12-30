use super::*;
use std::sync::{Arc, Mutex, atomic::{AtomicBool, Ordering}};
use tauri::{Manager, State};

#[derive(Default)]
pub(crate) struct OAuthListener {
    pending: Mutex<Option<(std::net::TcpListener, Arc<AtomicBool>)>>,
    active_cancel: Mutex<Option<Arc<AtomicBool>>>,
}

fn read_http_request(stream: &mut std::net::TcpStream) -> String {
    use std::io::Read;
    let mut buf = Vec::with_capacity(1024);
    let mut chunk = [0u8; 1024];
    loop {
        match stream.read(&mut chunk) {
            Ok(0) => break,
            Ok(n) => {
                buf.extend_from_slice(&chunk[..n]);
                if buf.windows(4).any(|w| w == b"\r\n\r\n") || buf.len() >= 8192 {
                    break;
                }
            }
            Err(_) => break,
        }
    }
    String::from_utf8_lossy(&buf).into_owned()
}

/// Abre un puerto local efímero (solo 127.0.0.1) para recibir la redirección de OAuth y devuelve el puerto.
#[tauri::command]
pub(crate) fn oauth_listen(state: State<OAuthListener>) -> Result<u16, String> {
    // Cancela cualquier intento anterior antes de abrir el nuevo puerto (sin carrera entre sesiones).
    if let Some(prev) = state.active_cancel.lock().unwrap().take() {
        prev.store(true, Ordering::SeqCst);
    }
    if let Some((_, prev)) = state.pending.lock().unwrap().take() {
        prev.store(true, Ordering::SeqCst);
    }
    let l = std::net::TcpListener::bind("127.0.0.1:0").map_err(|e| e.to_string())?;
    let port = l.local_addr().map_err(|e| e.to_string())?.port();
    let cancel = Arc::new(AtomicBool::new(false));
    *state.pending.lock().unwrap() = Some((l, cancel.clone()));
    *state.active_cancel.lock().unwrap() = Some(cancel);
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
    let (listener, cancelled) = state.pending.lock().unwrap().take().ok_or("No hay una conexión en curso")?;
    tauri::async_runtime::spawn_blocking(move || {
        use std::io::Write;
        listener.set_nonblocking(true).map_err(|e| e.to_string())?;
        let deadline = std::time::Instant::now() + std::time::Duration::from_secs(180);
        loop {
            if cancelled.load(Ordering::SeqCst) { return Err("Conexión cancelada".to_string()); }
            match listener.accept() {
                Ok((mut s, _)) => {
                    s.set_nonblocking(false).ok();
                    s.set_read_timeout(Some(std::time::Duration::from_millis(1000))).ok();
                    let req = read_http_request(&mut s);
                    // Ignora conexiones especulativas vacías (preconnect de Chrome/Edge en Windows).
                    if req.is_empty() { continue; }
                    let target = vnote_db::backup_fs::redirect_target(&req).filter(|t| vnote_db::backup_fs::has_state(t, &expected_state));
                    let body = if let Some(ref t) = target {
                        let is_error = t.split_once('?').map_or(false, |(_, q)| q.split('&').any(|pair| pair.starts_with("error=")));
                        if is_error {
                            "<html><head><meta charset=\"utf-8\"><title>Autorización cancelada</title></head><body style=\"font-family:sans-serif;text-align:center;margin-top:20vh\"><h2>Autorización cancelada</h2><p>Ya puedes cerrar esta pestaña y volver a la aplicación.</p></body></html>"
                        } else {
                            "<html><head><meta charset=\"utf-8\"><title>Conexión lista</title></head><body style=\"font-family:sans-serif;text-align:center;margin-top:20vh\"><h2>✓ Conexión lista</h2><p>Ya puedes cerrar esta pestaña. Te llevamos de vuelta a la aplicación.</p></body></html>"
                        }
                    } else {
                        ""
                    };
                    let _ = write!(s, "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", body.len(), body);
                    let _ = s.flush();
                    let _ = s.shutdown(std::net::Shutdown::Write);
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
    if let Some(cancel) = state.active_cancel.lock().unwrap().take() {
        cancel.store(true, Ordering::SeqCst);
    }
    if let Some((_, cancel)) = state.pending.lock().unwrap().take() {
        cancel.store(true, Ordering::SeqCst);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::net::{TcpListener, TcpStream};

    #[test]
    fn read_http_request_lee_cabeceras_fragmentadas_hasta_fin_de_headers() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let writer = std::thread::spawn(move || {
            let mut client = TcpStream::connect(addr).unwrap();
            client.write_all(b"GET /cb?code=abc&state=s1 HTTP/1.1\r\n").unwrap();
            client.flush().unwrap();
            std::thread::sleep(std::time::Duration::from_millis(20));
            client.write_all(b"Host: 127.0.0.1\r\nUser-Agent: Test\r\n\r\n").unwrap();
            client.flush().unwrap();
        });
        let (mut server, _) = listener.accept().unwrap();
        server.set_read_timeout(Some(std::time::Duration::from_millis(1000))).unwrap();
        let req = read_http_request(&mut server);
        writer.join().unwrap();
        assert!(req.contains("GET /cb?code=abc&state=s1 HTTP/1.1\r\n"));
        assert!(req.contains("User-Agent: Test\r\n\r\n"));
    }

    #[test]
    fn read_http_request_ignora_preconnect_vacio() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let writer = std::thread::spawn(move || {
            let _client = TcpStream::connect(addr).unwrap();
        });
        let (mut server, _) = listener.accept().unwrap();
        server.set_read_timeout(Some(std::time::Duration::from_millis(500))).unwrap();
        let req = read_http_request(&mut server);
        writer.join().unwrap();
        assert!(req.is_empty());
    }

    #[test]
    fn flujo_loopback_filtra_favicon_state_ajeno_y_acepta_code_y_error() {
        let favicon = "GET /favicon.ico HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
        assert!(vnote_db::backup_fs::redirect_target(favicon).is_none());

        let wrong_state = "GET /cb?code=x&state=otro HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
        let t_wrong = vnote_db::backup_fs::redirect_target(wrong_state).filter(|t| vnote_db::backup_fs::has_state(t, "esperado"));
        assert!(t_wrong.is_none());

        let ok_cb = "GET /cb?code=authcode&state=esperado HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
        let t_ok = vnote_db::backup_fs::redirect_target(ok_cb).filter(|t| vnote_db::backup_fs::has_state(t, "esperado"));
        assert_eq!(t_ok.as_deref(), Some("/cb?code=authcode&state=esperado"));

        let err_cb = "GET /cb?error=access_denied&state=esperado HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n";
        let t_err = vnote_db::backup_fs::redirect_target(err_cb).filter(|t| vnote_db::backup_fs::has_state(t, "esperado"));
        assert_eq!(t_err.as_deref(), Some("/cb?error=access_denied&state=esperado"));
        assert!(t_err.unwrap().split_once('?').map_or(false, |(_, q)| q.split('&').any(|pair| pair.starts_with("error="))));
    }
}
