# Plan Técnico — Spec 017: Sistema Unificado de Diagramas

## Arquitectura sin Ciclos
```
apps/* → shell / editor / export / backup → content → diagrams → shared
```
1. **`packages/shared/src/design/accents.ts`:** Promueve las 3×66 paletas puras (`VIVID_ACCENTS`, `PASTEL_ACCENTS`, `GRADIENT_ACCENTS`) para compartirlas entre `content`, `tags`, `workspaces` y `diagrams`.
2. **`packages/shared/src/design/diagramPalette.ts`:** Añade `DiagramLook` (`clean | sketch | mono`), `DiagramColorScheme` (`semantic | monochrome | pastel | page-accent | accent:<CustomAccent>`), `DiagramSemanticRole` y `resolveSchemeNodeColors`.
3. **`packages/modules/src/diagrams/`:**
   - `domain/`: `meta.ts`, `inlineFormat.ts`, `sketchPath.ts`, `er.ts`, `containers.ts`, `smartGuides.ts`, `autoLayout.ts`, `mermaidCatalog.ts`, `mermaidTheme.ts`, `mermaidConvert.ts`, `listToDiagram.ts`, `renderSvg.ts`.
   - `ports/`: `diagramPorts.ts` (`DiagramLinkPort`, `DiagramFileSaver`, `DiagramFlashcardPort`, `DiagramDefaultsPort`).
   - `application/`: `exportDiagram.ts`.
   - `ui/`: `DiagramShell.tsx`, `DiagramStyleBar.tsx`, `StudyOcclusionOverlay.tsx`, `MermaidDiagramEditor.tsx`, `exportDiagramDom.ts`, más en Fase 5–6 `TreeDiagramEditor.tsx`, `TimelineDiagramEditor.tsx`, `MatrixDiagramEditor.tsx`, `DiagramGallery.tsx`.
   - `i18n/`: `es-MX.ts` y `en.ts`.
4. **Compatibilidad con `content/diagrams/`:** Se mantiene `content/diagrams/domain/*` como punto compatible (evolucionado a `DIAGRAM_VERSION = 3`) y se re-exporta desde `@vnote/modules/content` sin introducir ciclos.
5. **Compatibilidad con `editor/canvas/ui/CanvasFrame.tsx`:** `CanvasFrame` no se elimina para preservar la línea base de `coherence.baseline.json`. `DiagramShell` ofrece la superficie unificada sin usar `fixed inset-0`, `role="dialog"` ni `aria-modal`.

## Estrategia de Verificación
- Por cada tarea `T-0XX`: prueba unitaria/integración junto al archivo antes de avanzar.
- Por cada ciclo de 5 tareas (`T-005`, `T-010`, `T-015`, `T-020`, `T-025`, `T-030`): `bun run typecheck` + suites de arquitectura, coherencia, valores sueltos, i18n y módulos tocados; comparación de conteos registrada en `odd/tasks/diagramas-unificados-y-ux.md`.
- Cierre tras `T-030`: `bun run typecheck` y `bun run test` completos en verde.

## Cero Dependencias Externas Nuevas
- `mermaid` 12.3, `@xyflow/react`, `Indie Flower` y `@vnote/shared/design` ya están instalados en el monorepo.
- Auto-layout jerárquico, smart guides, modo boceto SVG, parser inline y conversión `Mermaid ↔ Diagram` se implementan en TypeScript puro.
