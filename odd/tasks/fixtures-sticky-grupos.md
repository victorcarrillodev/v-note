# Tarea ODD: Fixtures de sticky notes (grupos y colores)

- **Clasificación:** Corrección
- **Estado:** Cerrada (2026-12-28; binario Linux release y web e2e en verde, verificación manual en Windows omitida por decisión del usuario)
- **Fecha:** 2026-12-22
- **Spec:** `docs/specs/018-v-note-fixtures/` (§6)
- **Objetivo:** Que los grupos del lienzo libre encapsulen las notas: pertenencia al soltar, movimiento conjunto, redimensionado, sacar notas, retroalimentación visual al arrastrar, colapsar, agrupar una selección y reflejo en la vista de cuadrícula. Además, colores más vivos para notas y grupos con las paletas del acento de página (Vivos, Pastel, Degradados y Míos), estilo «Lleno» o «Con panel» y lista de colores propios compartida con las páginas.

## Arquitectura
Todo en `packages/modules/src/stickies/` (dominio puro en `domain/layout.ts`, servicio, repositorio y `ui/StickyCanvas.tsx`, `StickyGrid.tsx`). Arrastre por punteros. Componentes de `@vnote/shared/design`.

## Fases
1. Dominio y servicio (T-077..T-079).
2. Lienzo y cuadrícula (T-080..T-085).
3. Colores de las notas (T-089..T-097).
4. Cierre (T-086..T-088).

**Criterio de cierre:** e2e de grupos en verde, verificación en Linux y Windows, `bun run typecheck` y `bun run test` en verde.

## Cierre (2026-12-27)
- **QA:** aprobado en segunda revisión (RF-72 a RF-93). La primera devolvió RF-87 por contraste insuficiente en botones/controles internos sobre notas coloreadas y panel claro en tema oscuro/claro; resuelto con `stickySurfaceVars` (`--c-text`, `--c-text-muted`, `--c-raised`, `--c-card`) y `mutedColor`/`raisedColor` adaptativos verificados AA ≥ 4.5:1 en `accents.ts` y `accents.test.ts`, más `data-canvas-stage` en `StickyCanvas.tsx` y `createGroup`/`expandGroupToFit` en `stickyService.ts`.
- **Pruebas:** `bun run typecheck` sin errores; `bun run test` 5961/5961 (623/623 archivos, corregidos los 4 fallos unitarios previos en `accents.test.ts`, `AccentPicker.test.tsx`, `themeNotInBackup.test.ts` y `migrate.test.ts`); e2e Chrome real `tests-e2e/stickies.e2e.test.ts` + `tests-e2e/stickyGroups.e2e.test.ts` (2/2, incluyendo contraste RF-87 en tema oscuro).
- **Escritorio real (T-087):** no verificado desde este entorno (pendiente Linux WebKitGTK y Windows WebView2).
