# Tarea ODD: Fixtures de columnas (ancho)

- **Clasificación:** Corrección
- **Estado:** Abierta (spec escrita, sin implementar)
- **Fecha:** 2026-12-22
- **Spec:** `docs/specs/018-v-note-fixtures/` (§5)
- **Objetivo:** Poder cambiar el ancho entre columnas (tirador de arrastre, menú de proporciones y porcentaje), restablecer a partes iguales, agregar/quitar columnas e intercambiar su orden, con el ancho guardado en el bloque.

## Arquitectura
`packages/modules/src/editor/editing/ui/layoutBlocks.tsx`, `editor.css`, `BlockDragMenu.tsx` y lógica pura de reparto en `content/blocks/domain/`. Arrastre por punteros (no HTML5). Componentes de `@vnote/shared/design`.

## Fases
1. Modelo y arrastre (T-066..T-069).
2. Menú y persistencia (T-070..T-073).
3. Cierre (T-074..T-076).

**Criterio de cierre:** e2e de anchos medidos en verde, verificación en Linux y Windows, `bun run typecheck` y `bun run test` en verde.
