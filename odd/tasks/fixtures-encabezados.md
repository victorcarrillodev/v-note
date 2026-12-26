# Tarea ODD: Fixtures de encabezados (desfases)

- **Clasificación:** Corrección
- **Estado:** Cerrada (2026-12-26)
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

## Evidencia (2026-12-26)
Medido en Chrome con `tests-e2e/headings.e2e.test.ts`. La misma prueba, sin los cambios (HEAD), falla en 28 de 34 casos.

| Requisito | Antes | Después |
|---|---|---|
| RF-29: asa y + frente a la primera línea | +5,9 / +3,4 / +2,3 px (H1 a H3); −13,7 / −12,6 / −11,4 px (H4 a H6) | ≤ 1 px |
| RF-30: aire arriba / abajo | 21 / 6 px en todos los niveles | 32, 24, 20, 16, 12, 8 / 8, 8, 4, 4, 4, 4 px |
| RF-30: alto de un H1 vacío al escribir la primera letra | salta de 97,5 a 82,2 px | no cambia |
| RF-31: selector de nivel | 42 a 58 px a la izquierda | alineado con su botón |
| RF-31: submenú «Convertir en» | 75 a 146 px arriba | a la altura de su opción |
| RF-36: fotogramas intermedios al convertir | 12 a 14 | 0 |
| Aviso de párrafo vacío junto a una imagen con texto alrededor, dentro de un plegable H1 / H2 / H3 | 29 / 21 / 17 px bajo el cursor (regresión de esta sección) | ≤ 1 px |

- **Causas:** BlockNote coloca el asa con un valor fijo de H1 a H3 y ninguno de H4 a H6; el interlineado solo estaba en el texto y no en el bloque; el cambio de tipo animaba `font-size`.
- **Arreglo posterior a la primera revisión de QA:** un plegable como primer bloque dejaba la flecha 32 px por encima del texto; dos encabezados seguidos sumaban sus aires si uno era plegable; el aviso de encabezado vacío junto a una imagen con texto alrededor quedaba separado del cursor.
- **Arreglo posterior a la segunda revisión de QA:** el párrafo heredaba el aire del encabezado plegable que lo contiene y su aviso bajaba; ahora declara el suyo (`--vn-above`). También corrige los 3 px que el aviso quedaba por encima del cursor en un párrafo normal, anteriores a esta sección.
- **Límite conocido (sin medir):** si un plegable abierto termina en un encabezado y le sigue otro fuera, sus aires se suman (4 a 8 px).
- **Escritorio real (T-037, RF-35):** no se probó; omitida por decisión del usuario.
