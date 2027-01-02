# apps/mobile/src-tauri

Contenedor Tauri 2 de Android (spec 021). Registra los comandos compartidos de `apps/desktop/src-tauri/crates/vnote-commands`.

Estado: probado en emulador (API 36, x86_64); falta probar en un teléfono real.

## Preparar el entorno (T-001)
1. JDK 17, y Android SDK (platform-tools, platform 36, build-tools 36) y NDK 28; definir `JAVA_HOME`, `ANDROID_HOME` y `NDK_HOME`.
2. `rustup target add aarch64-linux-android x86_64-linux-android`
3. En `apps/mobile`: `bun run tauri android dev`, o `bun run tauri android build --debug --apk --target aarch64`.
