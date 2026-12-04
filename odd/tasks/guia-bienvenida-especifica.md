---
feature: guia-bienvenida-especifica
status: done
created: 2026-12-04
updated: 2026-12-04
authorized-by: usuario / 2026-12-04 / guía de bienvenida más específica (componentes, uso, modificaciones, dónde configurar, respaldos), siempre presente al instalar
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
- S1: "quiero que siempre este un nuevo espacio de trabajo de bienvenida, donde la pagina sea un resumen de la app con enlaces a subpaginas. Cada subpagina debe tratar un tema diferente y ser muy especifica, como componentes, uso, modificaciones, como usarlo, donde configurar ciertas cosas, respaldos, como se usa la app... debe de ser demasiado especifica y siempre aparecer cuando se instala la app"

## Hallazgos (exploración)
- Ya existe: guía con portada-resumen, 19 temas y 6 subpáginas de componentes; se siembra en el primer arranque (`App.tsx` + `seedGuideWorkspace`, con prueba en `App.test.tsx`).
- Falta: respaldo sin subpáginas por destino (el flujo cambió a «un clic»), un mapa de «dónde se configura cada cosa», recetas de uso, un tema de personalización, y las instalaciones que ya tenían espacios nunca reciben la guía.

## Tareas
- [x] T-1 (S1) route=inline commit=- «Respaldo y restauración» con subpáginas específicas: carpeta local, Google Drive, Dropbox, GitHub, restaurar paso a paso y problemas frecuentes (es y en). Prueba primero. Risk: none
- [x] T-2 (S1) route=inline commit=- Páginas nuevas: «Dónde configurar cada cosa», «Cómo se usa: recetas» y «Personalizar la app»; `GUIDE_PAGE_KEYS` al día. Prueba primero. Risk: none
- [x] T-3 (S1) route=inline commit=- Quien ya tiene espacios puede crear la guía cuando quiera (acción en la paleta y en «Gestionar espacios»), sin duplicarla. Risk: none

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-1, T-2 | RED→GREEN `guidePlan.test.ts` (respaldo ≥6 subpáginas ≥150 palabras con enlace desde el índice; mapa, recetas y personalización ≥260 palabras y ≥4 secciones; es y en) | RED 8 fallos → GREEN 21/21 | 2026-12-04 |
| T-3 | RED→GREEN `App.test.tsx` (acción «Abrir la guía de bienvenida»: se crea una vez, la segunda solo se abre) | RED «Unable to find option» → GREEN 12/12 | 2026-12-04 |

## Log
- L1: petición del usuario (ver Specs).
