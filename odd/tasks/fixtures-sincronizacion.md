# Tarea ODD: Fixtures de sincronización (conflictos entre equipos)

- **Clasificación:** Corrección
- **Estado:** Cerrada (2026-12-28; binario Linux release y web e2e en verde, verificación manual en Windows omitida por decisión del usuario)
- **Fecha:** 2026-12-28
- **Spec:** `docs/specs/018-v-note-fixtures/` (§8); modifica RF-5.2 y RF-5.3 de la spec 007
- **Objetivo:** Que lo trabajado en un equipo aparezca en el otro con la misma cuenta sin conflictos falsos ni páginas duplicadas, que los cambios de ambos se combinen y que «Revisar conflictos» funcione.

## Arquitectura
- Tipos compartidos en `packages/modules/src/backup/domain/conflictReviewTypes.ts` (cumple `tests/architecture.modules.test.ts`).
- Fusión pura en `packages/modules/src/backup/domain/` (`syncMerge.ts`, `mergePage.ts`, `mergeCollections.ts`, `syncMergeDatabases.ts`).
- Revisión, resolución (`keep_local`, `keep_remote`, `keep_both` con UUID nuevo y copia a papelera), filtro de copias vivas y limpieza única con punto de seguridad local en `packages/modules/src/backup/application/conflictReview.ts`.
- Contenido del último punto común y cierre de ventana mediante puertos con adaptadores en `platform-web` y `platform-tauri`.
- Fuente única de conflictos pendientes en `UnifiedBackupController` (preservando `pendingConflicts` en estados de error y preservando la base previa para páginas diferidas por `ActiveEditorGuard`).
- Versiones desplazadas por la API pública de `content/history` (`recordConflictVersion`).
- Pantalla de revisión lado a lado en `backup/ui/ConflictReviewDialog.tsx` conectada desde `SyncStatusBadge`, `ConflictNotice`, `UnifiedBackupPanel` y `App.tsx`.
- Recarga remota segura en `PageEditor.tsx` preservando cursor, foco y scroll tras `setRemoteRev` (sin mutar `XmlFragment` bajo `y-prosemirror`, manteniendo `PageEditorCodeView.test.tsx` intacto). `DocSession.reloadFromRemote()` disponible y probado para uso puro.

## Fases
1. Diagnóstico y último punto común (T-105..T-107) — [x].
2. Combinación (T-108..T-113) — [x].
3. Cuándo se sincroniza (T-114..T-115) — [x].
4. Revisión (T-116..T-120) — [x].
5. Cierre (T-121, T-122, T-124) — [x]; T-123 binario Linux verificado, prueba real Windows ↔ Linux pendiente.

## Evidencias verificadas (2026-12-28)
- `bun run typecheck`: 0 errores (`tsc -b`).
- `bun run test`: **632/632 archivos, 6084/6084 pruebas en verde** (incluye `conflictReview.test.ts`, `ConflictReviewDialog.test.tsx` con `axe-core`, `docSession.remote.test.ts`, `unifiedBackupController.test.ts`, `syncFalseConflicts.repro.test.ts`, `AppUnifiedBackup.test.tsx`, `PageEditorCodeView.test.tsx`, arquitectura, coherencia de diseño e i18n).
- `bun packages/shared/src/design/check-file.ts`: 0 avisos en los 5 archivos UI de respaldo tocados. Sin crecimiento en ninguna línea base.
- `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml`: **10/10 pruebas en verde**.
- e2e Chrome real (`vitest.e2e.config.ts`):
  - `tests-e2e/syncConflicts.e2e.test.ts` (T-122): **1/1 en verde**.
  - `tests-e2e/sync.e2e.test.ts` (T-080, T-081): **2/2 en verde**.
- Escritorio Linux (`vnote-verify-desktop`): compilado `apps/desktop/src-tauri/target/release/vnote-desktop` (`release --no-bundle`) y verificado arranque aislado en Manjaro Linux / Wayland (`dbus-run-session`, vivo tras 7 s, 0 `panicked`, 0 errores WebKit/EGL/GBM/DMABUF/CSP).

## Pendientes externos
- Verificación manual Windows ↔ Linux con la misma cuenta real (T-123), WebView2 y pruebas nativas con `tauri-driver` (no instalado en este entorno).
- Playwright CLI no está instalado en este entorno (la verificación real de navegador se ejecutó mediante Chrome CDP en `tests-e2e/`).
