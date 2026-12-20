# Tareas — Spec 017: Sistema Unificado de Diagramas

## Ciclo 1 (`T-001`..`T-005`) — Spec, paletas 3×66 y base de `diagrams`
- [x] T-001: Crear ficha ODD (`odd/tasks/diagramas-unificados-y-ux.md`) y Spec 017 (`spec.md`, `plan.md`, `tasks.md` con `T-001..T-045`).
- [x] T-002: Promover catálogo de 3×66 colores a `packages/shared/src/design/accents.ts` (+ `accents.test.ts`), exportar en `shared/design/index.ts` y re-exportar desde `content/pages/domain/accent.ts`.
- [x] T-003: Ampliar `packages/shared/src/design/diagramPalette.ts` con `DiagramLook`, `DiagramColorScheme` (incluyendo `accent:<CustomAccent>`), `DiagramSemanticRole` y `resolveSchemeNodeColors` (+ `diagramPalette.schemes.test.ts`).
- [x] T-004: Crear módulo vertical `packages/modules/src/diagrams/` (`domain/meta.ts`, `ports/diagramPorts.ts`, `i18n/{es-MX,en}.ts`, `index.ts`, `ui/index.ts`) y registrar `diagramsEsMX`/`diagramsEn` en `shell/i18n/`.
- [x] T-005: Crear `diagrams/domain/inlineFormat.ts` (`**negrita**`, `*cursiva*`, `` `código` ``) y `diagrams/domain/sketchPath.ts` (PRNG determinista y trazos boceto SVG) con pruebas.

## Ciclo 2 (`T-006`..`T-010`) — Modelo v3, ER/Crow's Foot, contenedores, smart guides y auto-layout
- [x] T-006: Evolucionar `content/diagrams/domain/` a `DIAGRAM_VERSION = 3` (`meta`, `fontSize`, `textAlign`, `parentId`, 13 figuras nuevas, `morphNodeShape`, `semanticRoleOfShape`, migración `v1/v2 → v3`) + pruebas.
- [x] T-007: Crear `diagrams/domain/er.ts` (`parseEntity`, `entityHeight`), ampliar `caps.ts` con puntas Crow's Foot y estereotipos UML en `uml.ts` + pruebas.
- [x] T-008: Crear `diagrams/domain/containers.ts` (`nodesInsideContainer`, `bindNodeToContainingGroup`, `moveNodeWithChildren`) + pruebas.
- [x] T-009: Crear `diagrams/domain/smartGuides.ts` (`computeSmartGuides`, `alignNodes`, `distributeNodes`) + pruebas.
- [x] T-010: Crear `diagrams/domain/autoLayout.ts` (auto-layout jerárquico `TB`/`LR` en TS puro con manejo de ciclos y ajuste de contenedores) + pruebas.

## Ciclo 3 (`T-011`..`T-015`) — Dominio Mermaid 12.3, conversión, listas, plantillas y SVG
- [x] T-011: Crear `diagrams/domain/mermaidCatalog.ts` (12 familias, detección por cabecera, plantillas `es-MX`/`en` y snippets contextuales) + pruebas.
- [x] T-012: Crear `diagrams/domain/mermaidTheme.ts` (`buildMermaidInitConfig` con `theme: "base"` y tokens + `normalizeMermaidSvg`) + pruebas.
- [x] T-013: Crear `diagrams/domain/mermaidConvert.ts` (`canConvertMermaidToCanvas`, `mermaidToDiagram`, `diagramToMermaid`) + pruebas.
- [x] T-014: Crear `diagrams/domain/listToDiagram.ts` (`outlineToTree`, `outlineToFlowDiagram`) + pruebas.
- [x] T-015: Ampliar `templates.ts` con plantillas de Estudio General y Sistemas, crear `diagrams/domain/renderSvg.ts` y actualizar `export/domain/svg.ts` + pruebas.

## Ciclo 4 (`T-016`..`T-020`) — Exportación, StyleBar, Modo Repaso, `DiagramShell` e indexación
- [x] T-016: Crear `diagrams/application/exportDiagram.ts` y `diagrams/ui/exportDiagramDom.ts` (`SVG`, `PNG 2×`, portapapeles y selector de fondo) + pruebas.
- [x] T-017: Crear `diagrams/ui/DiagramStyleBar.tsx` (presets `clean|sketch|mono` + esquemas + selector de las 3×66 paletas) + pruebas.
- [x] T-018: Crear `diagrams/ui/StudyOcclusionOverlay.tsx` (`useDiagramStudyMode`, oclusión interactiva y acción Crear Flashcard) + pruebas.
- [x] T-019: Crear `diagrams/ui/DiagramShell.tsx` (título, pie de figura, modo bloqueado, StyleBar, Modo Repaso, Exportar, Undo/Redo, zoom, cuadrícula, pantalla completa y altura) + pruebas.
- [x] T-020: Actualizar `blockText.ts` y `content/search/domain/plainText.ts` para indexar `meta.title`, `meta.caption` y bloques `mermaid` + pruebas.

## Ciclo 5 (`T-021`..`T-025`) — `MermaidDiagramEditor` unificado e integración BlockNote
- [x] T-021: Crear `diagrams/ui/MermaidDiagramEditor.tsx` sobre `DiagramShell` (zoom/pan, `theme: "base"` reactivo, `normalizeMermaidSvg`, directivas `%% vnote: {...}` y `drawMermaidForExport`) + pruebas.
- [x] T-022: Añadir Split View responsiva y retención del último SVG válido con aviso de línea de error en `MermaidDiagramEditor.tsx` + pruebas.
- [x] T-023: Añadir selector de 12 plantillas (con `ConfirmDialog`), barra de snippets contextuales y Modo Repaso en `MermaidDiagramEditor.tsx` + pruebas.
- [x] T-024: Añadir acción «Convertir en lienzo visual» (`onConvertToCanvas` + `ConfirmDialog`) en `MermaidDiagramEditor.tsx` + pruebas.
- [x] T-025: Integrar `MermaidDiagramEditor` en `MermaidBlock.tsx` y `schema.tsx` manteniendo retrocompatibilidad con `MermaidView` y `MERMAID_EXAMPLES` + pruebas.

## Ciclo 6 (`T-026`..`T-030`) — UX ágil y figuras nuevas en el lienzo libre
- [x] T-026: Actualizar `ShapeNode.tsx` y `ShapeGlyph.tsx` con nuevas figuras, presets `look`/`scheme`, formato inline, Modo Repaso y edición directa inline + pruebas.
- [x] T-027: Actualizar `ConnectorLayer.tsx`, `StylePanels.tsx` y `DiagramEditor.tsx` con puntas Crow's Foot, edición inline de etiqueta en conectores y «Cambiar figura» in-place + pruebas.
- [x] T-028: Crear `QuickConnectHandles.tsx` (4 botones `+` y `Tab`/`Ctrl+Flecha` + mini-selector al soltar en vacío) e integrar en `DiagramEditor.tsx` + pruebas.
- [x] T-029: Crear `SmartGuidesLayer.tsx`, integrar guías magnéticas, arrastre de contenedores, Alinear/Distribuir, botón «Auto-ordenar» (`TB`/`LR`) y «Copiar como Mermaid» en `DiagramEditor.tsx` + pruebas.
- [x] T-030: Integrar barra limpia con atajos de 1 tecla + Popover «Más figuras ▾», `DiagramStyleBar`, Modo Repaso, Exportar, título/pie y prop `editable` en `DiagramEditor.tsx` y `schema.tsx` + verificación completa.

## Ciclo 7 (`T-031`..`T-035`) — Árboles unificados y organizadores modernos (Fase 5)
- [x] T-031: Ampliar `tree.ts` con `layoutMode: "mindmap" | "synoptic" | "orgchart"`, `page?: string` por nodo y `meta?: DiagramMeta`.
- [x] T-032: Crear `diagrams/ui/TreeDiagramEditor.tsx` sobre `DiagramShell` con cambio de disposición en 1 clic y enlaces a páginas.
- [x] T-033: Ampliar `timeline.ts` con modo libre/académico (`when`), descripción, color por hito, orientación horizontal/vertical y `page?: string`.
- [x] T-034: Crear `diagrams/ui/TimelineDiagramEditor.tsx` sobre `DiagramShell` con historial `Snapshots` y enlaces a páginas.
- [x] T-035: Ampliar `matrix.ts` (plantillas FODA/Eisenhower/Comparativa, colores) y crear `diagrams/ui/MatrixDiagramEditor.tsx` sobre `DiagramShell`.

## Ciclo 8 (`T-036`..`T-040`) — Galería, Lista → Diagrama y enlaces (Fase 6)
- [x] T-036: Crear `diagrams/ui/DiagramGallery.tsx` con miniaturas SVG, buscador, categorías y «Lienzo en blanco».
- [x] T-037: Integrar `DiagramGallery` en bloques `diagram` vacíos y curar atajos en `slashItems.tsx`.
- [x] T-038: Añadir acción contextual «Convertir lista en diagrama» sobre listas seleccionadas en el editor.
- [x] T-039: Extender `linkIndex.ts` para indexar retroenlaces desde `mindmap`, `orgchart` y `timeline`.
- [ ] T-040: Añadir acción «Crear subpágina desde nodo» en árboles, lienzo libre y línea de tiempo.

## Ciclo 9 (`T-041`..`T-045`) — Integración final, Flashcard y E2E (Fase 6)
- [ ] T-041: Conectar `DiagramFlashcardPort` para crear tarjetas desde cualquier diagrama.
- [ ] T-042: Actualizar `export/domain/html.ts` para renderizar `<figcaption>` con `title`/`caption` y tema unificado en `drawMermaidForExport`.
- [ ] T-043: Actualizar pruebas de migración y respaldo de diagramas con `DIAGRAM_VERSION = 3`.
- [ ] T-044: Añadir suite Playwright E2E `tests-e2e/diagrams.e2e.test.ts`.
- [ ] T-045: Verificación final (`typecheck`, `test`, `test:e2e`, arquitectura, coherencia e i18n) y cierre de Spec 017.
