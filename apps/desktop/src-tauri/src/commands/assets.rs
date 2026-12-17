use super::*;
use percent_encoding::percent_decode_str;
use tauri::ipc::{InvokeBody, Request, Response};
use vnote_db::AssetDir;
use base64::Engine as _;

// ---- Adjuntos: archivos direccionados por hash; los bytes viajan en crudo (sin JSON) ----

#[derive(serde::Serialize)]
pub(crate) struct AssetInfo {
    hash: String,
    size: u64,
}

#[tauri::command]
pub(crate) fn asset_put(request: Request) -> Result<AssetInfo, String> {
    let root = request.headers().get("x-root").and_then(|v| v.to_str().ok()).ok_or("falta la carpeta de adjuntos")?;
    let root = percent_decode_str(root).decode_utf8().map_err(|e| e.to_string())?.to_string();
    let InvokeBody::Raw(data) = request.body() else { return Err("se esperaban bytes en crudo".into()) };
    let (hash, size) = AssetDir::new(root.into()).put(data)?;
    Ok(AssetInfo { hash, size })
}

/// Lee una liga web para su vista previa (spec 010): solo https a hosts públicos, con límites (crate `vnote-links`). Corre en un hilo aparte para no bloquear la ventana.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct LinkFetchOut { final_url: String, content_type: String, body: String }

#[tauri::command]
pub(crate) async fn link_fetch(url: String, image: bool) -> Result<LinkFetchOut, String> {
    let kind = if image { vnote_links::Kind::Image } else { vnote_links::Kind::Page };
    let f = tauri::async_runtime::spawn_blocking(move || vnote_links::fetch(&url, kind)).await.map_err(|e| e.to_string())??;
    Ok(LinkFetchOut { final_url: f.final_url, content_type: f.content_type, body: b64().encode(f.body) })
}

#[tauri::command]
pub(crate) fn asset_get(root: String, hash: String) -> Result<Response, String> {
    match AssetDir::new(root.into()).get(&hash)? {
        Some(bytes) => Ok(Response::new(bytes)),
        None => Err("NOT_FOUND".into()),
    }
}

#[tauri::command]
pub(crate) fn asset_has(root: String, hash: String) -> Result<bool, String> { AssetDir::new(root.into()).has(&hash) }
#[tauri::command]
pub(crate) fn asset_delete(root: String, hash: String) -> Result<(), String> { AssetDir::new(root.into()).delete(&hash) }
#[tauri::command]
pub(crate) fn asset_list(root: String) -> Result<Vec<String>, String> { AssetDir::new(root.into()).list() }
