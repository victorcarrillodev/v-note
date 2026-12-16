# Changesets (versionado por módulos)

Este repositorio usa **Changesets** para versionar de forma independiente cada módulo y aplicación:
- `@vnote/web` (PWA / web)
- `@vnote/desktop` (Linux, Windows, macOS)
- `@vnote/mobile` (Android, iOS / Apple)
- `@vnote/modules`, `@vnote/platform-tauri`, `@vnote/platform-web`, `@vnote/shared`

## Flujo diario
1. Al terminar un cambio que requiera nota de versión, ejecuta:
   ```bash
   bun run changeset
   ```
   Elige los módulos afectados, el tipo de incremento (`patch`, `minor`, `major`) y escribe las notas de la versión.
2. Para aplicar versiones, actualizar `CHANGELOG.md` y sincronizar `tauri.conf.json` / `Cargo.toml`:
   ```bash
   bun run version-packages
   ```
3. Para etiquetar los releases locales tras fusionar:
   ```bash
   bun run release:tag
   ```
