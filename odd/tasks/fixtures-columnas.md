# Tarea ODD: Fixtures de columnas (ancho)

- **Clasificación:** Corrección
- **Estado:** Cerrada (2026-12-28; binario Linux release y web e2e en verde, verificación manual en Windows omitida por decisión del usuario)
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

## Cierre (2026-12-27)
- **QA:** aprobado (RF-61 a RF-71 en web, dominio, respaldo/exportación HTML, portapapeles, teclado, i18n, diseño y arquitectura). Se corrigió el helper `caret()` en `tests-e2e/columns.e2e.test.ts:156` (`.editor.state.selection.$anchor`).
- **Pruebas:** `bun run typecheck` sin errores; `bun run test` 5961/5961 (623/623 archivos); e2e `tests-e2e/columns.e2e.test.ts` 90/90 en Chrome real; arquitectura, coherencia e i18n sin crecer líneas base.
- **Escritorio real (T-075):** no verificado desde este entorno (pendiente Linux WebKitGTK y Windows WebView2).
