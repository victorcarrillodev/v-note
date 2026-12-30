# Tarea ODD: Auditoría de compatibilidad Windows — Spec 018 (§1–§8)

- **Clasificación:** Revisión / Corrección
- **Estado:** Completada en Linux + compilación cruzada Windows MSVC + E2E Chrome real (verificación física en equipo Windows listada al final)
- **Fecha:** 2026-12-29
- **Spec:** `docs/specs/018-v-note-fixtures/` (§1–§8)

## Hallazgos y correcciones aplicadas

### 1. §8 Sincronización Windows ↔ Linux (falsos cambios de preferencias e identidad)
- **`packages/modules/src/backup/application/unifiedBackupController.ts`**: `loadBaseFiles(dest.kind)` se llamaba *después* de `bi.buildLocalState(...)`, por lo que `seedPortablePreferencesFromBytes` nunca recibía `baseFiles` al reiniciar la app. En cada reinicio en Windows/Linux, `prefCache` arrancaba vacío y re-timbraba `updatedAt: nowMs` en `app/preferences.json`. Se movió `loadBaseFiles` antes de `buildLocalState` y se pasó `{ baseFiles, deviceId: localState.deviceId }`.
- **`packages/modules/src/backup/application/appBackupService.ts`**: soporte de `deviceId?: string` opcional en `buildLocalState` / `buildPortablePreferencesBytes`.
- **`packages/modules/src/shell/ui/app/services.tsx`** y **`useUnifiedBackup.ts`**: `UnifiedBackupRuntime.deviceName?: string` (inyectado desde plataforma, sin `if (os)` en `packages/modules`), `deviceIdFactory: () => newId()` y `defaultDeviceName: unifiedBackup.deviceName ?? "Equipo"` (también en `runLegacyConflictCleanupOnce`).
- **`apps/desktop/src/main.tsx`**: lee `TauriSystemInfo` e inyecta `deviceName` (`"Windows"`, `"macOS"`, `"Linux"` o `"Equipo"`).

### 2. Capa Rust/Tauri de escritorio para Windows
- **`apps/desktop/src-tauri/crates/vnote-db/src/fsutil.rs`**: `remove_file_with_retry` ahora es `pub`.
- **`apps/desktop/src-tauri/crates/vnote-db/src/backup_fs.rs`** y **`assets.rs`**: las eliminaciones usan `remove_file_with_retry` para tolerar bloqueos transitorios de Defender, OneDrive o Drive Desktop en Windows (os error 5/32/33).
- **`apps/desktop/src-tauri/src/commands/backup_folder.rs`**: respeta `VNOTE_CONFIG_DIR` vía `app_fs::dir_from` y recorta `\r\n` / espacios al leer `backup-folder.txt`.
- **`apps/desktop/src-tauri/crates/vnote-runner/src/lib.rs`**:
  - Java añade `-Dstdout.encoding=UTF-8` y `-Dstderr.encoding=UTF-8` para evitar mojibake en JDK 19+ en Windows.
  - `clean_env` incluye variables de sistema/compilador de MSVC/SDK/MinGW (`VCINSTALLDIR`, `VSCMD_VER`, `WindowsSdkDir`, `WindowsSDKVersion`, `UniversalCRTSdkDir`, `UCRTVersion`, `LIBPATH`, `ProgramW6432`, `PUBLIC`, `ALLUSERSPROFILE`, `MSYSTEM`, `MINGW_PREFIX`) sin filtrar secretos personales.
  - `drain` reporta finalización por canal con `recv_timeout(250 ms)` tras salir el proceso padre para evitar cuelgues en Windows si un proceso nieto huérfano retiene `stdout`/`stderr`.

### 3. Teclado AltGr (español en Windows) y arrastre en UI de Spec 018
- Blindado `!e.altKey && !e.getModifierState?.("AltGraph")` en:
  - `packages/modules/src/editor/editing/ui/ColumnRow.tsx` (`Ctrl+Z`/`Ctrl+Y` en barra/tirador)
  - `packages/modules/src/editor/editing/ui/code/codeRun.tsx` (`Ctrl+Enter` en `StdinField`)
  - `packages/modules/src/spellcheck/ui/ReviewPanel.tsx` (`Ctrl+Enter` en «Cambiar por»)
  - `packages/modules/src/spellcheck/ui/SpellField.tsx` y `spellPlugin.ts` (`Ctrl+.`)
  - `packages/modules/src/editor/editing/ui/BlockDragMenu.tsx` (`Ctrl+C`/`Ctrl+X`)
  - `packages/modules/src/editor/editing/ui/PageEditor.tsx` (`editAttempt` en página bloqueada)
- **`packages/modules/src/stickies/ui/StickyGrid.tsx`**: `onDragStart` establece `dataTransfer.setData("text/plain", note.id)` y `effectAllowed = "move"` (conviviendo con el arrastre por puntero).

### 4. Pruebas nuevas y actualizadas
- **`tests-e2e/windowsSpec018.e2e.test.ts`**: E2E en Chrome real (motor Blink/WebView2) cubriendo §1 AltGr, §2/§4 CRLF + ejecución JS + saneamiento de descarga NTFS (`con.js` → `_con.js`), §5 columnas por teclado + AltGr+Z + recarga, §7 `ColorInput` encima del `Drawer` con hex sin `#` y Escape.
- Pruebas unitarias añadidas en: `unifiedBackupController.test.ts` (reinicio y `deviceIdFactory`/`defaultDeviceName`), `tests/desktop-windows.test.ts` (`vnote-db` retry, `backup_folder`, `vnote-runner` UTF-8/MSVC/`recv_timeout`), `ReviewPanel.test.tsx`, `colorInputInDrawer.test.tsx` (AltGr+3 y alineación de `border-[var(--c-danger)]`), `fileEditor.test.ts` (`Ctrl+Shift+7` y AltGr) y `ColumnRow.test.tsx` (AltGr+Z/Y).

## Evidencia verificada (2026-12-29)

| Comprobación | Resultado real observado |
|---|---|
| `bun run typecheck` | **0 errores** (`tsc -b`) |
| `bun run test` | **634/635 archivos en verde (6118/6120)**; los 2 timeouts en `catalog.test.tsx` bajo carga pasaron **19/19** en ejecución aislada (**635/635, 6120/6120**) |
| `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml --workspace` | **85/85 pruebas en verde** (`assets` 10, `backup_fs` 8, `db` 11, `fsutil` 21, `vnote-desktop` 13, `vnote-links` 3, `vnote-runner` 19) |
| `cargo xwin check --target x86_64-pc-windows-msvc --workspace --release --offline` | **exit 0** (0 errores en todo el código `#[cfg(windows)]`; solo avisos menores `unused_mut` en `make_private_dir` y `libc` sin uso en Windows) |
| E2E Chrome real `windowsSpec018.e2e.test.ts` | **4/4 en verde** (50 s) |
| E2E Chrome real Lote A (§1–§4) | **7/7 archivos, 189/189 pruebas en verde** (`codeFileView` 50, `copyPaste` 53, `headings` 42, `spellPanel` 27, `codeRunMenu` 8, `spellFixtures` 5, `pythonInput` 4) |
| E2E Chrome real Lote B (§5–§8) | **5/5 archivos, 95/95 pruebas en verde** (`columns` 90, `sync` 2, `stickyGroups` 1, `syncConflicts` 1, `pageCustomColors` 1; 2 avisos RPC `onTaskUpdate` de Vitest por `vite build` síncrono en `startWeb`, sin fallos de prueba) |
| Escritorio Linux release (`vnote-verify-desktop`) | `apps/desktop/src-tauri/target/release/vnote-desktop` compilado (`tauri build --no-bundle`, 53 s) y arrancado aislado en Wayland (`dbus-run-session`, `mktemp -d`): `ALIVE_AFTER_6S=yes`, 0 `panicked`, 0 errores WebKit/EGL/GBM/DMABUF/CSP/bandeja |
| Líneas base protegidas | `git diff` vacío en `architecture.legacy.json`, `coherence.baseline.json`, `looseValues.baseline.json`, `cssAllowlist.json` |

## Pendientes que solo pueden comprobarse en Windows físico
No existe host Windows ni `wine`/`tauri-driver` en este entorno (`playwright`/`playwright-cli` tampoco están instalados; se usó Chrome CDP de `tests-e2e/`). Lista para validar manualmente en Windows 10/11 (WebView2):
1. Escribir `@`, `#`, `[`, `]`, `\`, `}` con tecla AltGr física en teclado español dentro de editor, «Cambiar por», campo Hex en «Opciones de la página» y bloques de código.
2. Arrastrar bloques por asa, columnas y sticky notes (en lienzo y cuadrícula) en WebView2 real.
3. «Abrir carpeta» del espacio (`explorer` con `\`) y conexión OAuth (`rundll32 url.dll,FileProtocolHandler`, retorno loopback con preconnect de Edge/Chrome).
4. Ejecutar Rust (`rustc`/`cl.exe`), C++ (`g++`), Java (acentos en consola UTF-8) y Bash (Git Bash frente a stub WSL) sin abrir ventanas de consola.
5. Respaldo en carpeta sincronizada con OneDrive / Drive Desktop bajo Windows Defender (reintentos `rename_with_retry` / `remove_file_with_retry`).
6. Ciclo real Windows ↔ Linux con la misma cuenta verificando 0 subidas falsas de `app/preferences.json` tras reiniciar.
7. Instalador NSIS (`v-note_0.5.0-beta.2_x64-setup.exe`): ausencia de consola, bandeja del sistema y preservación de `dragDropEnabled: false` (`brand-overrides.mjs`).

## Notas
- Durante la auditoría se observaron cambios sin stage en el árbol de trabajo ajenos a esta tarea (`packages/shared/src/design/controls/*`, `docs/design/*`, `catalog/*`, `WelcomeScreen.tsx`, `AppShell.tsx`); no se revirtieron. Solo se actualizó la aserción de clase en `colorInputInDrawer.test.tsx:378` (`ring-[var(--c-danger)]` → `border-[var(--c-danger)]`) para reflejar el cambio ya presente en `controls.tsx`.
- No se realizó `git commit` ni `git push`.
