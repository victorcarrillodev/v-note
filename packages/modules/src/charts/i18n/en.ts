/** Texts of the charts module (en). */
export const chartsEn = {
  charts: {
    slash: "Chart", slashHint: "Bars, lines, pie, radar and more",
    block: "Chart", untitled: "Untitled chart", edit: "Edit chart", closePanel: "Close panel",
    types: {
      column: "Columns", bar: "Horizontal bars", grouped: "Grouped columns", stacked: "Stacked columns", stacked100: "100 % stacked",
      line: "Line", spline: "Smooth curve", step: "Step", area: "Area", stackedArea: "Stacked area",
      pie: "Pie", donut: "Donut", semicircle: "Semicircle", radar: "Radar", scatter: "Scatter", bubble: "Bubbles",
      heatmap: "Heat map", treemap: "Treemap", sunburst: "Sunburst", funnel: "Funnel", waterfall: "Waterfall", gauge: "Gauge",
      histogram: "Histogram", boxplot: "Box plot", candlestick: "Candlestick", pareto: "Pareto", combo: "Bars + line",
    },
    families: { bars: "Bars", lines: "Lines and areas", circular: "Circular", radar: "Radar", scatter: "Scatter", matrix: "Matrix and hierarchy", flow: "Flow and gauges", stats: "Statistics and finance" },
    tabs: { type: "Type", data: "Data", style: "Style" },
    gallery: { label: "Chart types" },
    data: {
      sheet: "Data sheet", cell: "Row {{row}}, {{column}}", header: "Header of column {{n}}", addRow: "Add row", addColumn: "Add column", removeRow: "Remove row {{n}}", removeColumn: "Remove column {{name}}",
      pasteHint: "Paste here from a spreadsheet: it is split into cells.", limit: "The chart data limit was exceeded ({{what}}).",
      limitROWS: "5,000 rows", limitCELLS: "20,000 cells", limitSERIES: "30 series",
      mapping: "Chart columns", x: "Category / X axis", y: "Values (one series per column)", size: "Size", group: "Series (group by)", none: "None",
      importCsv: "Import CSV", csvPreview: "CSV preview", csvHeader: "The first row is the header", csvLoad: "Load data", csvCancel: "Cancel",
      csvEMPTY: "The file is empty.", csvTOO_MANY_ROWS: "The file has too many rows (maximum 5,000). Nothing was changed.", csvUNREADABLE: "The file could not be read. Nothing was changed.",
    },
    source: {
      title: "Data from a database", link: "Link to a database", none: "Own data", database: "Database", x: "Category or date", y: "Value", count: "Count rows", fn: "Function",
      group: "Split into series by", noGroup: "No grouping", filter: "Only rows with value", filterProp: "Filter column", noFilter: "No filter", filterValue: "Value equal to",
      fn_sum: "Sum", fn_avg: "Average", fn_count: "Count", fn_min: "Minimum", fn_max: "Maximum", title_col: "Title",
      noDatabases: "There are no databases in this workspace.", linked: "Linked to “{{name}}”; it updates by itself.",
      NO_DATABASE: "The database no longer exists. The last calculated chart is shown.", NO_COLUMN: "A column in use no longer exists. The last calculated chart is shown.",
      op: { eq: "equals", neq: "does not equal", gt: "is greater than", gte: "is at least", lt: "is less than", lte: "is at most", is: "is", is_not: "is not", contains: "contains", before: "is before", after: "is after" },
      relink: "Link again", toOwn: "Convert to own data",
    },
    style: {
      title: "Title", subtitle: "Subtitle", legend: "Legend", legendNone: "Hidden", legendTop: "Top", legendBottom: "Bottom", legendLeft: "Left", legendRight: "Right",
      labels: "Data labels", grid: "Grid", xTitle: "X axis title", yTitle: "Y axis title", scale: "Axis scale", linear: "Linear", log: "Logarithmic", min: "Minimum value", max: "Maximum value",
      palette: "Palette", palette_safe: "Color-blind safe", palette_vivid: "Vivid", palette_mono: "Shades of blue", colors: "Color of “{{name}}”", height: "Height ({{px}} px)", fill: "Polygon fill", alt: "Alternative text", altHint: "Empty = automatic description",
    },
    needs: {
      noData: "Add numeric data to see the chart.", noPositive: "This type needs at least one positive value.", radarAxes: "Radar needs at least 3 categories (axes).",
      ohlc: "Candlesticks need 4 value columns: open, high, low and close.", bubbleSize: "Bubbles need a size column.", comboSeries: "The combined chart needs at least 2 value series.",
      histogramData: "The histogram needs at least 2 numeric values.", boxData: "The box plot needs a column with at least 2 values.", heatmapShape: "The heat map needs categories and at least one series.",
    },
    warn: {
      omitted_one: "{{count}} empty or non-numeric value was skipped.", omitted_other: "{{count}} empty or non-numeric values were skipped.",
      sampled: "Reduced data: showing {{to}} of {{from}} points.", mixedAxis: "The axis mixes dates, numbers and text: it is treated as categories.",
      negativeOmitted_one: "{{count}} negative value was skipped (this type does not allow it).", negativeOmitted_other: "{{count}} negative values were skipped (this type does not allow them).",
      paletteRepeat: "There are more series than colors: they repeat with a different stroke.", seriesLimit: "Maximum 30 series: {{n}} were ignored.", radarTruncated: "Radar supports up to 12 axes.",
    },
    a11y: { type: "{{type}} chart", series_one: "series", series_other: "series", range: "Values from {{min}} to {{max}}", noData: "No data", showTable: "Show data table", hideTable: "Hide data table", toggleSeries: "Show or hide “{{name}}”", table: "Chart data" },
    export: { label: "Download", png: "Download PNG", pngTransparent: "PNG with transparent background", svg: "Download SVG", csv: "Download data (CSV)", failed: "The chart could not be exported: {{reason}}", done: "Chart exported." },
    unknown: { title: "Chart from a newer version", body: "This chart was created with a newer version of the app. It is kept intact and cannot be edited here." },
    lock: "Read only",
  },
} as const;
