# Plan — Spec 014 Post-its (tableros de notas rápidas y lienzo libre)

Sin dependencias externas nuevas. El módulo `packages/modules/src/stickies/` sigue la arquitectura vertical (`docs/architecture.md`) y el sistema de diseño (`@vnote/shared/design`, spec 011).

- **`modules/content` (migración SQLite)**:
  - `db/domain/migrations.ts`: añadir migración con las tablas `sticky_boards`, `sticky_groups` y `sticky_notes` (incluyendo índices por `board_id`, `trashed_at` y `reminder_at`).
- **`modules/stickies` (módulo nuevo)**:
  - `domain/`: tipos (`StickyBoard`, `StickyNote`, `StickyGroup`, `StickyColor`, `BoardViewMode`), parser/serializador de Markdown ligero y checklists (`toggleChecklistLine`), lógica pura de layout 2D (snap a rejilla, límites mínimos de tamaño, orden en cuadrícula) y exportación a Markdown.
  - `ports/`: `StickyRepo` (puerto de persistencia para tableros, grupos y post-its).
  - `application/`: `StickyService` (casos de uso: CRUD de tableros/grupos/notas, fijar, archivar, papelera, restaurar, duplicar, convertir en página vía puerto de páginas, búsqueda local, exportación Markdown) y `SqliteStickyRepo` (adaptador SQLite sobre `SqlStore`).
  - `i18n/`: `es-MX.ts` y `en.ts` bajo la clave `stickies.*`.
  - `ui/`: `StickiesView.tsx`, `StickyGrid.tsx`, `StickyCanvas.tsx`, `StickyCard.tsx`, `StickyDetailDialog.tsx`, `QuickStickyDialog.tsx`, construidos exclusivamente con componentes y tokens de `@vnote/shared/design`.
  - `index.ts` y `ui/index.ts`: API pública del módulo (`@vnote/modules/stickies` y `@vnote/modules/stickies/ui`).
- **`modules/reminders`, `modules/backup`, `modules/export` y `modules/shell`**:
  - `reminders`: incluir recordatorios activos de post-its en el flujo de notificaciones/pendientes.
  - `backup` / `export`: incluir tablas `sticky_*` en respaldo/restauración y exportación a Markdown.
  - `shell`: sección **«Post-its»** en la barra lateral, vista activa en `App.tsx`, atajo global `Ctrl+Shift+N`, comando en paleta (`Ctrl+K`) y resultados de post-its en la búsqueda global.
- **Riesgos y mitigaciones**:
  1. *Fronteras de arquitectura (`architecture.test.ts`):* `stickies/domain` y `stickies/application` nunca importan React, DOM ni `platform-*`; la conversión a página y la navegación se inyectan mediante puertos/callbacks.
  2. *Coherencia UI (`coherence.test.ts`, `looseValues.test.ts`):* prohibido usar `<button>`, `<input>`, `<textarea>`, `fixed inset-0` o valores CSS literales; toda la UI se apoya en `Button`, `IconButton`, `TextField`, `AreaInput`, `Dialog`, `ConfirmDialog`, `Menu`, `Chip`, `Segmented` e `Icon`.
