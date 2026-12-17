# Spec 013 — Refactor «ponytail»: menos código, misma app

## 1. Objetivo

Reducir y simplificar el código de toda la app **sin cambiar su comportamiento**: borrar lo muerto, partir los archivos gigantes por responsabilidad, unificar lo duplicado y cerrar la deuda marcada. La regla guía es *la línea que no existe no falla*: borrar antes que mover, mover antes que reescribir, y no añadir abstracciones, opciones ni dependencias.

Punto de partida medido (2026-12-17): 724 archivos TS/TSX de producción, 625 de prueba; módulo `backup` con 11 709 líneas; 55 usos de `any` / `@ts-ignore` / `eslint-disable`; 3 excepciones en `coherence.baseline.json`.

## 2. Requisitos funcionales

### A. Borrar código muerto
- **RF-1 Paquete huérfano `packages/modules/sync/`:** está fuera de `src/`, nada lo importa y duplica con stubs (`SyncService`, `GoogleDriveSyncService`, `GitHubAutoBackup`) lo que ya hace `backup`. Se elimina completo.
- **RF-2 Exportaciones sin uso:** detectar con `bunx knip` (ejecución puntual, **no** se agrega como dependencia) los archivos, exportaciones y dependencias de `package.json` sin consumidores; se borran salvo que formen parte de un `index.ts` público con consumidor real o de un contrato de puerto.
- **RF-3 Respaldo heredado vs unificado:** decidir si `BackupPanel` + `backupService` siguen siendo alcanzables desde `App.tsx` o si `UnifiedBackupPanel` + `unifiedBackupController` ya los sustituyen. Si no son alcanzables por la persona usuaria, se eliminan con sus pruebas e i18n; si sí, se documenta por qué conviven.

### B. Partir archivos gigantes (sin reescribir lógica)
Umbral: ningún archivo de producción supera **400 líneas** salvo i18n y datos (`guidePlan.ts`). Se extrae por responsabilidad dentro del mismo módulo, sin capas nuevas.
- **RF-4 `shell/ui/app/App.tsx` (1 321):** extraer el arranque y la bienvenida, el cableado del respaldo y los atajos globales y la paleta a hooks o componentes hermanos en `shell/ui/app/`. `App.tsx` solo compone.
- **RF-5 `backup/ui/UnifiedBackupPanel.tsx` (1 157):** una sección por destino o estado en archivos hermanos; el panel solo orquesta.
- **RF-6 `backup/domain/syncMerge.ts` (958), `appBackupService.ts` (750), `unifiedBackupController.ts` (737), `applyRemoteSync.ts` (663), `syncOnboarding.ts` (456), `workspacePatch.ts` (433), `googleDriveDestination.ts` (437):** separar funciones puras por entidad (páginas, bloques, bases de datos o assets) y eliminar las duplicadas entre `appBackupService` y `unifiedBackupController`.
- **RF-7 Editor:** `DiagramEditor.tsx` (535), `MindMapEditor.tsx` (407), `PageHeader.tsx` (409) y `session/ui/controller.ts` (409); extraer lo que compartan los dos editores de diagramas a `editor/diagram/ui/`.
- **RF-8 `content/databases/domain/databaseService.ts` (533):** separar consulta, mutación y esquema.
- **RF-9 `apps/desktop/src-tauri/src/main.rs` (601):** mover los comandos Tauri por área a módulos Rust (`commands/*.rs`); `main.rs` solo registra.

### C. Unificar duplicados
- **RF-10 Duplicación entre editores, destinos y paneles:** medir con `bunx jscpd` (puntual) y unificar los bloques de 15 o más líneas repetidos en 2 o más sitios, en el módulo dueño o en `shared` si los usan 2 o más módulos.
- **RF-11 Destinos de respaldo:** `googleDrive`, `dropbox`, `github` y `packed` comparten reintento, paginación y manejo de errores HTTP; se dejan en una sola función del módulo `backup`, sin clase base nueva.

### D. Tipado y deuda marcada
- **RF-12 Tipos laxos:** bajar de 55 a **≤ 10** los `any`, `@ts-ignore` y `eslint-disable` en producción; cada uno que quede lleva un comentario de una línea con su porqué.
- **RF-13 Deuda `shortcut:`:** resolver o reconfirmar con fecha la marca de `syncMerge.ts:720` (los borrados concurrentes no se propagan).
- **RF-14 Línea base de coherencia UI:** llevar `coherence.baseline.json` de 3 a **0** excepciones (`CanvasFrame`, `PageHeader` y `ReminderPopup`).

## 3. Requisitos no funcionales
- **RNF-1 Cero cambios de comportamiento:** las pruebas actuales (incluidas `golden.test.ts`, el contrato `sqlStore.contract.ts` y `App.test.tsx`) no se modifican salvo para seguir un archivo movido. Si una prueba necesita cambiar su aserción, la tarea se detiene y se revisa.
- **RNF-2 Cero dependencias nuevas** (constitución, art. 1). `knip` y `jscpd` solo se usan con `bunx`.
- **RNF-3 Datos intactos:** sin migraciones de esquema ni cambios en el formato de respaldo ni de Yjs; el respaldo y la restauración de un espacio real se prueban antes y después.
- **RNF-4 Arquitectura:** `tests/architecture.test.ts` en verde; `architecture.legacy.json` sigue vacío; nada sale ni entra de `shared` sin que lo usen 2 o más módulos.
- **RNF-5 Medible:** cada tarea reporta el balance de líneas (`git diff --stat`), que debe ser negativo o neutro en las extracciones.

## 4. Decisiones de diseño
| Tema | Decisión |
|------|----------|
| Orden | Borrar (A), luego partir (B), luego unificar (C) y al final tipar (D): cada fase reduce lo que la siguiente tiene que leer |
| Herramientas | `bunx knip` y `bunx jscpd` puntuales; sin configuración permanente |
| Extracciones | Archivos hermanos en la misma carpeta; sin carpetas técnicas (`utils`, `helpers`) ni clases base |
| Fuera de alcance | Nuevas funciones, rediseño visual, cambio de stack, reescritura del merge de sincronización |
