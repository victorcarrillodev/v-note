import { newSpec, sampleTable, type ChartSpec, type ChartType, type Table } from "./spec";

const cats = (names: string[], ...cols: number[][]): Table => ({ columns: ["Categoría", ...cols.map((_, i) => `Serie ${i + 1}`)], rows: names.map((n, i) => [n, ...cols.map((c) => c[i] ?? null)]) });
// Pseudo-aleatorio determinista: los datos de ejemplo no cambian entre cargas.
const lcg = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

/** Datos de ejemplo adecuados a cada tipo, editables (RF-1.2). */
export function sampleSpec(type: ChartType): ChartSpec {
  const base = newSpec(type);
  const withT = (table: Table, mapping: ChartSpec["mapping"]): ChartSpec => ({ ...base, table, mapping });
  switch (type) {
    case "radar": return withT(cats(["Lógica", "Redes", "Datos", "Seguridad", "Diseño", "Cálculo"], [8, 6, 9, 5, 7, 8], [6, 8, 5, 9, 6, 7]), { x: 0, y: [1, 2] });
    case "scatter": case "bubble": {
      const r = lcg(7);
      const rows = Array.from({ length: 20 }, (_, i) => [i + 1, Math.round(10 + i * 2 + r() * 20), Math.round(5 + r() * 40)]);
      return withT({ columns: ["X", "Y", "Tamaño"], rows }, type === "bubble" ? { x: 0, y: [1], size: 2 } : { x: 0, y: [1] });
    }
    case "heatmap": return withT(cats(["Lun", "Mar", "Mié", "Jue", "Vie"], [3, 8, 5, 2, 9], [7, 1, 6, 4, 8], [2, 9, 3, 8, 5], [6, 4, 7, 1, 3]), { x: 0, y: [1, 2, 3, 4] });
    case "treemap": case "sunburst": return withT({ columns: ["Elemento", "Valor", "Grupo"], rows: [["Redes", 30, "Infraestructura"], ["Servidores", 45, "Infraestructura"], ["Frontend", 25, "Software"], ["Backend", 40, "Software"], ["Pruebas", 15, "Software"], ["Soporte", 20, "Operación"]] }, { x: 0, y: [1], group: 2 });
    case "funnel": return withT(cats(["Visitas", "Registros", "Pruebas", "Compras"], [1000, 620, 340, 120]), { x: 0, y: [1] });
    case "waterfall": return withT(cats(["Ingresos", "Costos", "Impuestos", "Otros"], [120, -45, -20, 15]), { x: 0, y: [1] });
    case "gauge": return withT(cats(["Avance"], [72]), { x: 0, y: [1] });
    case "histogram": { const r = lcg(3); return withT({ columns: ["Calificación"], rows: Array.from({ length: 40 }, () => [Math.round(50 + r() * 50)]) }, { y: [0] }); }
    case "boxplot": { const r = lcg(5); return withT({ columns: ["Grupo A", "Grupo B", "Grupo C"], rows: Array.from({ length: 14 }, (_, i) => [Math.round(40 + r() * 30), Math.round(55 + r() * 25), i === 13 ? 120 : Math.round(30 + r() * 40)]) }, { y: [0, 1, 2] }); }
    case "candlestick": return withT({ columns: ["Día", "Apertura", "Máximo", "Mínimo", "Cierre"], rows: [["1", 100, 110, 95, 108], ["2", 108, 112, 101, 103], ["3", 103, 109, 98, 107], ["4", 107, 118, 106, 116], ["5", 116, 120, 109, 111], ["6", 111, 115, 104, 114]] }, { x: 0, y: [1, 2, 3, 4] });
    case "pareto": return withT(cats(["Fallo A", "Fallo B", "Fallo C", "Fallo D", "Fallo E"], [12, 55, 8, 30, 5]), { x: 0, y: [1] });
    case "combo": return withT(cats(["Ene", "Feb", "Mar", "Abr", "May"], [30, 50, 40, 65, 55], [20, 35, 45, 30, 50]), { x: 0, y: [1, 2] });
    case "pie": case "donut": case "semicircle": return withT(cats(["Teoría", "Práctica", "Proyecto", "Repaso"], [40, 30, 20, 10]), { x: 0, y: [1] });
    default: return { ...base, table: sampleTable() };
  }
}
