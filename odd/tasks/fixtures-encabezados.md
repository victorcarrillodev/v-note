# Tarea ODD: Fixtures de encabezados (desfases)

- **Clasificación:** Corrección
- **Estado:** Abierta (spec escrita, sin implementar)
- **Fecha:** 2026-12-22
- **Spec:** `docs/specs/018-v-note-fixtures/` (§3)
- **Objetivo:** Que los encabezados H1 a H6 (incluidos los desplegables) queden alineados con el asa de 6 puntos y el botón +, con espaciado coherente (más arriba que abajo) y con el selector de nivel y el menú «/» bien anclados, sin cambiar los tamaños actuales. Además, que al cambiar el tipo de un bloque de texto el cursor, el texto y el espacio cambien en el mismo fotograma, sin retraso.

## Arquitectura
`packages/modules/src/editor/editing/ui/` (`editor.css`, `BlockDragMenu.tsx`), `editor/page/ui/pageStyle.css` y tokens de `@vnote/shared/design`. Sin valores sueltos (coherencia de diseño).

## Fases
1. Medición y alineación (T-030..T-032).
2. Selectores y robustez (T-033..T-035).
3. Cambio de tipo instantáneo (T-039..T-041).
4. Cierre (T-036..T-038).

**Criterio de cierre:** e2e de medidas en verde, verificación en Linux y Windows, revisión visual de la persona, `bun run typecheck` y `bun run test` en verde.
