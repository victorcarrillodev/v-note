---
feature: guia-inicio-completa
status: in-progress
created: 2026-12-04
updated: 2026-12-04
authorized-by: usuario / 2026-12-04 / ampliar la guía de bienvenida ya sembrada en el primer arranque (índice con enlaces + todos los componentes por subpáginas)
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
- S1: quiero que al inicio que se instale la aplicacion agregues un espacio de trabajo que aparezca al inicio para que muestres TODOS los componentes de la app, mas aparte configuraciones, opciones, como utilizar la app y ademas que esten separados por subpaginas, y en la pagina principal un indice con enlaces

- S2: ahora quiero que al instalar el programa ya haya un espacio de trabajo de bienvenida donde la apgina principal tenga una descripcion y enlaces a subpaginas y en cada subpagina debe de ser un tema, quiero que la documentacion de bienvenida sea extensa y altamente descriptiva

## Tareas
- [x] T-1 (S1) route=inline commit=- Página principal «Guía» con índice: una mención (enlace) a cada subpágina; prueba RED→GREEN en `guidePlan.test.ts`. Risk: none.
- [x] T-2 (S1) route=inline commit=- Subpágina «Componentes» con una subpágina por componente del editor que falta (task, linkCard, gallery, diagram, orgchart, matrix, mention, math, databaseView/texto); `GUIDE_BLOCK_TYPES` ampliado y `GUIDE_PAGE_KEYS` al día. Risk: none.
- [x] T-3 (S1) route=inline commit=- Verificar que ajustes/opciones/cómo usar ya están en subpáginas; completar si falta. Risk: none.
- [x] T-4 (S2) route=inline commit=- Página principal con una descripción (varios párrafos: qué es la app, para quién, cómo está organizada la guía) y enlaces a todas las subpáginas; prueba RED→GREEN en `guidePlan.test.ts` (mínimo de palabras y enlaces). Risk: none.
- [x] T-5 (S2) route=inline commit=- Cada subpágina de tema es extensa y descriptiva (qué es, para qué sirve, paso a paso, consejos, errores comunes); prueba RED→GREEN de profundidad por página en es y en. Risk: none.
- [x] T-6 (S2) route=inline commit=- Verificar que el espacio de bienvenida se siembra en el primer arranque tras la ampliación (`seedGuide`/App) y cierre con `bun run typecheck` + `bun run test`. Risk: none.
<!-- route=inline|delegated(<motivo: exploración | escritores paralelos | respaldo de contexto | verificador independiente>); cada tarea de código cierra con "Risk: ítem N (motivo)" o "Risk: none" -->

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-1 | `bun x vitest run packages/ui/src/guide/guidePlan.test.ts` (prueba «la página principal es un índice: una mención a cada subpágina», es y en) | pasa: la portada enlaza a cada una de las subpáginas | 2026-12-04 |
| T-2 | RED→GREEN `guidePlan.test.ts`: cada subpágina de «Componentes» ≥90 palabras (es y en) | RED «Tareas»: 37 palabras → GREEN 17/17 | 2026-12-04 |
| T-4 | RED→GREEN `guidePlan.test.ts`: portada con ≥3 párrafos y ≥90 palabras antes del índice | RED «párrafos de descripción: expected 1 to be ≥ 3» → GREEN (es y en) | 2026-12-04 |
| T-5 | RED→GREEN: cada tema ≥220 palabras y ≥3 secciones (es y en) | RED con 12 páginas cortas → GREEN 17/17 | 2026-12-04 |
| T-3 | Lectura de `guidePlan.ts`: ajustes, atajos, respaldo, escritorio y FAQ ya son subpáginas, ahora ampliadas | cubierto por la prueba de profundidad y la de 19 secciones del manual | 2026-12-04 |
| T-6 | `App.test.tsx` (primer inicio siembra la guía; con espacio existente no); `bun run typecheck` + `bun run test` | typecheck limpio; 389 archivos / 3930 tests OK | 2026-12-04 |

## Log
- L1: quiero que al inicio que se instale la aplicacion agregues un espacio de trabajo que aparezca al inicio para que muestres TODOS los componentes de la app, mas aparte configuraciones, opciones, como utilizar la app y ademas que esten separados por subpaginas, y en la pagina principal un indice con enlaces
- L2: ahora quiero que al instalar el programa ya haya un espacio de trabajo de bienvenida donde la apgina principal tenga una descripcion y enlaces a subpaginas y en cada subpagina debe de ser un tema, quiero que la documentacion de bienvenida sea extensa y altamente descriptiva
