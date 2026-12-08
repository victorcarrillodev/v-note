---
feature: codigo-saltos-de-linea
status: done
created: 2026-12-08
updated: 2026-12-08
authorized-by: usuario / 2026-12-08 / arreglar saltos de línea y commit/push
delivery: ask-on-risk
test-runner: bun run test
---
## Specs
- S1: arregles los bloques de codigo, cuando hago enter o crtl + enter no hace un salto de linea, esto solo me pasa en windows, despues haz commit y push

## Tareas
- [x] T-1 (S1) route=inline Enter y Ctrl+Enter saltan de línea; `meta` en la implementación (`code: true`); Shift+Enter sale. Risk: none

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-1 | RED: e2e `codeEnterWeb` en Chrome | Enter creaba un párrafo debajo; tras el primer arreglo los saltos se volvían espacios | 2026-12-08 |
| T-1 | `bun run typecheck && bun run test`; e2e `codeEnterWeb codeBlockWeb codeRunCsp` | typecheck ok; 396 archivos, 4004 pruebas; e2e 4/4. Sin probar en Windows | 2026-12-08 |

## Log
- L1: arreglar bloques de código en Windows, commit y push
