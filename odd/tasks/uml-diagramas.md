---
feature: uml-diagramas
status: done
created: 2026-12-08
updated: 2026-12-08
authorized-by: usuario / 2026-12-08 / mejorar diagramas UML
delivery: ask-on-risk
test-runner: bun run test
---
## Specs
- S1: quiero que mejores la implementacion de los diagramas UML
- S2: decisión del usuario: «Clases de verdad en lienzo» y «Más tipos en el lienzo» (casos de uso, estados y actividad).

## Tareas
- [x] T-1 (S1, S2) route=inline Dominio: formas UML, compartimentos de clase, puntas y relaciones UML. Risk: ítem 3 (formas y puntas nuevas en el diagrama guardado; los existentes no cambian, una versión anterior de la app no abre un diagrama que las use)
- [x] T-2 (S2) route=inline Lienzo, exportación SVG, plantillas y textos es/en. Risk: none

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-1 | `uml.test.ts` antes de implementar; después `bun run typecheck && bun run test` | RED: módulo ausente; GREEN: typecheck ok, 395 archivos y 4003 pruebas | 2026-12-08 |
| T-2 | capturas en Chrome de las 4 plantillas UML; `vitest -c vitest.e2e.config.ts diagram` | Plantillas correctas; e2e 24/25: T-337 (rendimiento) falló en la tanda y pasa 3/3 al ejecutarlo solo. Sin probar en escritorio (WebKitGTK) ni la exportación SVG a ojo | 2026-12-08 |

## Log
- L1: quiero que mejores la implementacion de los diagramas UML
