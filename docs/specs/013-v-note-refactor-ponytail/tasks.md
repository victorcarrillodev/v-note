# Tareas — Spec 013 Refactor «ponytail»

- [x] **T-000** Dejar `bun run test` en verde antes de refactorizar: hoy fallan 9 pruebas (`brand-hardcode`, `architecture.modules` ramas por SO, `baseControls`, `AppBackup` y `AppUnifiedBackup`) (RNF-1)
- [x] **T-001** Medición base: `git ls-files | xargs wc -l`, salida de `bunx knip` y `bunx jscpd`, conteo de `any`; se guarda en esta carpeta como `baseline.md` (RNF-5)
- [x] **T-002** Red de seguridad de respaldo: manifiesto de referencia de un espacio de ejemplo y prueba que lo compara (RNF-3)
- [x] **T-003** Eliminar `packages/modules/sync/` (RF-1)
- [x] **T-004** Borrar las exportaciones, archivos y dependencias sin uso reportados por `knip` y revisados a mano (RF-2)
- [x] **T-005** Decidir y aplicar el destino de `BackupPanel` y `backupService` heredados (RF-3)
- [x] **T-006** Partir `App.tsx`: de 1 306 a 692 líneas con `portablePreferences`, `baseManifestStore`, `PageArea`, `useUnifiedBackup`, `useRemoteApply` y `useSnapshotActions`. Lo que queda es composición (estado compartido y JSX); bajar a 400 exigiría pasar unas 40 props sin ganar claridad (RF-4)
- [x] **T-007** Partir `UnifiedBackupPanel.tsx`: de 1 157 a 874 líneas; selector, estado y secciones OAuth y GitHub pasan a `UnifiedBackupSections.tsx` (presentación pura). Se quitan `driveFolders` y `loadingFolders`, que nunca se leían, y la llamada a `listDriveFolders` que los llenaba. Los flujos de conexión siguen en el panel porque comparten estado (RF-5)
- [x] **T-008** Partir `syncMerge.ts` (958 → 437 líneas; `syncMergeShared`, `syncMergeDatabases`, `syncMergeAppFiles`) y `applyRemoteSync.ts` (663 → 249; `remotePageRows`, `applyWorkspaceFiles`). Se comprobó línea a línea que el código movido es idéntico. `computeThreeWayMerge` sigue siendo una sola función de 383 líneas: partirla sería reescribirla (RF-6)
- [x] **T-009** `jscpd` no encontró código repetido entre `appBackupService` y `unifiedBackupController`. Cambios hechos:
  - `workspacePatch` reutiliza `upsertPageInTx` en vez de su copia de 39 líneas (433 → 396).
  - `listDriveFolders` estaba sin uso desde T-007 y se borró.
  - `driveFolders.ts` sale de `googleDriveDestination` (437 → 384).
  - `inspectDestination.ts` sale de `syncOnboarding` (456 → 370).

  No se unificaron, porque no son equivalentes:
  - Los parsers de página de `workspacePatch.parsePageFile` y `remotePageRows.parsePageEntry` tratan `fullWidth` de forma distinta según la versión del formato. Unificarlos es una decisión de datos, no de refactor.
  - El `INSERT` de `restore.ts` restaura en un almacén vacío; no es un upsert (RF-6)
- [x] **T-010** Editor (RF-7):
  - `canvas/ui/canvasLimits.ts` reúne lo que el diagrama y el mapa mental tenían copiado: zoom mínimo y máximo, alto del menú y `matches`.
  - `PageHeader` pasa de 409 a 369 líneas y sus piezas sin estado van a `pageHeaderParts.tsx`.
  - `DiagramEditor` pasa de 535 a 508 líneas, con `diagramEditorParts.ts`. Lo que queda es un solo componente; partirlo sería reescribir sus hooks.
  - `session/controller.ts` (409 líneas) es una sola clase cohesiva y no se parte por 9 líneas
- [x] **T-011** `databaseService.ts` (533 → 139 líneas) queda como una cadena de clases: `DatabaseQueries` (lectura y cálculo, 200) ← `DatabaseSchema` (bases, propiedades y fórmulas, 216) ← `DatabaseService` (filas y celdas). Los cuerpos de los métodos son idénticos (verificado); `private` pasa a `protected` y la API pública no cambia (RF-8)
- [x] **T-012** `main.rs` (601 → 197 líneas) → `commands/{db,assets,runner,app_fs,keychain,backup_folder,oauth}.rs`. El código movido es idéntico (verificado); solo cambian la visibilidad `pub(crate)` y las rutas de `generate_handler!`. La bandeja y las ventanas se quedan en `main.rs`. `cargo test --workspace` pasa (RF-9)
- [x] **T-013** Unificados 6 de los 8 duplicados de `jscpd` (RF-10):
  - El upsert de página (T-009) y `authFetch` (T-014).
  - El tipo de página leída: `ParsedPage` se reutiliza en `workspacePatch` y `restore`.
  - `withoutDestination` en el puerto de sincronización, usado por los almacenes de Tauri y web.
  - El hook `useToolbarPanel`, compartido por `ColorsButton` y `UnderlineButton`.

  Quedan sin unificar:
  - Lectura y `INSERT` de `restore.ts`: valida otra cosa y escribe en un almacén vacío.
  - `main.tsx` de escritorio y web: código de arranque de cada app.
  - `AttachmentViewer`/`PdfLightbox`: trabajo de otra sesión, aún sin commit
- [x] **T-014** `destinations/authFetch.ts`: Drive y Dropbox comparten la petición autenticada con su reintento tras renovar el token al recibir 401 (RF-11).
  - GitHub no se une: su cliente usa token fijo y clasifica errores propios (límite de tasa con `retryAt`, ref en conflicto).
  - La paginación es distinta en cada API (`nextPageToken`, `cursor`/`has_more`, árbol de git); unificarla sería un adaptador nuevo, no una deduplicación
- [~] **T-015** El conteo baja de 52 a 43 (no se llega a ≤ 10) (RF-12).
  - `LooseJson` reúne los 4 `Record<string, any>` de lectura de respaldos.
  - `LooseEditor` reúne los 3 `type Ed = any`.
  - `CommentsPanel` se tipa con `Transaction` (4 → 0).

  De lo que queda:
  - 23 son `react-hooks/exhaustive-deps`: dependencias parciales a propósito. Además, el repo no tiene linter, así que esos comentarios solo documentan la intención. Quitarlas cambiaría cuándo corren los efectos.
  - 5 están en `testSupport` o son `no-control-regex` legítimos.
  - 15 son `any` reales en fronteras externas (JSON de GitHub y Unsplash, sqlite-wasm, eventos de `SpellField`). Tiparlos exige validadores nuevos, fuera de un refactor sin cambios
- [x] **T-016** Se reconfirma el `shortcut:` de `syncMergeAppFiles.ts`. Para propagar borrados del diccionario hace falta el contenido base, y `MergeInput.base` solo trae hashes. Resolverlo exige guardar la lista base en el estado local, que es un cambio de formato y de comportamiento y queda fuera de un refactor. El comentario ya explica el motivo (RF-13)
- [x] **T-017** Coherencia UI: la línea base baja de 3 a 2 (RF-14).
  - El `text-white` ×5 de la portada pasa al token nuevo `--c-on-media`, definido en ambos temas.
  - Quedan las 2 `ownOverlay` documentadas en la guía. `ReminderPopup` es una ventana del sistema. `CanvasFrame` amplía el mismo lienzo; pasarlo a `Dialog` lo desmontaría y perdería su estado. Quitarlas cambiaría el comportamiento
- [x] **T-018** Cierre: medición y pruebas en `baseline.md` § Cierre. Pasan typecheck, test (con las pruebas de arquitectura y coherencia) y cargo test. En e2e no hay fallos nuevos: los 13 que fallan ya fallaban antes de la spec (RNF-1..5)
