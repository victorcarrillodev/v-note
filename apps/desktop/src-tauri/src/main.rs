// En la versión publicada, Windows no debe abrir una consola junto a la ventana (cerrarla cerraba la app).
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::{Arc, atomic::Ordering};
use tauri::{Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

mod commands;
mod reminder;
mod ticker;
use commands::*;

#[tauri::command]
fn tick_count() -> u64 { ticker::EMITTED.load(std::sync::atomic::Ordering::SeqCst) }

static TRAY_OK: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
static FORCE_QUIT: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

fn show_main(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

/// Ventana mínima de captura rápida (RF-13): se abre sobre las demás, aunque la ventana principal esté oculta en la bandeja.
fn show_capture(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("capture") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
        return;
    }
    let built = WebviewWindowBuilder::new(app, "capture", WebviewUrl::App("index.html?capture=1".into()))
        .title("Captura rápida")
        .inner_size(520.0, 380.0)
        .always_on_top(true)
        .center()
        .build();
    if let Ok(w) = built { let _ = w.set_focus(); }
}

/// En Wayland nativo el compositor da el foco a toda ventana nueva y la app no puede impedirlo; allí el aviso es solo la notificación del sistema,
/// que no toma foco. Con X11 (`GDK_BACKEND=x11`) la ventana respeta `focusable(false)`. `VNOTE_REMINDER_WINDOW=1` fuerza la ventana siempre.
fn reminder_window_allowed() -> bool {
    let set = |k: &str| std::env::var(k).map_or(false, |v| !v.is_empty());
    if set("VNOTE_REMINDER_WINDOW") { return true; }
    #[cfg(target_os = "linux")]
    {
        let x11 = std::env::var("GDK_BACKEND").map_or(false, |v| v.starts_with("x11"));
        if set("WAYLAND_DISPLAY") && !x11 { return false; }
    }
    true
}

/// Ventana pequeña de recordatorio (RF-11): aparece encima de las demás pero SIN robar el foco a la app que se esté usando.
#[tauri::command]
fn show_reminder(app: tauri::AppHandle, workspace_id: String, page_id: String, task_id: String, title: String, when: String) -> Result<(), String> {
    if !reminder_window_allowed() { return Ok(()); }
    if let Some(old) = app.get_webview_window("reminder") { let _ = old.close(); }
    let url = reminder::reminder_url(&workspace_id, &page_id, &task_id, &title, &when);
    let builder = WebviewWindowBuilder::new(&app, "reminder", WebviewUrl::App(url.into()))
        .title("Recordatorio")
        .inner_size(380.0, 150.0)
        .always_on_top(true)
        .focused(false)
        .skip_taskbar(true)
        .resizable(false);
    // GNOME/Wayland ignora `focused(false)` y da el foco a toda ventana nueva; en Windows `focusable(false)` impide pulsar los botones.
    #[cfg(target_os = "linux")]
    let builder = builder.focusable(false);
    builder
        .build()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// «Abrir» en la ventana de recordatorio: muestra la ventana principal y le pide abrir la tarea.
#[tauri::command]
fn open_task(app: tauri::AppHandle, workspace_id: String, page_id: String) {
    show_main(&app);
    let _ = app.emit("vnote://open-task", serde_json::json!({ "workspaceId": workspace_id, "pageId": page_id }));
}

#[tauri::command]
fn open_capture(app: tauri::AppHandle) { show_capture(&app); }

/// Argumento interno que usa un atajo del sistema para pedir la captura a la instancia en ejecución (no es una interfaz pública).
const CAPTURE_ARG: &str = "--capture";

/// Registra el atajo global de captura. `VNOTE_FORCE_SHORTCUT_FAIL` simula un sistema que no lo permite (pruebas, CL-15).
#[tauri::command]
fn capture_shortcut_set(app: tauri::AppHandle, combo: Option<String>) -> Result<(), String> {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
    let gs = app.global_shortcut();
    gs.unregister_all().map_err(|e| e.to_string())?;
    let Some(combo) = combo else { return Ok(()) };
    if std::env::var("VNOTE_FORCE_SHORTCUT_FAIL").map_or(false, |v| !v.is_empty()) {
        return Err("el sistema no permite registrar atajos globales".into());
    }
    let shortcut: Shortcut = combo.parse().map_err(|e: <Shortcut as std::str::FromStr>::Err| e.to_string())?;
    gs.on_shortcut(shortcut, |app, _s, event| {
        if event.state() == ShortcutState::Pressed { show_capture(app); }
    })
    .map_err(|e| e.to_string())
}

#[tauri::command]
fn exe_path() -> String { std::env::current_exe().map(|p| p.to_string_lossy().to_string()).unwrap_or_default() }

fn build_tray(app: &tauri::AppHandle) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem};
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
    let open = MenuItem::with_id(app, "open", "Abrir", true, None::<&str>)?;
    let capture = MenuItem::with_id(app, "capture", "Captura rápida", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Salir", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &capture, &quit])?;
    let icon = app.default_window_icon().cloned().ok_or(tauri::Error::WindowNotFound)?;
    TrayIconBuilder::new()
        .icon(icon)
        .menu(&menu)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => show_main(app),
            "capture" => show_capture(app),
            "quit" => {
                // RF-104: cerrar vía ventana para que el frontend alcance a sincronizar antes de salir.
                FORCE_QUIT.store(true, Ordering::SeqCst);
                if let Some(w) = app.get_webview_window("main") {
                    if w.close().is_err() { app.exit(0); }
                } else {
                    app.exit(0);
                }
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = event {
                show_main(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

#[tauri::command]
fn window_visible(app: tauri::AppHandle) -> bool {
    app.get_webview_window("main").and_then(|w| w.is_visible().ok()).unwrap_or(false)
}

fn main() {
    // WebKitGTK con el renderizador DMABUF deja la ventana en blanco o la cierra al abrir en varios equipos Linux (Wayland/NVIDIA/Mesa).
    #[cfg(target_os = "linux")]
    if std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none() { std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1"); }
    tauri::Builder::default()
        .setup(|app| {
            // Bandeja del sistema: cerrar la ventana la oculta (los respaldos programados siguen corriendo) y desde aquí se reabre o se sale.
            // Si la bandeja no está disponible (p. ej. algunos entornos Wayland), cerrar cierra de verdad para no dejar la app invisible.
            match build_tray(app.handle()) {
                Ok(()) => TRAY_OK.store(true, Ordering::SeqCst),
                Err(e) => eprintln!("bandeja no disponible: {e}"),
            }
            // RF-6: sin estado guardado (primer arranque) la ventana principal abre maximizada; si existe, el plugin ya restauró tamaño, posición y maximizado.
            // No va como `"maximized": true` en tauri.conf.json porque en Linux (GTK) el plugin no puede desmaximizar y nunca restauraría un tamaño normal.
            use tauri_plugin_window_state::AppHandleExt;
            let saved = app.path().app_config_dir().map(|d| d.join(app.handle().filename()).exists()).unwrap_or(false);
            if !saved { if let Some(w) = app.get_webview_window("main") { let _ = w.maximize(); } }
            if std::env::args().any(|a| a == CAPTURE_ARG) { show_capture(app.handle()); }
            let handle = app.handle().clone();
            ticker::spawn(ticker::interval_from(std::env::var("VNOTE_TICK_MS").ok()), move |kind| {
                let _ = handle.emit(ticker::TICK_EVENT, ());
                if kind == ticker::Kind::Resume { let _ = handle.emit(ticker::RESUME_EVENT, ()); }
            });
            Ok(())
        })
        // Una sola instancia (CL-22): la segunda ejecución enfoca la ventana existente y termina.
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        // Solo la ventana principal: restaurar la de recordatorio le daría el foco (RF-11) y la captura se centra cada vez.
        .plugin(tauri_plugin_window_state::Builder::new().with_denylist(&["capture", "reminder"]).build())
        .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
            // `--capture` (desde un atajo del sistema) abre la captura rápida en la instancia que ya corre.
            if argv.iter().any(|a| a == CAPTURE_ARG) {
                show_capture(app);
            } else if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.set_focus();
            }
        }))
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                // La ventana de captura se cierra de verdad (se vuelve a crear en la siguiente captura).
                if window.label() == "main"
                    && TRAY_OK.load(Ordering::SeqCst)
                    && !FORCE_QUIT.load(Ordering::SeqCst)
                    && std::env::var("VNOTE_QUIT_ON_CLOSE").map_or(true, |v| v.is_empty())
                {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .manage(Dbs::default())
        .manage(Arc::new(vnote_runner::Runs::default()))
        .manage(OAuthListener::default())
        .manage(BackupFolder::default())
        .invoke_handler(tauri::generate_handler![
            commands::db::db_open, commands::db::db_exec, commands::db::db_query, commands::db::db_begin, commands::db::db_commit, commands::db::db_rollback, commands::db::db_close,
            commands::runner::run_native, commands::runner::run_native_cancel, commands::assets::link_fetch,
            commands::assets::asset_put, commands::assets::asset_get, commands::assets::asset_has, commands::assets::asset_delete, commands::assets::asset_list,
            commands::storage::app_dirs, commands::storage::config_read, commands::storage::config_write, commands::storage::path_exists, commands::app_fs::reveal_path, commands::app_fs::open_release_url, commands::app_fs::open_unsplash_url, commands::app_fs::open_web_url, commands::storage::export_save, commands::storage::export_save_file, commands::storage::state_fs_read, commands::storage::state_fs_write, commands::storage::state_fs_rename, commands::storage::state_fs_remove, show_reminder, open_task, commands::storage::workspace_remove,
            commands::keychain::keychain_set, commands::keychain::keychain_get, commands::keychain::keychain_delete,
            commands::backup_folder::pick_backup_folder, commands::backup_folder::restore_backup_folder, commands::backup_folder::default_backup_folder, commands::backup_folder::folder_read, commands::backup_folder::folder_write, commands::backup_folder::folder_remove, commands::backup_folder::folder_list, commands::oauth::oauth_listen, commands::oauth::oauth_wait, commands::oauth::oauth_cancel, commands::oauth::open_oauth_url,
            tick_count, window_visible, open_capture, capture_shortcut_set, exe_path, commands::app_fs::print_html, commands::system::system_info, commands::ai::ai_post
        ])
        .run(tauri::generate_context!())
        .expect("error al iniciar la aplicación");
}
