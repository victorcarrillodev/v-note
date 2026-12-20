// Transporte del asistente en escritorio (spec 015, RF-25): las peticiones salen desde Rust y no desde el webview.
// Así Ollama no ve el origen `http://tauri.localhost` de Windows (que rechaza sin OLLAMA_ORIGINS) y la nube no depende de CORS ni de la CSP.
use serde::Serialize;
use std::time::Duration;

/// Únicos destinos permitidos (los mismos que `API_URLS`/`OLLAMA_URL` del módulo assistant). El prefijo incluye la `/` del host.
const ALLOWED: [&str; 5] = [
    "http://127.0.0.1:11434/",
    "https://api.openai.com/",
    "https://api.anthropic.com/",
    "https://generativelanguage.googleapis.com/",
    "https://api.mistral.ai/",
];

fn allowed(url: &str) -> bool {
    ALLOWED.iter().any(|p| url.starts_with(p)) && !url.contains('@') && !url.contains('\\')
}

#[derive(Serialize)]
pub(crate) struct AiReply {
    status: u16,
    body: String,
}

fn post(url: &str, headers: &[(String, String)], body: &str) -> Result<AiReply, String> {
    let agent = ureq::Agent::new_with_config(
        ureq::Agent::config_builder().http_status_as_error(false).timeout_global(Some(Duration::from_secs(300))).build(),
    );
    let mut req = agent.post(url);
    for (k, v) in headers {
        req = req.header(k.as_str(), v.as_str());
    }
    let mut resp = req.send(body).map_err(|e| e.to_string())?;
    let status = resp.status().as_u16();
    let body = resp.body_mut().read_to_string().map_err(|e| e.to_string())?;
    Ok(AiReply { status, body })
}

/// POST JSON a un proveedor del asistente. Las claves llegan en `headers` y no se registran.
#[tauri::command]
pub(crate) async fn ai_post(url: String, headers: Vec<(String, String)>, body: String) -> Result<AiReply, String> {
    if !allowed(&url) {
        return Err("Destino del asistente no permitido".into());
    }
    tauri::async_runtime::spawn_blocking(move || post(&url, &headers, &body)).await.map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::allowed;

    #[test]
    fn solo_acepta_los_destinos_del_asistente() {
        assert!(allowed("http://127.0.0.1:11434/api/generate"));
        assert!(allowed("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"));
        assert!(!allowed("https://api.openai.com.evil.com/v1"));
        assert!(!allowed("https://evil.com/?https://api.openai.com/"));
        assert!(!allowed("http://127.0.0.1:8080/"));
        assert!(!allowed("https://api.openai.com/@evil.com"));
    }
}
