# apps/mobile

Estado: **contenedor Tauri escrito; falta generar y probar Android** (spec 021).

Ensamblado de la app móvil: monta la misma UI responsiva (`@vnote/modules/shell/ui`) con los módulos y los adaptadores de `platform-web` (SQLite/OPFS en el webview), sin lógica de negocio. `bun run --cwd apps/mobile dev` la sirve en el puerto 1450 y `build` genera `dist/`.

Pendiente (requiere Android SDK/NDK o Xcode, no verificable en CI de escritorio):
- `bunx tauri android init` / `ios init` y `src-tauri/` con `tauri::mobile_entry_point`.
- Adaptadores nativos en `packages/platform-tauri/src/os/android|ios` (Keystore/Keychain, SAF, notificaciones) para sustituir al llavero en memoria.
- Shell con navegación y gestos móviles sobre la UI responsiva.

Ver `docs/architecture.md` y `odd/tasks/arquitectura-modular.md`.
