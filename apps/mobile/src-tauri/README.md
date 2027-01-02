# apps/mobile/src-tauri

Contenedor Tauri 2 de Android (spec 021). Registra los comandos compartidos de `apps/desktop/src-tauri/crates/vnote-commands`.

Estado: compila en el escritorio (`cargo check`); **aún no se ha generado ni probado el proyecto Android**.

## Preparar el entorno (T-001)
1. JDK 17, y Android SDK (platform-tools, platform 35, build-tools) y NDK; definir `JAVA_HOME`, `ANDROID_HOME` y `NDK_HOME`.
2. `rustup target add aarch64-linux-android x86_64-linux-android`
3. En `apps/mobile`: `bun run tauri android init` y `bun run tauri android dev`.
