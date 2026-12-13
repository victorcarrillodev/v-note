/** Textos del módulo de gráficas (es-MX). */
export const chartsEsMX = {
  charts: {
    slash: "Gráfica", slashHint: "Barras, líneas, pastel, radar y más",
    block: "Gráfica", untitled: "Gráfica sin título", edit: "Editar gráfica", closePanel: "Cerrar panel",
    types: {
      column: "Columnas", bar: "Barras horizontales", grouped: "Columnas agrupadas", stacked: "Columnas apiladas", stacked100: "Apiladas al 100 %",
      line: "Línea", spline: "Curva suave", step: "Escalón", area: "Área", stackedArea: "Área apilada",
      pie: "Pastel", donut: "Anillo", semicircle: "Semicírculo", radar: "Radar", scatter: "Dispersión", bubble: "Burbujas",
      heatmap: "Mapa de calor", treemap: "Treemap", sunburst: "Sunburst", funnel: "Embudo", waterfall: "Cascada", gauge: "Medidor",
      histogram: "Histograma", boxplot: "Caja y bigotes", candlestick: "Velas", pareto: "Pareto", combo: "Barras + línea",
    },
    families: { bars: "Barras", lines: "Líneas y áreas", circular: "Circulares", radar: "Radar", scatter: "Dispersión", matrix: "Matriz y jerarquía", flow: "Flujo y medición", stats: "Estadísticas y finanzas" },
    tabs: { type: "Tipo", data: "Datos", style: "Estilo" },
    gallery: { label: "Tipos de gráfica" },
    data: {
      sheet: "Hoja de datos", cell: "Fila {{row}}, {{column}}", header: "Encabezado de la columna {{n}}", addRow: "Agregar fila", addColumn: "Agregar columna", removeRow: "Quitar fila {{n}}", removeColumn: "Quitar columna {{name}}",
      pasteHint: "Pega aquí desde una hoja de cálculo: se reparte en celdas.", limit: "Se superó el límite de datos de la gráfica ({{what}}).",
      limitROWS: "5 000 filas", limitCELLS: "20 000 celdas", limitSERIES: "30 series",
      mapping: "Columnas de la gráfica", x: "Categoría / eje X", y: "Valores (una serie por columna)", size: "Tamaño", group: "Serie (agrupar por)", none: "Ninguna",
      importCsv: "Importar CSV", csvPreview: "Vista previa del CSV", csvHeader: "La primera fila es el encabezado", csvLoad: "Cargar datos", csvCancel: "Cancelar",
      csvEMPTY: "El archivo está vacío.", csvTOO_MANY_ROWS: "El archivo tiene demasiadas filas (máximo 5 000). No se cambió nada.", csvUNREADABLE: "No se pudo leer el archivo. No se cambió nada.",
    },
    source: {
      title: "Datos de una base de datos", link: "Ligar a una base de datos", none: "Datos propios", database: "Base de datos", x: "Categoría o fecha", y: "Valor", count: "Contar filas", fn: "Función",
      group: "Agrupar en series por", noGroup: "Sin agrupar", filter: "Solo filas con valor", filterProp: "Columna del filtro", noFilter: "Sin filtro", filterValue: "Valor igual a",
      fn_sum: "Suma", fn_avg: "Promedio", fn_count: "Conteo", fn_min: "Mínimo", fn_max: "Máximo", title_col: "Título",
      noDatabases: "No hay bases de datos en este espacio.", linked: "Ligada a «{{name}}»; se actualiza sola.",
      NO_DATABASE: "La base de datos ya no existe. Se muestra la última gráfica calculada.", NO_COLUMN: "Una columna usada ya no existe. Se muestra la última gráfica calculada.",
      op: { eq: "es igual a", neq: "es distinto de", gt: "es mayor que", gte: "es mayor o igual a", lt: "es menor que", lte: "es menor o igual a", is: "es", is_not: "no es", contains: "contiene", before: "es antes de", after: "es después de" },
      relink: "Volver a ligar", toOwn: "Convertir en datos propios",
    },
    style: {
      title: "Título", subtitle: "Subtítulo", legend: "Leyenda", legendNone: "Oculta", legendTop: "Arriba", legendBottom: "Abajo", legendLeft: "Izquierda", legendRight: "Derecha",
      labels: "Etiquetas de datos", grid: "Cuadrícula", xTitle: "Título del eje X", yTitle: "Título del eje Y", scale: "Escala del eje", linear: "Lineal", log: "Logarítmica", min: "Valor mínimo", max: "Valor máximo",
      palette: "Paleta", palette_safe: "Apta para daltonismo", palette_vivid: "Vívida", palette_mono: "Tonos de azul", colors: "Color de «{{name}}»", height: "Altura ({{px}} px)", fill: "Relleno del polígono", alt: "Texto alternativo", altHint: "Vacío = descripción automática",
    },
    needs: {
      noData: "Agrega datos numéricos para ver la gráfica.", noPositive: "Este tipo necesita al menos un valor positivo.", radarAxes: "El radar necesita al menos 3 categorías (ejes).",
      ohlc: "Las velas necesitan 4 columnas de valores: apertura, máximo, mínimo y cierre.", bubbleSize: "Las burbujas necesitan una columna de tamaño.", comboSeries: "La combinada necesita al menos 2 series de valores.",
      histogramData: "El histograma necesita al menos 2 valores numéricos.", boxData: "La caja y bigotes necesita una columna con al menos 2 valores.", heatmapShape: "El mapa de calor necesita categorías y al menos una serie.",
    },
    warn: {
      omitted_one: "Se omitió {{count}} valor vacío o no numérico.", omitted_other: "Se omitieron {{count}} valores vacíos o no numéricos.",
      sampled: "Datos reducidos: se muestran {{to}} de {{from}} puntos.", mixedAxis: "El eje mezcla fechas, números y texto: se trata como categorías.",
      negativeOmitted_one: "Se omitió {{count}} valor negativo (este tipo no lo admite).", negativeOmitted_other: "Se omitieron {{count}} valores negativos (este tipo no los admite).",
      paletteRepeat: "Hay más series que colores: se repiten con otro trazo.", seriesLimit: "Máximo 30 series: se ignoraron {{n}}.", radarTruncated: "El radar admite hasta 12 ejes.",
    },
    a11y: { type: "Gráfica de {{type}}", series_one: "serie", series_other: "series", range: "Valores de {{min}} a {{max}}", noData: "Sin datos", showTable: "Ver tabla de datos", hideTable: "Ocultar tabla de datos", toggleSeries: "Mostrar u ocultar «{{name}}»", table: "Datos de la gráfica" },
    export: { label: "Descargar", png: "Descargar PNG", pngTransparent: "PNG con fondo transparente", svg: "Descargar SVG", csv: "Descargar datos (CSV)", failed: "No se pudo exportar la gráfica: {{reason}}", done: "Gráfica exportada." },
    unknown: { title: "Gráfica de una versión más reciente", body: "Esta gráfica se creó con una versión más nueva de la app. Se conserva intacta y no se puede editar aquí." },
    lock: "Solo lectura",
  },
} as const;
