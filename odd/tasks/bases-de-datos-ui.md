---
feature: bases-de-datos-ui
status: done
created: 2026-12-10
updated: 2026-12-10
authorized-by: usuario / 2026-12-10 / «me parece bien, ve por todas»
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
- S1: «si yo quiero agregar un campo de seleccion, seleccion multiplo relacionados, no se de donde toma los valores»
- S2: «en la bienbenida quiero que especifiques en una seccion como es que funcionan las bases de datos a detalle»

## Tareas
- [x] T-1 (S1) Editor de opciones (crear, renombrar, color, borrar) y selección múltiple con chips. Risk: borrar una opción limpia valores (confirmación en dos pasos)
- [x] T-2 (S1) Crear relaciones y rollups; elegir filas vinculadas. Risk: none
- [x] T-3 (S1) Editar fórmulas, adjuntar archivos, mover columnas, confirmar al borrar. Risk: none
- [x] T-4 (S2) Actualizar la guía. Risk: none

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-1..T-3 | `databaseEditing.test.tsx` (7 pruebas) | opciones, relación, rollup, fórmula, mover, borrar y archivos pasan | 2026-12-10 |
| T-1..T-4 | `bun run typecheck && bun run test` | typecheck ok; 422 archivos, 4177 pruebas pasan | 2026-12-10 |

## Log
- L1: no verificado a mano en la app (navegador ni escritorio). Los adjuntos no se pueden abrir desde la tabla.
