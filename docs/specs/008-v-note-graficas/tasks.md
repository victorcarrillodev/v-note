# Tareas 008 — Suite de gráficas

> Deriva de `spec.md` y `plan.md` de esta carpeta.
> **Granularidad:** cada tarea es pequeña y de un solo propósito (10–20 min), ordenada por dependencias y trazada a sus RF/RNF/CL/D.
> **TDD estricto:** toda tarea de código empieza por la prueba (en rojo); luego la implementación mínima; al final `bun run typecheck` y `bun run test`.
> **Fases cerradas en orden:** una fase se cierra con `bun run typecheck`, `bun run test` y `tests/architecture.test.ts` en verde, sin tocar `architecture.legacy.json`.
> **Total:** 78 tareas · Fase 0: 4 · Fase 1: 14 · Fase 2: 8 · Fase 3: 18 · Fase 4: 11 · Fase 5: 6 · Fase 6: 5 · Fase 7: 8 · Fase 8: 4
> **Estado:** implementada (77/78 tareas); falta solo la verificación manual T-078 (navegador y Tauri).

---

## FASE 0 — Documentación y línea base

- [x] **T-001** Auditar `schema.tsx`, `slashItems.tsx`, `export/domain/markdown.ts`, `DatabaseService`/`applyQuery` y el bloque `diagram` como modelo — *Cubre:* D-2, D-9. **Hecho cuando:** consumidores listados sin ciclos nuevos.
- [x] **T-002** Añadir `d3-scale`, `d3-shape`, `d3-array` y sus `@types/*`; verificar licencia ISC y peso — *Cubre:* RNF-2, D-17. **Hecho cuando:** instaladas, `THIRD_PARTY.md` actualizado y `typecheck` en verde.
- [x] **T-003** Crear el esqueleto `packages/modules/src/charts/{domain,application,ports,ui,i18n}` con `index.ts` vacío — *Cubre:* RNF-3, D-1. **Hecho cuando:** `tests/architecture.test.ts` en verde.
- [x] **T-004** Línea base `bun run typecheck` y `bun run test` — *Cubre:* RNF-1. **Hecho cuando:** ambos en verde antes de tocar código.

---

## FASE 1 — Dominio puro (`charts/domain/`)

*Requiere: Fase 0.*

- [x] **T-005** **Test primero:** `ChartSpec` v1 válido, con campos faltantes y con `v` desconocido → **Impl:** `spec.ts` (tipos, `parseSpec`, valores por defecto) — *Cubre:* D-3, RF-10.4.
- [x] **T-006** **Test primero:** los límites (30 series, 5 000 filas, 20 000 celdas) rechazan o recortan con motivo → **Impl:** `validateLimits` en `spec.ts` — *Cubre:* D-4, RF-3.5, CL-4.
- [x] **T-007** **Test primero:** parser de texto pegado (tabulaciones, comas, comillas, filas desiguales) → **Impl:** `table.ts` `parsePaste` — *Cubre:* RF-3.3.
- [x] **T-008** **Test primero:** edición de celdas, agregar/quitar fila y columna, encabezados duplicados desambiguados → **Impl:** `table.ts` — *Cubre:* RF-3.1, CL-3.
- [x] **T-009** **Test primero:** números válidos, vacíos y no numéricos se tratan como ausentes y se cuentan → **Impl:** `numeric.ts` `toSeries` — *Cubre:* RF-2.5, CL-2.
- [x] **T-010** **Test primero:** mapeo columna→canal se conserva al cambiar de tipo; canales sin destino se omiten sin borrar datos → **Impl:** `updateSpec.ts` `changeType` — *Cubre:* RF-2.2, RF-3.6.
- [x] **T-011** **Test primero:** agregaciones suma, promedio, conteo, mín y máx con agrupación y vacíos → **Impl:** `aggregate.ts` — *Cubre:* RF-4.2, RF-4.3.
- [x] **T-012** **Test primero:** muestreo LTTB conserva extremos y orden; rejilla en dispersión; devuelve bandera `sampled` → **Impl:** `sample.ts` — *Cubre:* D-8, RF-9.2.
- [x] **T-013** **Test primero:** descripción alternativa (tipo, título, series, rangos) en es y en → **Impl:** `describe.ts` — *Cubre:* RF-8.1, RF-8.5.
- [x] **T-014** **Test primero:** paletas categóricas aptas para daltonismo y secuenciales, repetición con variación pasada de 12 series → **Impl:** `palette.ts` — *Cubre:* D-14, RF-6.5, CL-4.
- [x] **T-015** **Test primero:** contraste AA de texto y elementos contra el fondo con `diagramContrast` → **Impl:** `palette.ts` `ensureContrast` — *Cubre:* RF-8.4.
- [x] **T-016** **Test primero:** detección de separador y encabezado de CSV, límite de filas, archivo ilegible sin tocar datos → **Impl:** `importCsv.ts` — *Cubre:* RF-3.4, RF-3.5.
- [x] **T-017** **Test primero:** formato de números y fechas por idioma con `Intl` → **Impl:** `format.ts` — *Cubre:* RF-11.2.
- [x] **T-018** **Test primero:** avisos de datos insuficientes por tipo (radar < 3 ejes, velas sin apertura/cierre) → **Impl:** `chartTypes.ts` registro con `requiredChannels` y `validate` — *Cubre:* D-6, RF-2.4.

---

## FASE 2 — Marco de dibujo común

*Requiere: Fase 1.*

- [x] **T-019** **Test primero:** escalas lineal, logarítmica, de banda y de tiempo con mín/máx → **Impl:** `axes.ts` — *Cubre:* RF-6.4.
- [x] **T-020** **Test primero:** leyenda (posición, ocultar serie recalcula escalas) → **Impl:** `legend.ts` — *Cubre:* RF-5.2, RF-6.2.
- [x] **T-021** **Test primero:** `ChartCanvas` pinta `<svg role="img">` con `aria-label`, ejes, cuadrícula y etiquetas opcionales → **Impl:** `ChartCanvas.tsx` — *Cubre:* RF-6.3, RF-8.1.
- [x] **T-022** **Test primero:** tooltip en portal con serie, categoría y valor al pasar el cursor y al enfocar → **Impl:** `Tooltip.tsx` — *Cubre:* RF-5.1.
- [x] **T-023** **Test primero:** animación de entrada que se omite con `prefers-reduced-motion` y con más de 1 000 puntos → **Impl:** hook `useChartMotion` — *Cubre:* RF-5.3, RF-5.4.
- [x] **T-024** **Test primero:** repintado al cambiar tema o idioma sin recargar, solo con tokens del tema → **Impl:** `ChartCanvas.tsx` — *Cubre:* RF-6.6, CL-6.
- [x] **T-025** **Test primero:** adaptación al ancho y leyenda abajo en pantalla estrecha → **Impl:** `useChartSize` — *Cubre:* RF-6.7, CL-9.
- [x] **T-026** **Test primero:** estado vacío y de una sola fila sin errores → **Impl:** estado vacío en `ChartCanvas` — *Cubre:* CL-1.

---

## FASE 3 — Tipos por familias

*Requiere: Fase 2. Cada tipo: prueba de geometría (estructura SVG) y de datos extremos (vacío, un punto, negativos, ceros, NaN) → `layout/<tipo>.ts` + entrada en el registro. Cubre RF-2.1, RNF-5.*

- [x] **T-027** Barras: columnas y barras horizontales.
- [x] **T-028** Barras: agrupadas, apiladas y apiladas al 100 %.
- [x] **T-029** Líneas: línea, curva suave y escalón.
- [x] **T-030** Áreas: área y área apilada.
- [x] **T-031** Circulares: pastel (omite negativos con aviso, CL-2).
- [x] **T-032** Circulares: anillo y semicírculo.
- [x] **T-033** Radar: polígono regular de 3 a 12 ejes, varias series, relleno opcional — *Cubre:* RF-2.3.
- [x] **T-034** Dispersión: puntos X/Y.
- [x] **T-035** Dispersión: burbujas (tamaño por tercer valor).
- [x] **T-036** Matriz: mapa de calor con paleta secuencial/divergente.
- [x] **T-037** Jerarquía: treemap con `d3-hierarchy`.
- [x] **T-038** Jerarquía: sunburst.
- [x] **T-039** Flujo: embudo.
- [x] **T-040** Flujo: cascada.
- [x] **T-041** Medición: medidor.
- [x] **T-042** Estadística: histograma (rangos automáticos).
- [x] **T-043** Estadística: caja y bigotes (cuartiles y atípicos) y Pareto.
- [x] **T-044** Finanzas: velas y combinada barras + línea.

---

## FASE 4 — Bloque, galería y panel

*Requiere: Fase 3.*

- [x] **T-045** **Test primero:** bloque `chart` con prop `data` (JSON versionado), inserción, movimiento, duplicado independiente y borrado → **Impl:** `ChartBlock.tsx` + `schema.tsx` — *Cubre:* RF-1.1, RF-1.4, RF-1.5, D-2.
- [x] **T-046** **Test primero:** galería con miniaturas de todos los tipos → **Impl:** `TypeGallery.tsx` — *Cubre:* RF-1.2.
- [x] **T-047** **Test primero:** «/» «Gráfica» y atajos por tipo (`/barras`, `/pastel`, `/radar`…) insertan con datos de ejemplo → **Impl:** `slashItems.tsx` — *Cubre:* RF-1.2.
- [x] **T-048** **Test primero:** al insertar se selecciona el bloque y se abre el panel lateral → **Impl:** `ChartPanel.tsx` — *Cubre:* RF-1.3.
- [x] **T-049** **Test primero:** hoja de datos editable con pegado, que actualiza la gráfica con un solo `updateBlock` por confirmación — *Impl:* `DataSheet.tsx` — *Cubre:* RF-3.1, RF-3.2, RF-3.3.
- [x] **T-050** **Test primero:** cambio de tipo desde el panel conserva datos y mapeo → **Impl:** selector en `ChartPanel` — *Cubre:* RF-2.2, HU-5.
- [x] **T-051** **Test primero:** asignación de columnas a canales (categoría, valores, tamaño, serie) → **Impl:** `ChannelMapper` — *Cubre:* RF-3.6.
- [x] **T-052** **Test primero:** importar CSV con vista previa y confirmación; error sin alterar datos → **Impl:** diálogo de importación — *Cubre:* RF-3.4, RF-3.5.
- [x] **T-053** **Test primero:** panel de estilo (título, subtítulo, leyenda, etiquetas, cuadrícula, ejes, colores por serie, altura) → **Impl:** `StylePanel.tsx` — *Cubre:* RF-6.1 a RF-6.7.
- [x] **T-054** **Test primero:** leyenda que oculta/muestra series y resaltado al pasar — *Impl:* integrar `Legend` — *Cubre:* RF-5.2.
- [x] **T-055** **Test primero:** página bloqueada o en papelera: tooltip y leyenda sí, edición no → **Impl:** modo solo lectura — *Cubre:* RF-5.5, CL-7.

---

## FASE 5 — Enlace a bases de datos

*Requiere: Fase 4.*

- [x] **T-056** **Test primero:** contrato del puerto `ChartDataSource` (`listDatabases`, `columns`, `rows`) con implementación falsa → **Impl:** `ports/chartDataSource.ts` — *Cubre:* D-9.
- [x] **T-057** **Test primero:** `ChartsProvider`; sin él se oculta el enlace y funcionan los datos propios → **Impl:** `ChartsContext.tsx` — *Cubre:* D-10.
- [x] **T-058** **Test primero:** adaptador sobre `DatabaseService` y `applyQuery` con filtros — *Impl:* adaptador en `shell` — *Cubre:* RF-4.4.
- [x] **T-059** **Test primero:** panel de enlace (base, categoría/fecha, valor, función, agrupación, filtro) y generación de series — *Impl:* `DataSourcePanel.tsx` — *Cubre:* RF-4.1 a RF-4.4.
- [x] **T-060** **Test primero:** recalcula al cambiar filas o valores de la base — *Impl:* suscripción — *Cubre:* RF-4.5.
- [x] **T-061** **Test primero:** base o columna eliminada conserva la última instantánea, avisa y ofrece volver a ligar o convertir en datos propios — *Impl:* `convertToOwnData` — *Cubre:* RF-4.6, RF-4.7, CL-8.

---

## FASE 6 — Exportación

*Requiere: Fase 4.*

- [x] **T-062** **Test primero:** SVG autónomo con estilos resueltos desde variables CSS → **Impl:** `exportChart.ts` `toSvg` — *Cubre:* RF-7.2, D-11.
- [x] **T-063** **Test primero:** PNG (fondo del tema o transparente) con `FileSaver` falso → **Impl:** `toPng` — *Cubre:* RF-7.1.
- [x] **T-064** **Test primero:** CSV de los datos mostrados con encabezados → **Impl:** `toCsv` — *Cubre:* RF-7.3.
- [x] **T-065** **Test primero:** fallo de exportación informa el motivo sin alterar la gráfica → **Impl:** manejo de errores — *Cubre:* RF-7.5.
- [x] **T-066** **Test primero:** la exportación de página incluye cada gráfica como tabla (y como imagen donde el formato lo admita) → **Impl:** `export/domain/markdown.ts` — *Cubre:* RF-7.4, D-12.

---

## FASE 7 — Accesibilidad, rendimiento y respaldo

*Requiere: Fases 4 a 6.*

- [x] **T-067** **Test primero:** tabla de datos oculta con botón «Ver tabla» y texto alternativo editable a mano → **Impl:** `ChartTable` — *Cubre:* RF-8.2, RF-8.5.
- [x] **T-068** **Test primero:** recorrido con flechas (roving tabindex) y tooltip al foco → **Impl:** teclado en `ChartCanvas` — *Cubre:* RF-8.3.
- [x] **T-069** **Test primero:** axe sin violaciones serias en el bloque y el panel — *Cubre:* RF-8.
- [x] **T-070** **Test primero:** más de 5 000 puntos se muestrean con indicador visible → **Impl:** integrar `sample` en `buildChart.ts` — *Cubre:* RF-9.1, RF-9.2.
- [x] **T-071** **Test primero:** worker para agregación y muestreo con más de 1 000 filas, mismo resultado que directo → **Impl:** `chartWorker.ts` — *Cubre:* RF-9.4, D-7.
- [x] **T-072** **Test primero:** render diferido con `IntersectionObserver` y carga perezosa del módulo → **Impl:** `React.lazy` — *Cubre:* RF-9.3, RNF-4, D-15.
- [x] **T-073** **Test primero:** versión desconocida se muestra como bloque no editable con aviso y se conserva al guardar → **Impl:** `UnknownChart` — *Cubre:* RF-10.4.
- [x] **T-074** **Test primero:** respaldo y sincronización de una página con gráficas, bytes deterministas y recálculo de las ligadas al restaurar — *Cubre:* RF-10.2, RF-10.3.

---

## FASE 8 — i18n, guía y cierre

- [x] **T-075** **Test primero:** paridad de claves es-MX/en → **Impl:** `charts/i18n` registrado en `shell/i18n` — *Cubre:* RF-11.1, D-16.
- [x] **T-076** Sección «Gráficas» en la guía de bienvenida y prueba de que existe — *Cubre:* RF-11.1.
- [x] **T-077** `tests/architecture.test.ts` en verde sin tocar `architecture.legacy.json`; `bun run typecheck && bun run test` — *Cubre:* RNF-3.
- [~] **T-078** (automatizado en Chrome real: `tests-e2e/charts.e2e.test.ts` — insertar, dibujo, axe claro/oscuro, persistencia; pendiente a mano: Tauri, PNG/SVG/CSV, enlace a BD real, lector de pantalla) Verificación manual en navegador y Tauri: cada familia, tema claro/oscuro, PNG/SVG/CSV, enlace a base real, lector de pantalla y teclado, persistencia tras reiniciar — *Cubre:* sección 9 de la spec.

---

## Evidencia

- `bun run typecheck`: limpio. `bun run test`: 481 archivos, 4638 pruebas pasan (incluye `tests/architecture.test.ts`, axe en bloque y panel, respaldo determinista y exportación).
- `cargo test -p vnote-db --test fsutil`: 20 pruebas pasan (incluye `write_new_unique_bytes`); `cargo check` del escritorio compila.
- Pruebas nuevas: `charts/**` (dominio, aplicación, UI, paneles, exportación y accesibilidad), `editor/editing/ui/chartBlock.test.tsx` (esquema, menú «/», contrato del adaptador), `backup/domain/chartsBackup.test.ts`, `export/domain/chartExport.test.ts`, `guide/ui/guideCharts.test.ts`.
- Humo de T-078 (Chromium headless contra `vite`): la app arranca con los cambios de gráficas y worker, sin errores en consola.
- **No verificado:** T-078 (navegador real, Tauri, lector de pantalla, tema claro/oscuro) requiere ejecución manual; no se hizo aquí.

## Log

- Implementadas todas las fases. Decisiones: una sola condición de filtro; marcadores de línea limitados a 150; la leyenda interactiva son botones HTML sobre el SVG (un control no puede ir dentro de `role="img"`); nuevo comando Tauri `export_save_file` (png/svg/csv, sin sobrescribir); worker `chart.worker.ts` en web y escritorio.
