# Tarea ODD: Sistema unificado de diagramas, estética y UX

- **Clasificación:** Seguimiento
- **Estado:** Cerrada (Ciclo 1–9: `T-001..T-045` (completo))
- **Fecha:** 2026-12-20
- **Spec:** `docs/specs/017-v-note-diagramas-unificados/`
- **Objetivo:** Unificar visual y arquitectónicamente todos los diagramas de la app (Lienzo libre, Árboles/Mapas/Sinópticos, Mermaid 12.3, Línea de tiempo y Matriz) bajo el módulo vertical `packages/modules/src/diagrams/` y el marco `DiagramShell`, integrando las 3 paletas de 66 colores, presets (`clean`/`sketch`/`mono`), catálogo de Estudio General y Sistemas Computacionales, UX de edición ágil, Modo Repaso y exportación individual — 100 % offline y sin dependencias externas nuevas.

## Resumen de decisiones (`D1–D33`)
- **Arquitectura (`D1–D5`):** `DiagramShell` único sobre `CanvasFrame` con editores especializados; módulo vertical `packages/modules/src/diagrams/`; estrategia híbrida (visual + Mermaid 12.3); conversión bajo demanda `Mermaid ↔ Lienzo` para tipos compatibles; visor limpio en modo solo lectura (`editable === false`).
- **Estética (`D6–D11`):** Mermaid `theme: "base"` alimentado con tokens CSS activos + normalización geométrica SVG; 3 presets (`clean`, `sketch` con trazo propio + `Indie Flower`, `mono`); esquemas semánticos + 3×66 paletas (`VIVID_ACCENTS`, `PASTEL_ACCENTS`, `GRADIENT_ACCENTS`); formato inline ligero en nodos (`**`, `*`, `` ` ``, `S/M/L`, alineación); migración de organizadores a `DiagramShell`.
- **Catálogo (`D12–D18`):** 12 familias Mermaid (Flujo, Secuencia, ER, GitGraph, Packet, Architecture, Gantt, Estados, Clases, Bloques, Sankey, Ishikawa); plantillas de Sistemas (Autómatas AFD, Memoria Stack/Heap, Cliente-Servidor, Árbol Binario) y Estudio General (Mapa conceptual, Venn 2/3, Ciclo, Pirámide, Causa-efecto); tabla ER `entity` + puntas Crow's Foot + estereotipos UML; figuras nuevas + Contenedores/Swimlanes; Árboles unificados (`mindmap`/`synoptic`/`orgchart`); Línea de tiempo dual (libre/académica + calendario); Matriz `N×M` (FODA, Eisenhower, Comparativa).
- **Creación y UX (`D19–D29`):** Galería visual integrada en `/diagrama`, título y pie de figura opcionales, conversión de listas a diagrama, Split View en Mermaid + snippets + retención del último SVG válido, edición inline en nodos y conectores, Quick-connect (`+` y `Tab`), Smart Guides + Alinear/Distribuir, Auto-ordenar jerárquico en TS puro, barra limpia con atajos de 1 tecla + `Popover` *Más figuras ▾* y *Cambiar figura* in-place.
- **Estudio y salida (`D30–D33`):** Enlaces a páginas/subpáginas/retroenlaces e indexación global; Modo Repaso (oclusión sin mutar el documento) + crear Flashcard; exportación individual (`SVG`, `PNG 2×`, copiar PNG) con selector de fondo; 100 % offline, lazy-load, 150+ nodos fluidos y cero dependencias nuevas.

## Evidencia por ciclos (regla cada 5 tareas)

| Ciclo | Tareas | Typecheck | Archivos / Tests | Comparación vs. anterior | Estado | Fecha |
|---|---|---|---|---|---|---|
| Base | Inicio | OK (`tsc -b`) | 547 / 4986 | Línea base antes de Spec 017 | OK | 2026-12-20 |
| 1 | `T-001..T-005` | OK (`tsc -b`) | 39 / 308 (suite Ciclo 1) | +5 archivos / +14 tests nuevos vs. base | OK | 2026-12-20 |
| 2 | `T-006..T-010` | OK (`tsc -b`) | suite completa en verde | modelo v3 (25 formas), `document`→`doc`, autoLayout limpia rutas | OK | 2026-12-20 |
| 3 | `T-011..T-015` | OK (`tsc -b`) | suite completa en verde | catálogo/tema/conversión Mermaid, listas→diagrama, 10 plantillas nuevas, SVG de formas v3 | OK | 2026-12-20 |
| 4 | `T-016..T-020` | OK (`tsc -b`) | suite completa en verde | exportación, estilo, repaso, `DiagramShell`, indexado de título/pie/Mermaid | OK | 2026-12-20 |
| 5 | `T-021..T-025` | OK (`tsc -b`) | suite completa en verde | `MermaidDiagramEditor` (split, plantillas, snippets, convertir) integrado en el bloque `mermaid` | OK | 2026-12-20 |
| 6 | `T-026..T-030` | OK (`tsc -b`) | 590 / 5210 | Barra, estilo y exportación del lienzo | OK | 2026-12-20 |
| 7 | `T-031..T-035` | OK (`tsc -b`) | 593 / 5222 | Árbol, línea de tiempo y matriz unificados sobre `DiagramShell` | OK | 2026-12-20 |
| 8 | `T-036..T-040` | OK (`tsc -b`) | 594 / 5228 | Galería, lista→diagrama, retroenlaces y subpágina desde nodo | OK | 2026-12-20 |
| 9 | `T-041..T-045` | OK (`tsc -b`) | 594 / 5228 + E2E `diagrams.e2e` | Tarjetas, figcaption, migración v3 y E2E | OK | 2026-12-20 |

## Criterio de cierre (primeras 30 tareas)
- `T-001..T-030` marcadas `[x]` en `docs/specs/017-v-note-diagramas-unificados/tasks.md`.
- Cada ciclo de 5 tareas verificado con `bun run typecheck` y suites acumuladas sin regresiones.
- `bun run typecheck` y `bun run test` completos en verde al cierre del Ciclo 6.

## Ciclo 10 — mejoras de UX tras la revisión (galería, pantalla grande)
- [x] Galería: miniatura sobre el título; categorías «Mapas y árboles» y «Código Mermaid» (elegir convierte el bloque vacío vía `onConvert`).
- [x] Título y pie del lienzo libre con `DiagramMetaField` (el mismo de `DiagramShell`); línea de tiempo vacía de 200 px.
- [x] Vista ampliada del lienzo estilo diagrams.net: panel «Figuras» (izq.), panel «Formato» de la selección (der.) y minimapa; sin menú flotante en ese modo.
- [ ] Pendiente: mover el lienzo libre a `DiagramShell` por completo; paneles equivalentes en árbol, línea de tiempo y matriz.
