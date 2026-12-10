---
feature: drive-bidirectional-sync
status: in-progress
created: 2026-12-08
updated: 2026-12-08
authorized-by: usuario / 2026-12-08 / aprobación de plan_sincronizacion_drive.md
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
- S1: Eliminar la leyenda `(restaurado)` al restaurar o sincronizar espacios de trabajo y conservar su identidad exacta (`id`, `name`, `color`, `isCaptureDefault`) sin duplicarlos ni clonarlos cuando ya existen localmente.
- S2: Sincronización bidireccional automática entre 2 o más equipos vinculados al mismo destino unificado (Google Drive, carpeta sincronizada, Dropbox, GitHub): lo escrito en una PC (páginas, subpáginas, jerarquía, bloques, bases de datos, etiquetas, adjuntos, papelera) aparece automáticamente en las demás.
- S3: Reconciliación segura de 3 vías sin pérdida silenciosa de datos (ediciones concurrentes offline en la misma página conservan la más reciente y guardan la otra como página de conflicto `"<Título> (conflicto <fecha>)"`).
- S4: Permitir vincular Google Drive / destino unificado y restaurar/sincronizar desde una instalación limpia sin exigir crear un espacio vacío previo, y refrescar en vivo la UI (selector de espacios, árbol lateral y editor de página abierto).

## Tareas
- [ ] T-1 (S1, S4) route=inline commit=- Extender `WorkspaceManager` (identidad `id`/`color` + supresión de eco `withoutWriteNotification`) y actualizar `restoreAllFromBackup`, `restoreAsNewWorkspace` y `RestoreWizard` sin sufijo `(restaurado)` y con actualización in-place idempotente. Pruebas primero.
- [ ] T-2 (S2) route=inline commit=- Añadir descarga selectiva `downloadFiles` en `BackupDestination` (Drive, Carpeta local, Dropbox, GitHub) y aplicador incremental SQLite por espacio (`applyWorkspaceFiles` / `applyWorkspaceDiff`). Pruebas primero.
- [ ] T-3 (S2, S3) route=inline commit=- Implementar motor de sincronización bidireccional de 3 vías (`AppBackupService.syncBidirectional` con manifiesto base persistente, *pull-before-push*, fusión por página y copias de conflicto sin pérdida). Pruebas primero.
- [ ] T-4 (S2, S4) route=inline commit=- Integrar disparadores automáticos (inicio, foco/visibilidad/red, sondeo cada 30 s, debounce 6 s al escribir), activación automática al conectar Drive, acceso sin espacio previo en `App.tsx` y refresco en vivo de `WorkspaceController` y `PageEditor`. Pruebas primero.
- [ ] T-5 (S1-S4) route=inline commit=- Verificar `bun run typecheck`, `bun run test` y `tests/architecture.test.ts` en verde.

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|

## Log
- L1: 2026-12-08 Creación de ficha ODD tras aprobación del usuario sobre el plan de sincronización bidireccional y restauración limpia.
