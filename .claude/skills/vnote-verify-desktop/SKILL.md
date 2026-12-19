---
name: vnote-verify-desktop
description: Úsala SIEMPRE que tengas que comprobar un cambio en la app de escritorio (Tauri), sea de Rust, `tauri.conf.json`, `platform-tauri` o algo que se comporte distinto en Linux o Windows. Explica cómo compilar (`tauri dev` / `tauri build`), lanzar sin tocar los datos de la persona, leer el log y qué revisar en cada sistema.
---

# vnote-verify-desktop: compilar, lanzar y comprobar el escritorio

Las pruebas unitarias no sustituyen esto: si el cambio toca el escritorio, se cierra solo con lo que se vio en la app real.

## 1. Compilar
Los scripts `tauri` y `dev` viven en `apps/desktop/package.json`; desde la raíz no existen.
- **Desarrollo:** `cd apps/desktop && bun run tauri dev`. Levanta Vite en `http://localhost:1430` y una compilación de depuración con DevTools (clic derecho → Inspeccionar). En Windows también abre una consola con el log.
- **Binario de producción sin instalador:** `cd apps/desktop && bunx tauri build --no-bundle` → `apps/desktop/src-tauri/target/release/vnote-desktop` (`.exe` en Windows). Es el que usan las pruebas e2e.
- **Instaladores:** `bun run installer` desde la raíz (Linux: `.deb`/`.AppImage`/`.rpm`; Windows: NSIS y `.msi`) → `releases/<versión>/`. Desde Linux, `bun run installer:windows` compila el `.exe` de NSIS con `cargo-xwin`, pero no permite ejecutarlo. `bun run install:linux` instala el AppImage solo para tu usuario.
- Ojo: `bun run installer` pasa `--config` con `brandOverrides()`, que reemplaza `app.windows` entero (ver la skill `vnote-platform`, `dragDropEnabled`). Comprueba la ventana en el instalador, no solo en `tauri dev`.

## 2. Lanzar sin tocar los datos de la persona
```bash
S=$(mktemp -d)   # o tu scratchpad; nunca el directorio de datos real
VNOTE_DATA_DIR=$S/data VNOTE_CONFIG_DIR=$S/config VNOTE_QUIT_ON_CLOSE=1 \
  apps/desktop/src-tauri/target/release/vnote-desktop 2>&1 | tee $S/desktop.log
```
- La app es de instancia única: si otra está abierta, la nueva solo la enfoca y termina. Ciérrala o lanza dentro de `dbus-run-session`.
- Otras variables útiles (`main.rs`, `app_fs.rs`): `VNOTE_EXPORT_DIR`, `VNOTE_TICK_MS`, `VNOTE_REMINDER_WINDOW=1` y `VNOTE_FORCE_SHORTCUT_FAIL=1`.

## 3. Revisar el log
- No hay plugin de log: el log de Rust es la salida de error (`eprintln!`) en la terminal. Busca `panicked`, `error al iniciar la aplicación`, `bandeja no disponible` y errores de WebKit, EGL, GBM o DMABUF.
- El log de JS está en DevTools (solo en depuración).
- En Windows, la versión publicada no tiene consola (`windows_subsystem`). Para ver el log usa `tauri dev` o `bunx tauri build --debug`.

## 4. Qué revisar
**Linux** (anota `echo $XDG_SESSION_TYPE` y la GPU):
- La ventana abre sin quedarse en blanco, sobre todo en Wayland con NVIDIA (`WEBKIT_DISABLE_DMABUF_RENDERER`).
- La primera vez abre maximizada (`maximized: true`).
- La bandeja aparece; si no, cerrar la ventana cierra la app.
- La ventana de recordatorio solo sale con X11 (o con `VNOTE_REMINDER_WINDOW=1`); en Wayland queda solo la notificación.
- «Abrir carpeta» del espacio (`reveal_path` → `xdg-open`) funciona.

**Windows** (WebView2):
- AltGr escribe `@`, `#`, `[` y `]` en el editor sin disparar atajos (también con `Ctrl+\`).
- El arrastre de bloques funciona.
- «Abrir carpeta» abre esa carpeta y no Documentos.
- Un bloque Rust o C++ compila y ejecuta `main.exe`, sin abrir ventanas de consola.
- Al instalar o abrir no aparece una consola junto a la ventana.

**Automático (solo Linux):** `bun run test:e2e`, o un archivo suelto con `bunx vitest run -c vitest.e2e.config.ts tests-e2e/desktopShell.e2e.test.ts`. Necesita el binario de producción, `~/.cargo/bin/tauri-driver` y pantalla.

## 5. Reportar
Indica el SO, la sesión gráfica, el tipo de compilación (dev, release o instalador), qué comprobaste y qué viste en el log. Si no puedes ejecutar en Windows (por ejemplo, desde Linux), dilo y deja la lista de Windows como pendiente para la persona; no la des por buena.
