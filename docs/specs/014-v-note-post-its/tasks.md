# Tareas — Spec 014 Post-its

Cada tarea es atómica, corta y verificable con pruebas unitarias o de integración.

- [x] **T-001** Migración SQLite en `content/db/domain/migrations.ts` (`sticky_boards`, `sticky_groups`, `sticky_notes`) y prueba en `migrate.test.ts` (RF-14)
- [x] **T-002** Tipos y reglas puras de dominio en `stickies/domain/types.ts` (colores, modos de vista, defaults y validaciones) con pruebas unitarias (RF-1..RF-5)
- [x] **T-003** Parser de Markdown ligero y toggle de checklists en `stickies/domain/markdown.ts` (`toggleChecklistLine`, extracción de `#etiquetas` y `[[enlaces]]`) con pruebas unitarias (RF-3, RF-11)
- [x] **T-004** Lógica pura de layout 2D en `stickies/domain/layout.ts` (snap a rejilla, clamping de tamaño mínimo y reordenamiento de cuadrícula) con pruebas unitarias (RF-6, RF-7)
- [x] **T-005** Exportación pura a Markdown en `stickies/domain/exportMarkdown.ts` (nota individual y tablero completo) con pruebas unitarias (RF-14)
- [x] **T-006** Puerto `StickyRepo` y adaptador `SqliteStickyRepo` sobre `SqlStore` con pruebas de contrato CRUD, filtros, archivo y papelera (RF-2, RF-8, RF-14)
- [x] **T-007** Servicio `StickyService` (tablero por defecto, fijar, archivar, papelera/restaurar, duplicar, buscar y convertir en página) con pruebas unitarias (RF-1..RF-13)
- [x] **T-008** Textos i18n `stickies` en `stickies/i18n/es-MX.ts` y `stickies/i18n/en.ts` + registro en `@vnote/shared/i18n` y verificación de paridad de claves (RNF-4)
- [x] **T-009** Componente `StickyCard.tsx` (fondo con tokens `--block-*-bg`, edición inline de título/cuerpo, checklists clicables en 1 clic y `Menu` de acciones) con pruebas UI (RF-3, RF-4, RF-10, RF-11, RF-12)
- [x] **T-010** Vista `StickyGrid.tsx` (sección de fijados arriba, cuadrícula responsiva y reordenamiento por arrastre) con pruebas UI (RF-6)
- [x] **T-011** Vista `StickyCanvas.tsx` (lienzo 2D con zoom/pan, snap a rejilla, arrastre de notas, redimensión desde esquina y grupos visuales) con pruebas UI (RF-7)
- [x] **T-012** `StickiesView.tsx` y `StickyDetailDialog.tsx` (selector/gestión de tableros, alternancia Cuadrícula/Lienzo, filtros por texto/color/etiqueta, Archivo, Papelera con `ConfirmDialog` y edición ampliada con recordatorio) con pruebas UI (RF-5, RF-8, RF-10, RF-12)
- [x] **T-013** `QuickStickyDialog.tsx` para captura rápida global (`Ctrl+Shift+N`) con selector de tablero y color + pruebas UI (RF-9)
- [x] **T-014** Integración en `reminders`, `backup` y `export` (recordatorios de post-its, respaldo/restauración de `sticky_*` y exportación) con pruebas de integración (RF-13, RF-14)
- [x] **T-015** Integración en `shell` (sección «Post-its» en barra lateral, atajo `Ctrl+Shift+N`, comando en paleta y resultados de post-its en búsqueda global `Ctrl+K`) con pruebas en `shell` (RF-2, RF-9, RF-13)
- [x] **T-016** Verificación final: `tests/architecture.test.ts`, `coherence.test.ts`, `looseValues.test.ts`, `bun run typecheck` y `bun run test` en verde (RNF-1..RNF-4)
