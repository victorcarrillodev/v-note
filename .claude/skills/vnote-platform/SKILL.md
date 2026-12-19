---
name: vnote-platform
description: Úsala SIEMPRE antes de tocar `packages/platform-*`, `apps/desktop/src-tauri` (Rust, `tauri.conf.json`, capacidades), atajos de teclado, arrastre, rutas de archivos, procesos hijos o cualquier cosa que se comporte distinto en Windows, Linux o macOS. Lista las diferencias conocidas y dónde ya están resueltas en el código.
---

# vnote-platform: diferencias entre Windows, Linux y macOS

Regla base (`docs/architecture.md`): lo que depende del SO va en un puerto del módulo y en `platform-tauri`/`platform-web`, o en Rust con `#[cfg(...)]`. Nunca `if (os)` ni imports de Tauri dentro de `packages/modules`. Los instaladores solo cubren Linux y Windows (`scripts/build-installer.mjs`); macOS compila, pero nadie lo prueba.

## Lista de comprobación por tema

### AltGr (teclados en español y similares)
- Windows reporta AltGr como `Ctrl+Alt`: `ctrlKey` y `altKey` llegan en `true` cuando la persona escribe `@`, `#`, `[`…
- Ya está resuelto en `packages/modules/src/settings/domain/shortcuts.ts` (`comboFromEvent` devuelve `null` si `getModifierState?.("AltGraph")`) y en `settings/ui/layout/AppShell.tsx` (`Ctrl+\`).
- Todo `keydown` nuevo que reaccione a Ctrl/Alt: usa `comboFromEvent` o comprueba `!e.getModifierState("AltGraph")`. Nunca decidas solo con `ctrlKey && altKey`.

### Rutas
- Windows usa `\`; Linux y macOS, `/`. En TS, separa y recorta con `/[\\/]/` (ejemplos: `platform-tauri/src/backup/tauriBackupPorts.ts`, `tauriRollbackStore.ts` y `workspaces/tauriWorkspaceStorage.ts`). Las pruebas usan rutas `C:\…` (`tauriBackupPorts.test.ts`).
- En Rust usa `Path`/`PathBuf`; no armes rutas concatenando texto.
- El Explorador de Windows ignora las rutas con `/` y abre Documentos: `reveal_path` en `src-tauri/src/commands/app_fs.rs` convierte `/` en `\` (RF-4). En Linux usa `xdg-open`, y en macOS, `open`.
- Para abrir URLs en Windows se usa `rundll32 url.dll,FileProtocolHandler` (`open_in_browser` en `app_fs.rs`), nunca `explorer`. Lo vigila `tests/desktop-windows.test.ts`.

### Ejecutables `.exe` y consola
- `crates/vnote-runner/src/lib.rs`: `find_tool` prueba `""`, `.exe`, `.cmd` y `.bat` en Windows. Un paso local lanza `main.exe` en Windows y `main` en Unix (RF-2).
- La app no tiene consola en Windows: cada proceso hijo pasa por `hide_console` (`CREATE_NO_WINDOW`). `main.rs` usa `windows_subsystem = "windows"` solo en la versión publicada. Lo vigila `tests/desktop-windows.test.ts`.

### Entorno de procesos hijos (Windows)
- `clean_env` en `vnote-runner` hace `env_clear()` y solo deja pasar una lista blanca: `PATH`, `LANG`, `TMP*` y variables de sistema (`SYSTEMROOT`, `WINDIR`, `COMSPEC`, `PATHEXT`, `LOCALAPPDATA`, `APPDATA`, `PROGRAMDATA`, `PROGRAMFILES(X86)`…) más las de las herramientas (`CARGO_HOME`, `GOPATH`, `JAVA_HOME`…).
- Sin esas variables, `cl.exe`, `cargo` o `go` fallan en Windows. Agrega solo variables de sistema o de herramienta, nunca personales (tokens o claves). La prueba `el_entorno_no_filtra_variables_de_la_persona` lo comprueba.

### Motor web: WebView2 frente a WebKitGTK
- Windows usa WebView2 (Chromium). Si falta, el instalador lo descarga (`bundle.windows.webviewInstallMode: downloadBootstrapper`). Linux usa WebKitGTK, que es más estricto y tiene otros fallos (arrastre HTML5, CSS reciente, foco). macOS usa WKWebView.
- No dependas del arrastre HTML5 para reordenar: RF-7 pide eventos de puntero (`editor/editing/ui/usePointerBlockDrag.ts` y `domain/dropTarget.ts` están planeados en la spec 015, Fase A, y **aún no existen**).
- Las pruebas e2e de escritorio (`tests-e2e/webdriver.ts`, con `tauri-driver`) solo corren en Linux con WebKitGTK. WebView2 se prueba a mano.

### Linux: DMABUF y Wayland
- `main.rs` fija `WEBKIT_DISABLE_DMABUF_RENDERER=1` si no está definida, porque con Wayland/NVIDIA/Mesa la ventana sale en blanco o se cierra (RF-5). Si la persona ya la definió, se respeta.
- Wayland no deja que la app controle el foco. `reminder_window_allowed()` en `main.rs` no abre la ventana de recordatorio con `WAYLAND_DISPLAY` salvo que haya `GDK_BACKEND=x11` o `VNOTE_REMINDER_WINDOW=1`. En ese caso queda solo la notificación del sistema.
- La bandeja puede no existir (algunos entornos Wayland). Si falla, `TRAY_OK` queda en `false` y cerrar la ventana cierra la app de verdad.
- Para diagnosticar: `echo $XDG_SESSION_TYPE $WAYLAND_DISPLAY $GDK_BACKEND`.

### `dragDropEnabled`
- `tauri.conf.json` → `app.windows[0].dragDropEnabled: false`. Con `true`, el manejador nativo de Tauri se queda con los eventos de arrastre y el arrastre HTML5 dentro de la página deja de funcionar en Windows (commit `63b1f50`). Consecuencia: no hay eventos `onDragDropEvent` de Tauri. Los archivos soltados se leen con el `drop` del DOM (`dataTransfer.files`).
- **Riesgo conocido:** `scripts/brand-overrides.mjs` pasa a `tauri build --config` un `app.windows` de un solo elemento. Tauri combina las configuraciones con JSON Merge Patch (`json_patch::merge`), que reemplaza los arreglos completos. Por eso los instaladores de `bun run installer` pierden `dragDropEnabled: false` y `maximized: true`. Si tocas la ventana, copia esas claves en `brandOverrides()`.

## Antes de cerrar
- Rust: `cd apps/desktop/src-tauri && cargo test -p vnote-runner` si tocaste el runner.
- `bun run typecheck` y `bun run test` (incluyen `tests/desktop-windows.test.ts` y `tests/desktop-csp.test.ts`).
- Comprobación real en Linux y, si aplica, en Windows: skill `vnote-verify-desktop`.
