# Plan técnico 008 — Suite de gráficas

> Deriva de `spec.md`. Cubre RF-1 a RF-11 y RNF-1 a RNF-5. Las tareas están en `tasks.md`.
> Lee `docs/architecture.md` y `docs/constitution.md` antes de crear archivos: este plan los respeta (módulo vertical, dominio puro, puertos y adaptadores).

## Descripción del objetivo
Un módulo vertical nuevo `packages/modules/src/charts/` que contiene el modelo de datos, las agregaciones, el muestreo, el motor de dibujo SVG y el panel de edición. El editor lo usa solo por `@vnote/modules/charts/ui` registrando un bloque `chart`. Las bases de datos entran por un **puerto** (`ChartDataSource`) cuyo adaptador vive en el ensamblado de la app.

## Decisiones de diseño
| # | Decisión | Motivo |
|---|----------|--------|
| D-1 | Módulo `packages/modules/src/charts/` con `domain/`, `application/`, `ports/`, `ui/`, `i18n/`, `index.ts`. | Scream architecture; el editor y el shell solo lo importan por su `index.ts`/`ui`. |
| D-2 | Bloque `chart` (BlockNote, `content: "none"`) con un solo prop `data` (JSON versionado, como `diagram`). | Viaja con la página, el respaldo y Yjs sin cambiar el formato de respaldo (RF-10.1/10.2). |
| D-3 | Modelo `ChartSpec` v1: `{ v, type, table, mapping, style, source?, alt? }`. `table` = columnas + filas; `mapping` = columna→canal; `source` = enlace a BD (`databaseId`, ejes, función, agrupación, filtro). Un `v` desconocido se conserva intacto como bloque no editable (RF-10.4). | Un formato estable, validable y con salida de emergencia. |
| D-4 | Límites: 30 series, 5 000 filas en datos propios, 20 000 celdas en el JSON del bloque. CSV mayor se rechaza (RF-3.5). Datos ligados a BD no se guardan en el bloque (solo el enlace + la última instantánea compacta para RF-4.6). | Evita documentos enormes; resuelve la duda de tamaño. |
| D-5 | Dibujo en SVG con `d3-scale`, `d3-shape`, `d3-array`; `d3-hierarchy` (ya instalada) para treemap/sunburst. La geometría vive en `domain/` como funciones puras `layout(spec, size) → shapes[]`; React solo pinta las formas. | Pruebas de geometría sin DOM; 30+ tipos con un renderizador común. |
| D-6 | Un registro de tipos (`chartTypes.ts`): por tipo, canales requeridos, validación y función `layout`. Añadir un tipo = una entrada + su prueba. | Facilita ir por familias. |
| D-7 | Agregaciones y muestreo en `domain/` (TS puro). Con más de 1 000 filas se ejecutan en un Web Worker con el mismo patrón que `spellcheck` (`serve…`/`createRemote…`). | RF-9.4; reutiliza lo ya probado. |
| D-8 | Muestreo para más de 5 000 puntos: LTTB en series ordenadas y rejilla de agregación (promedio por celda) en dispersión; aviso visible (RF-9.2). | Conserva la forma de la serie. |
| D-9 | Base de datos por puerto `ChartDataSource` (`listDatabases`, `columns`, `rows(query)`), con adaptador en `shell` usando `DatabaseService` y `applyQuery`. El módulo `charts` **no** importa `content` salvo tipos por su `index.ts`. | RNF-3; no se duplica el motor de filtros (RF-4.4). |
| D-10 | Contexto `ChartsProvider` (como `SpellcheckProvider`): sin él, el bloque funciona con datos propios y el enlace a BD no aparece. | Web y tests sin BD. |
| D-11 | Exportación: SVG autónomo = serialización del `<svg>` resolviendo variables CSS a valores y con fuentes del sistema; PNG = SVG → `Image` → `canvas` → `Blob`; CSV = `table`. El guardado usa el puerto de descarga que ya usa `ExportDialog`. | RF-7; sin nuevas plataformas. |
| D-12 | Exportación de página: `export/domain/markdown.ts` ya recorre bloques; un bloque `chart` sale como tabla Markdown (+ imagen donde el formato admita imágenes, p. ej. HTML). | RF-7.4. |
| D-13 | Accesibilidad: `role="img"` + `aria-label` (descripción generada en `domain/describe.ts`), tabla de datos oculta pero disponible y un botón «Ver tabla»; navegación con flechas (roving tabindex) sobre los elementos con tooltip. | RF-8. |
| D-14 | Paletas: 3 paletas categóricas aptas para daltonismo derivadas de tokens del tema; secuenciales/divergentes para mapa de calor. La comprobación de contraste AA reutiliza `diagramContrast`. | RF-6.5/6.6, RF-8.4. |
| D-15 | Carga perezosa: `React.lazy` del módulo de gráficas al insertar/ver el primer bloque; render diferido con `IntersectionObserver`. | RNF-4, RF-9.3. |
| D-16 | i18n en `charts/i18n/{es-MX,en}.ts`, registrado en `shell/i18n`. Formato de números y fechas con `Intl` según idioma (RF-11.2). | RF-11. |
| D-17 | Dependencias nuevas: `d3-scale`, `d3-shape`, `d3-array` (+ `@types/*`), todas ISC, ~30 KB juntas; sin ellas habría que reimplementar escalas y curvas. | RNF-2. |

## Arquitectura

```
charts/
  domain/          spec.ts (tipos + validación + migración) · table.ts (paste/CSV/celdas) · numeric.ts
                   aggregate.ts · sample.ts · describe.ts · palette.ts · chartTypes.ts (registro)
                   layout/{bar,line,area,pie,radar,scatter,bubble,heat,treemap,sunburst,funnel,waterfall,gauge,
                           histogram,boxplot,candlestick,pareto,combo}.ts · axes.ts · legend.ts
  application/     buildChart.ts (spec + fuente → modelo listo para pintar) · importCsv.ts · exportChart.ts
                   chartWorker.ts (serve/remote) · updateSpec.ts (cambiar tipo conservando datos)
  ports/           chartDataSource.ts (+ contrato) · fileSaver.ts
  ui/              ChartBlock.tsx · ChartCanvas.tsx (SVG) · Tooltip.tsx · Legend.tsx · ChartPanel.tsx
                   DataSheet.tsx · TypeGallery.tsx · StylePanel.tsx · DataSourcePanel.tsx · ChartsContext.tsx · index.ts
  i18n/            es-MX.ts · en.ts
  index.ts
```
- **Editor:** `editor/editing/ui/schema.tsx` registra `chartBlock`; `slashItems.tsx` añade «Gráfica» y los atajos por tipo; `export/domain/markdown.ts` serializa el bloque.
- **Shell:** `ChartsProvider` en `App.tsx` con el adaptador `ChartDataSource` sobre `DatabaseService`.
- **Plataformas:** nada específico; el guardado de archivos usa el puerto existente.

## Fases de ejecución
1. **Fase 0** — documentación y línea base.
2. **Fase 1** — dominio: modelo, datos, agregación, muestreo, descripción y paletas.
3. **Fase 2** — marco de dibujo común (ejes, leyenda, tooltip, animación) y registro de tipos.
4. **Fase 3** — tipos por familias (cada familia deja la suite en verde): barras → líneas/áreas → circulares → radar → dispersión → matriz/jerarquía → flujo/medición → estadísticas/finanzas.
5. **Fase 4** — bloque, galería, panel lateral, hoja de datos, importar CSV.
6. **Fase 5** — enlace a bases de datos (puerto, adaptador, panel).
7. **Fase 6** — exportación (SVG, PNG, CSV, página).
8. **Fase 7** — accesibilidad, rendimiento (worker, perezoso, muestreo), versión desconocida y respaldo.
9. **Fase 8** — i18n, guía, arquitectura, cierre y verificación manual.

Cada fase cierra con `bun run typecheck`, `bun run test` y `tests/architecture.test.ts` en verde.

## Riesgos y mitigaciones
| Riesgo | Mitigación |
|--------|------------|
| Volumen (30+ tipos). | Registro de tipos + renderizador común; entregar por familias. |
| PNG con variables CSS y fuentes. | Resolver estilos computados al serializar; prueba en jsdom de la serialización y verificación manual en web y Tauri. |
| Bloque dentro de Yjs con hojas grandes. | Límites D-4; edición celda a celda con un solo `updateBlock` por confirmación (no por tecla). |
| Rendimiento en SVG con 5 000 puntos. | Muestreo D-8, agrupación de nodos y desactivar animaciones por encima de 1 000 puntos. |
| Duplicar el motor de consultas de BD. | Puerto D-9 con `applyQuery`; prueba de contrato. |
| Tooltips y foco dentro del editor. | Tooltip en portal; foco gestionado con roving tabindex y prueba con `userEvent`. |

## Plan de verificación
### Automatizada
- Dominio: pruebas por módulo (`spec`, `table`, `aggregate`, `sample`, `describe`, `palette`) y por tipo (geometría y datos extremos: vacío, un punto, negativos, ceros, `NaN`).
- UI: bloque (inserción, cambio de tipo, edición de celdas, leyenda, tooltip, teclado), panel, galería, CSV, enlace a BD con `ChartDataSource` falso, exportación con `FileSaver` falso, axe sin violaciones serias.
- Integración: respaldo/sincronización de una página con gráficas (bytes deterministas); página con versión desconocida se conserva.
- `tests/architecture.test.ts` y paridad de claves i18n.

### Manual
- Insertar cada familia en el navegador y en Tauri; cambiar tema claro/oscuro; exportar PNG/SVG/CSV; abrir la exportación de página; ligar a una base real y editar filas; probar con lector de pantalla y solo teclado.
