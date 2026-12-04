---
feature: drive-conexion-guiada
status: done
created: 2026-12-04
updated: 2026-12-04
authorized-by: usuario / 2026-12-04 / mejora de UX de conexión a Drive (pidió "SDD"; el proyecto usa ODD desde unified-backup S1, se sigue ODD)
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
- S1: "no es muy intuitivo, el sistema no te avisa que se abrió una pestaña" → al conectar, la pantalla debe explicar qué pasó y qué hacer (pasos), con opción de cancelar y de reabrir la página de autorización; al terminar, la app vuelve al frente y confirma.
- S2: "no tiene los logos a color de las aplicaciones" → logos de marca (Google Drive y Dropbox a color; GitHub con el color del tema) en el selector de destino, el encabezado y el botón de conectar.

## Tareas
- [x] T-1 (S2) route=inline commit=- Componente `BrandLogo` en `packages/ui/src/design` (el sistema de diseño es la única excepción a «sin valores sueltos») (SVG en línea, sin dependencias nuevas) + prueba.
- [x] T-2 (S1) route=inline commit=- Panel: tarjeta de conexión con encabezado de marca, pasos y estado «esperando en el navegador» (aviso, cancelar, reabrir página); textos es/en. Prueba primero.
- [x] T-3 (S1) route=inline commit=- Escritorio: al recibir la redirección de OAuth, la ventana principal vuelve al frente; la pestaña de retorno muestra un mensaje claro. Risk: ítem 3 (comando Rust `oauth_wait`; verificado con `cargo check`).

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-1 | `BrandLogo.test.tsx` | 3 pruebas OK (colores de marca, currentColor, a11y) | 2026-12-04 |
| T-2 | RED→GREEN `UnifiedBackupPanel.test.tsx` (estado de espera, reabrir, cancelar, logos) | 3 fallos → 15/15 OK | 2026-12-04 |
| T-3 | `cargo check` | sin errores | 2026-12-04 |
| Todas | `bun run typecheck` y `bun run test` | ver cierre | 2026-12-04 |

## Log
- L1: "al parecer si funciona pero no me gusta como se hace el proceso ya que no es muy intuitivo, el sistema no te avisa que se abrio una pestaña, y ademas no tiene los logos a color de las aplicaciones"
