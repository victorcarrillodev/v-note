# Especificación 017 — Sistema unificado de diagramas, estética y UX

> **Estado:** en progreso (`T-001..T-030` en ejecución por ciclos de 5 tareas). · Amplía las specs 003 y 004.
> **Alcance:** requisitos EARS (QUÉ y POR QUÉ) derivados de las decisiones `D1–D33`. El diseño está en `plan.md` y el seguimiento en `tasks.md`.

## Contexto
Los diagramas de v-note vivían en tres estilos visuales inconexos: `DiagramEditor`/`MindMapEditor` (sobre `CanvasFrame`), `MermaidBlock` (tema genérico `default`/`dark` sin zoom ni pantalla completa) y `Organizers` (`OrgChart`, `Timeline`, `Matrix` con interfaz antigua). Además, el flujo de creación carecía de galería visual y edición inline directa. Esta spec unifica arquitectura, estética (incluyendo las 3 paletas de 66 colores), catálogo de Estudio General y Sistemas Computacionales, y UX de edición ágil — 100 % offline y sin dependencias externas nuevas.

## Requisitos funcionales (EARS)

- **RF-1 (Marco único):** El sistema deberá presentar todos los tipos de diagrama dentro de un marco unificado `DiagramShell` que aloje internamente editores especializados manteniendo compatibilidad con los 6 tipos de bloque persistidos (`diagram`, `mermaid`, `mindmap`, `orgchart`, `timeline`, `matrix`).
- **RF-2 (Módulo vertical):** La lógica y componentes de diagramas deberán organizarse en `packages/modules/src/diagrams/` (`domain/`, `application/`, `ports/`, `ui/`, `i18n/`) sin ciclos respecto a `content` ni `editor`.
- **RF-3 (Estrategia híbrida):** El sistema deberá ofrecer editores visuales interactivos para diagramas espaciales/estructurales y Mermaid 12.3 tematizado con snippets para diagramas declarativos complejos.
- **RF-4 (Conversión bajo demanda):** Cuando un diagrama Mermaid sea de un tipo compatible (`flowchart`, `stateDiagram`, `classDiagram`, `erDiagram`), el sistema deberá permitir convertirlo a lienzo visual editable (con confirmación); en el lienzo visual deberá permitir copiar el diagrama como código Mermaid.
- **RF-5 (Modo solo lectura):** Cuando la página esté bloqueada (`editable === false`), el sistema deberá ocultar barras de edición y bloquear arrastre/mutaciones manteniendo zoom/pan, enlaces a páginas, exportación y pantalla completa.
- **RF-6 (Tema dinámico de Mermaid):** El sistema deberá inicializar Mermaid con `theme: "base"` usando `themeVariables` leídas en vivo de los tokens CSS activos de v-note en tema claro y oscuro.
- **RF-7 (Normalización SVG de Mermaid):** El sistema deberá normalizar el SVG generado por Mermaid (radios de esquina, grosor de trazo uniforme, puntas de flecha limpias, pastillas legibles y tipografía consistente con `ShapeNode`).
- **RF-8 (Presets de aspecto global):** Todos los diagramas (visuales y Mermaid) deberán permitir elegir entre 3 presets de aspecto: `clean` (Técnico/Limpio), `sketch` (Boceto/Pizarra con trazo SVG propio e `Indie Flower`) y `mono` (Monoespaciado/Sistemas).
- **RF-9 (Esquemas de color y 3×66 paletas):** Cada diagrama deberá permitir elegir su esquema de color (`semantic`, `monochrome`, `pastel`, `page-accent`) o cualquiera de las 3 paletas de 66 colores existentes (`VIVID_ACCENTS`, `PASTEL_ACCENTS`, `GRADIENT_ACCENTS`), conservando la posibilidad de sobreescribir el color de cualquier nodo individual.
- **RF-10 (Tipografía en nodos):** Los nodos del lienzo deberán soportar tamaño (`sm`, `md`, `lg`), alineación (`left`, `center`) y formato inline ligero (`**negrita**`, `*cursiva*`, `` `código` ``).
- **RF-11 (Organizadores modernizados):** Organigrama, Línea de tiempo y Matriz deberán migrar a `DiagramShell` con zoom, encuadre, pantalla completa, deshacer/rehacer, menú flotante y paleta unificada.
- **RF-12 (Catálogo Mermaid ampliado):** El sistema deberá soportar oficialmente 12 familias Mermaid (`flowchart`, `sequence`, `er`, `gitGraph`, `packet`, `architecture`, `gantt`, `state`, `class`, `block`, `sankey`, `ishikawa`) con plantillas bilingües y snippets contextuales.
- **RF-13 (Plantillas de Sistemas y Estudio General):** El catálogo visual deberá incluir plantillas para Sistemas (`automataDfa`, `memoryStackHeap`, `clientServer`, `binaryTree`) y para Estudio General (`conceptMap`, `venn2`, `venn3`, `cycle`, `pyramid`, `causeEffect`).
- **RF-14 (ER y UML visual):** El lienzo deberá incorporar la figura dedicada Tabla/Entidad ER (`entity` con `PK`/`FK`/`UK` y tipos), puntas Crow's Foot (`crowOne`, `crowMany`, `crowZeroOne`, `crowZeroMany`) y estereotipos UML (`<<interface>>`, `<<abstract>>`, `<<enum>>`).
- **RF-15 (Figuras nuevas y Contenedores):** El lienzo deberá incorporar `cylinder`, `cloud`, `document`, `hexagon`, `queue`, `doubleCircle`, `memoryCell`, `freeText`, `circle`, `pyramidLevel`, `brace` y marcos agrupadores `container` que muevan juntos a sus nodos internos.
- **RF-16 (Árboles unificados):** Mapa mental, Cuadro sinóptico y Organigrama deberán compartir un motor jerárquico único con cambio de disposición (`mindmap`, `synoptic`, `orgchart`) en 1 clic sin perder datos.
- **RF-17 (Línea de tiempo dual):** La línea de tiempo deberá soportar tanto etiquetas libres académicas/técnicas (`Siglo V a.C.`, `t = 0 ms`, `Fase 1`) como fechas calendario (`YYYY-MM-DD`), orientación horizontal/vertical, descripción breve y color por hito.
- **RF-18 (Matriz N×M y estudio):** La matriz deberá soportar plantillas rápidas (`2×2`, `FODA/SWOT`, `Eisenhower`, `Comparativa`) con color por cuadrante y edición moderna.
- **RF-19 (Galería de creación):** Al insertar `/diagrama`, el sistema deberá mostrar una galería visual con miniaturas SVG, buscador y categorías (*Estudio general*, *Mapas y árboles*, *Flujo y procesos*, *Sistemas y BD*, *Código Mermaid*) más *«Lienzo en blanco»*, conservando atajos directos en `/`.
- **RF-20 (Título y pie de figura):** `DiagramShell` deberá soportar título opcional en cabecera y pie de figura opcional debajo, incluidos en la exportación e indexados en búsqueda global.
- **RF-21 (Lista a diagrama):** El sistema deberá permitir convertir una lista indentada o numerada seleccionada en un árbol (`mindmap`, `synoptic`, `orgchart`) o en un flujo lineal.
- **RF-22 (Split View en Mermaid):** El bloque Mermaid deberá mostrarse limpio por defecto (con zoom/pan) y abrir vista dividida código + vista previa al pulsar *«Editar código»*.
- **RF-23 (Ayudas de escritura Mermaid):** El editor Mermaid deberá incluir snippets contextuales, cambio de plantilla con confirmación, indentación con `Tab` y retención del último SVG válido con aviso de línea ante errores de sintaxis.
- **RF-24 (Edición inline en nodos):** Doble clic, `Enter` o teclear sobre una forma seleccionada deberá editar el texto directamente dentro de la forma en el lienzo.
- **RF-25 (Quick-connect):** Con una forma seleccionada, 4 botones `+` (N/S/E/O) y `Tab`/`Ctrl+Flecha` deberán crear y conectar el siguiente nodo alineado listo para escribir.
- **RF-26 (Smart Guides y alineación):** Al arrastrar nodos deberán mostrarse líneas guía magnéticas dinámicas; con 2+ nodos seleccionados deberán ofrecerse acciones de Alinear y Distribuir.
- **RF-27 (Auto-ordenar):** El lienzo deberá ofrecer auto-layout jerárquico (`TB` y `LR`) en TypeScript puro deshacible en un paso de `Ctrl+Z`.
- **RF-28 (Barra limpia y atajos):** La barra del lienzo deberá agrupar herramientas esenciales (`V`, `H`, `R`, `D`, `O`, `T`, `C`, `G`) y un popover categorizado *«Más figuras ▾»* con buscador y memoria de última figura.
- **RF-29 (Conectores inline y mutación):** Doble clic en un conector deberá editar su etiqueta inline con pastilla legible; el menú del nodo deberá permitir *«Cambiar figura»* conservando texto, estilo y conexiones.
- **RF-30 (Enlaces y búsqueda):** Deberá extenderse *«Vincular a página»* (con retroenlaces) y *«Crear subpágina»* a árboles y líneas de tiempo, e indexarse títulos, pies y textos Mermaid en `Ctrl+K`.
- **RF-31 (Modo Repaso):** `DiagramShell` deberá ofrecer oclusión interactiva de etiquetas (revelables una a una al clic sin mutar el documento) y acción para crear una Flashcard.
- **RF-32 (Exportación individual):** Todos los diagramas deberán permitir exportar/copiar PNG 2× y guardar SVG eligiendo fondo (tema actual, claro para impresión o transparente).
- **RF-33 (Rendimiento y dependencias):** Toda la funcionalidad deberá operar 100 % offline, con carga diferida (*lazy-load*), fluidez con 150+ nodos y cero dependencias externas nuevas.

## Requisitos no funcionales
- **RNF-1 (Compatibilidad):** Migración transparente `v1 → v2 → v3` sin pérdida de datos en diagramas existentes.
- **RNF-2 (Arquitectura):** Cumplimiento estricto de `tests/architecture.test.ts` y `tests/architecture.modules.test.ts`.
- **RNF-3 (Coherencia visual):** Uso exclusivo de `@vnote/shared/design`, cero archivos `.css` nuevos y cero crecimiento de líneas base.
- **RNF-4 (i18n):** Paridad total `es-MX` / `en` bajo `diagrams`.
- **RNF-5 (Pruebas):** Pruebas unitarias en todo el dominio puro y `bun run typecheck` + `bun run test` en verde por ciclo.
