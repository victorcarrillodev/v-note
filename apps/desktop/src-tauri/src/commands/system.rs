// Diagnóstico del equipo para «Informe del sistema» (spec 015, RF-10). Sin datos de la persona: ni rutas ni nombres de usuario.
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Serialize)]
pub(crate) struct SystemInfo {
    os: String,
    engine: &'static str,
    version: String,
    session: Option<String>,
    flags: BTreeMap<&'static str, String>,
}

/// Motor web con el que corre la ventana en cada sistema.
fn engine() -> &'static str {
    if cfg!(target_os = "windows") { "WebView2" } else if cfg!(target_os = "macos") { "WKWebView" } else { "WebKitGTK" }
}

/// Sesión gráfica en Linux: `XDG_SESSION_TYPE`, o «wayland» si solo está `WAYLAND_DISPLAY`.
fn session(var: impl Fn(&str) -> Option<String>) -> Option<String> {
    var("XDG_SESSION_TYPE").filter(|s| !s.is_empty()).or_else(|| var("WAYLAND_DISPLAY").map(|_| "wayland".into()))
}

/// Banderas de entorno que cambian cómo se dibuja la ventana (DMABUF, Wayland).
fn flags(var: impl Fn(&str) -> Option<String>) -> BTreeMap<&'static str, String> {
    ["WEBKIT_DISABLE_DMABUF_RENDERER", "WEBKIT_DISABLE_COMPOSITING_MODE", "GDK_BACKEND", "WAYLAND_DISPLAY"]
        .into_iter()
        .filter_map(|k| var(k).map(|v| (k, v)))
        .collect()
}

#[tauri::command]
pub(crate) fn system_info(app: tauri::AppHandle) -> SystemInfo {
    let var = |k: &str| std::env::var(k).ok();
    SystemInfo {
        os: format!("{} {}", std::env::consts::OS, std::env::consts::ARCH),
        engine: engine(),
        version: app.package_info().version.to_string(),
        session: session(var),
        flags: flags(var),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn env(pairs: &'static [(&'static str, &'static str)]) -> impl Fn(&str) -> Option<String> {
        move |k| pairs.iter().find(|(n, _)| *n == k).map(|(_, v)| v.to_string())
    }

    #[test]
    fn sesion_por_xdg_o_por_wayland_display() {
        assert_eq!(session(env(&[("XDG_SESSION_TYPE", "x11")])), Some("x11".into()));
        assert_eq!(session(env(&[("WAYLAND_DISPLAY", "wayland-0")])), Some("wayland".into()));
        assert_eq!(session(env(&[])), None);
    }

    #[test]
    fn solo_banderas_presentes() {
        let f = flags(env(&[("WEBKIT_DISABLE_DMABUF_RENDERER", "1"), ("HOME", "/home/x")]));
        assert_eq!(f.len(), 1);
        assert_eq!(f["WEBKIT_DISABLE_DMABUF_RENDERER"], "1");
    }
}
