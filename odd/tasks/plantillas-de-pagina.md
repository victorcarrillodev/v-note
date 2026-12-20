# Tarea ODD: Plantillas de página y «Nueva página desde plantilla»

- **Clasificación:** Seguimiento
- **Fecha:** 2026-12-20
- **Objetivo:** Spec 015, RF-19 (T-061…T-065): plantillas «Apuntes de clase», «Método Cornell», «Resumen de paper» y «Ejercicio de algoritmos» como bloques puros, y crear una página desde la paleta de comandos.

## Plan
1. Mover `editor/editing/ui/study/templates.ts` (ya era TS puro) a `content/pages/domain/templates.ts`; añadir `cornell` y `paper`, y `templatePage()` que da bloques canónicos con ids nuevos. Se exporta desde `@vnote/modules/content`; el menú «/» lo sigue usando.
2. `PageService.createWithBlocks` y `WorkspaceController.createPage(…, blocks)` guardan el contenido inicial en el documento.
3. `palette/ui/templateActions.ts`: una acción por plantilla; `App.tsx` la añade a la paleta.
4. Textos en `editor/editing/i18n` (`study.templates.*`) y `palette.fromTemplate`, en es-MX y en.

## Criterio de cierre
- `content/pages/domain/templates.test.ts` (bloques válidos, no vacíos, ida y vuelta por Yjs) y la prueba «nueva página desde plantilla» de `shell/ui/palette/CommandPalette.test.tsx` en verde.
- `bun run typecheck` y `bun run test` en verde.
