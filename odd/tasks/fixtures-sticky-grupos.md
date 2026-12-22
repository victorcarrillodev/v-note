# Tarea ODD: Fixtures de sticky notes (grupos y colores)

- **Clasificación:** Corrección
- **Estado:** Abierta (spec escrita, sin implementar)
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
