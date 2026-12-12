---
feature: columnas-imagen-foco
status: done
created: 2026-12-10
updated: 2026-12-10
authorized-by: usuario / 2026-12-10 / petición directa
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
- S1: «quiero que agregues los componentes de columnas, deben ser 2 y 3 columnas»
- S2: «si la imagen se pone en una parte con texto, que el texto se ponga a los lados del contorno de la imagen»
- S3: «elimines de cada uno el resaltado azul del contorno»
- S4: «dejaste esta parte mal vista, no se ve el icono»

## Tareas
- [x] T-1 (S1) Bloques `columnList`/`column` (núcleo de BlockNote, sin dependencias nuevas). Risk: formato del documento (ida y vuelta con prueba)
- [x] T-2 (S2) Propiedad `wrap` de la imagen. Risk: ninguno (apagada de serie)
- [x] T-3 (S3) Sin contorno de foco. Risk: accesibilidad con teclado
- [x] T-4 (S4) Ícono del botón partido «Nueva fila»

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-1, T-2 | Chrome real sobre la web compilada | texto rodea la imagen; 3 columnas insertadas desde «/» | 2026-12-10 |
| T-1..T-4 | `bun run typecheck && bun run test` | ok | 2026-12-10 |

## Log
- L1: `build-css.ts` está desfasado respecto a `tokens.css` (controles base): regenerarlo borra estilos.
