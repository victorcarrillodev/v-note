---
feature: account-connection
status: done
created: 2026-12-03
updated: 2026-12-03
authorized-by: usuario / 2026-12-03 / implementar mejor conexión de cuentas (Google Drive, Dropbox, GitHub)
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
- S1: en una sesion dentro de desktop me dijiste que podrias hacer una mejor implementacion de la conexion de cuentas como google drive, dropbox, github etc, quiero que la implementes ahora

## Tareas
- [x] T-1 (S1) route=inline commit=- Mejorar núcleo OAuth PKCE, cuenta conectada y carpetas de Drive; añadir GitHub Device Flow, descubrimiento/creación de repos y resolución de client IDs por defecto (`packages/core/src/backup/`, `packages/core/src/brand.ts`). Risk: ítem 2 (OAuth/tokens en llavero) e ítem 3 (contrato DestinationConfig).
- [x] T-2 (S1) route=inline commit=- Permitir GitHub Device Flow en CSP y apertura de navegador OAuth en Tauri (`apps/desktop/src-tauri/`, `apps/desktop/src/main.tsx`, `packages/ui/src/app/services.tsx`). Risk: ítem 2 (CSP `connect-src` y whitelist `is_oauth_url`).
- [x] T-3 (S1) route=inline commit=- Rediseñar `UnifiedBackupPanel` con conexión en un clic, identidad de cuenta, selector/creación de carpeta en Drive, Device Flow + selector/creación de repo en GitHub y configuración avanzada colapsable (`packages/ui/src/backup/`, `packages/ui/src/i18n/`). Risk: ítem 3 (contrato `UnifiedBackupRuntime`).
- [x] T-4 (S1) route=inline commit=- Pruebas unitarias RED→GREEN y verificación completa (`typecheck`, `vitest`, `cargo test`, `v-ia`). Risk: none.
<!-- route=inline|delegated(<motivo: exploración | escritores paralelos | respaldo de contexto | verificador independiente>); cada tarea de código cierra con "Risk: ítem N (motivo)" o "Risk: none" -->

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-1 | `bun x vitest run packages/core/src/backup/githubAuth.test.ts` | 4/4 pruebas en verde | 2026-12-03 |
| T-1 | `bun x vitest run packages/core/src/backup/oauthPkce.test.ts` | 10/10 pruebas en verde | 2026-12-03 |
| T-2 | `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml -p vnote-db --test backup_fs` | 7/7 pruebas en verde | 2026-12-03 |
| T-3 | `bun x vitest run packages/ui/src/backup/UnifiedBackupPanel.test.tsx` | 9/9 pruebas en verde | 2026-12-03 |
| T-4 | `bun run typecheck && bun run test` | `tsc -b` sin errores; 387/387 archivos, 3898/3898 pruebas en verde | 2026-12-03 |

## Log
- L1: en una sesion dentro de desktop me dijiste que podrias hacer una mejor implementacion de la conexion de cuentas como google drive, dropbox, github etc, quiero que la implementes ahora
