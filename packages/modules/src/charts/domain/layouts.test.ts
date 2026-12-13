import { describe, expect, it } from "vitest";
import { buildScene, legendItems } from "./buildScene";
import { CHART_INFO, FAMILIES, typesOf } from "./chartTypes";
import { buildDataset } from "./dataset";
import { makeFormatter } from "./format";
import { CHART_TYPES, newSpec, type ChartSpec, type ChartType, type Table } from "./spec";
import type { Datum, Scene, Shape } from "./scene";

const fmt = makeFormatter("es");
const scene = (spec: ChartSpec, hidden: number[] = []): Scene => buildScene(spec, buildDataset(spec), 640, fmt, new Set(hidden));
const mk = (type: ChartType, table: Table, mapping?: ChartSpec["mapping"]): ChartSpec => { const s = newSpec(type, table); return mapping ? { ...s, mapping } : s; };
const data = (n = 5, cols = 3): Table => ({ columns: ["Cat", ...Array.from({ length: cols - 1 }, (_, i) => `S${i + 1}`)], rows: Array.from({ length: n }, (_, i) => [`c${i}`, ...Array.from({ length: cols - 1 }, (_, j) => (i + 1) * 10 + j * 3)]) });
const forType = (t: ChartType): ChartSpec => {
  if (t === "candlestick") return mk(t, { columns: ["d", "o", "h", "l", "c"], rows: [["1", 10, 14, 8, 12], ["2", 12, 13, 9, 10], ["3", 10, 16, 10, 15]] }, { x: 0, y: [1, 2, 3, 4] });
  if (t === "scatter" || t === "bubble") return mk(t, { columns: ["x", "y", "r"], rows: [[1, 2, 3], [2, 5, 1], [3, 4, 8], [4, 9, 2]] }, { x: 0, y: [1], size: 2 });
  if (t === "histogram") return mk(t, { columns: ["v"], rows: Array.from({ length: 40 }, (_, i) => [(i * 7) % 23]) }, { y: [0] });
  if (t === "boxplot") return mk(t, { columns: ["a", "b"], rows: Array.from({ length: 12 }, (_, i) => [i + 1, (i % 5) * 3 + (i === 11 ? 80 : 1)]) }, { y: [0, 1] });
  return mk(t, data());
};
const count = (s: Scene, k: Shape["k"]) => s.shapes.filter((x) => x.k === k).length;
type WithDatum = Exclude<Shape, { k: "line" | "text" | "legend" }> & { datum: Datum };
const datums = (s: Scene) => s.shapes.filter((x): x is WithDatum => "datum" in x && !!x.datum);
const finite = (s: Scene) => JSON.stringify(s.shapes).match(/NaN|Infinity|undefined/) === null;

describe("registro de tipos (T-018)", () => {
  it("el catálogo tiene 27 tipos repartidos en 8 familias y todos tienen layout", () => {
    expect(CHART_TYPES).toHaveLength(27);
    expect(FAMILIES.flatMap(typesOf).sort()).toEqual([...CHART_TYPES].sort());
    for (const t of CHART_TYPES) expect(CHART_INFO[t], t).toBeDefined();
  });
  it("avisa qué falta en vez de romper (RF-2.4)", () => {
    const s = (t: ChartType, table: Table, m?: ChartSpec["mapping"]) => scene(mk(t, table, m)).needs;
    expect(s("radar", { columns: ["c", "v"], rows: [["a", 1], ["b", 2]] })).toBe("radarAxes");
    expect(s("candlestick", data())).toBe("ohlc");
    expect(s("bubble", { columns: ["x", "y"], rows: [[1, 2]] }, { x: 0, y: [1] })).toBe("bubbleSize");
    expect(s("combo", { columns: ["c", "v"], rows: [["a", 1]] })).toBe("comboSeries");
    expect(s("pie", { columns: ["c", "v"], rows: [["a", 0]] })).toBe("noPositive");
    expect(s("histogram", { columns: ["v"], rows: [[1]] }, { y: [0] })).toBe("histogramData");
    expect(s("column", { columns: ["c", "v"], rows: [] })).toBe("noData");
  });
});

describe("cada tipo dibuja (RNF-5, T-027..T-044)", () => {
  for (const t of CHART_TYPES) {
    it(`${t}: dibuja formas con datos y todo es finito`, () => {
      const s = scene(forType(t));
      expect(s.needs, t).toBeNull();
      expect(s.shapes.length).toBeGreaterThan(3);
      expect(datums(s).length, "elementos con tooltip").toBeGreaterThan(0);
      expect(finite(s)).toBe(true);
    });
    it(`${t}: datos extremos (vacío, un punto, negativos, ceros, NaN) no lanzan ni producen NaN`, () => {
      const base = forType(t);
      const variants: Table[] = [
        { columns: base.table.columns, rows: [] },
        { columns: base.table.columns, rows: [base.table.rows[0]!] },
        { columns: base.table.columns, rows: base.table.rows.map((r) => r.map((c) => (typeof c === "number" ? -c : c))) },
        { columns: base.table.columns, rows: base.table.rows.map((r) => r.map((c) => (typeof c === "number" ? 0 : c))) },
        { columns: base.table.columns, rows: base.table.rows.map((r) => r.map((c) => (typeof c === "number" ? NaN : c))) },
        { columns: base.table.columns, rows: base.table.rows.map((r) => r.map((c) => (typeof c === "number" ? 1e12 : c))) },
      ];
      for (const table of variants) {
        const s = scene({ ...base, table });
        expect(finite(s), JSON.stringify(table.rows[0])).toBe(true);
      }
    });
  }
});

describe("geometría por familia", () => {
  it("columnas: un rect por categoría; agrupadas por serie; apiladas suman; 100 % llega al tope", () => {
    expect(scene(mk("column", data())).shapes.filter((x) => x.k === "rect")).toHaveLength(5);
    expect(count(scene(mk("grouped", data())), "rect")).toBe(10);
    const st = scene(mk("stacked", data())).shapes.filter((x) => x.k === "rect") as Extract<Shape, { k: "rect" }>[];
    expect(st).toHaveLength(10);
    const s100 = scene(mk("stacked100", data()));
    const tops = (s100.shapes.filter((x) => x.k === "rect") as Extract<Shape, { k: "rect" }>[]).filter((r) => r.datum?.c === "c0").map((r) => r.y);
    expect(Math.min(...tops)).toBeCloseTo(8, 0);
  });
  it("barras horizontales: el ancho crece con el valor", () => {
    const rects = scene(mk("bar", data())).shapes.filter((x) => x.k === "rect") as Extract<Shape, { k: "rect" }>[];
    expect(rects[4]!.w).toBeGreaterThan(rects[0]!.w);
    expect(rects[0]!.h).toBeGreaterThan(0);
  });
  it("etiquetas de datos: solo con la opción activa", () => {
    const base = mk("column", data());
    const withL = scene({ ...base, style: { ...base.style, labels: true } });
    expect(withL.shapes.filter((x) => x.k === "text" && x.role === "label")).toHaveLength(5);
    expect(scene(base).shapes.filter((x) => x.k === "text" && x.role === "label")).toHaveLength(0);
  });
  it("líneas: una ruta por serie; áreas rellenan; escalón y curva generan rutas distintas", () => {
    expect(scene(mk("line", data())).shapes.filter((x) => x.k === "path")).toHaveLength(2);
    const d = (t: ChartType) => (scene(mk(t, data())).shapes.find((x) => x.k === "path") as Extract<Shape, { k: "path" }>).d;
    expect(new Set([d("line"), d("spline"), d("step")]).size).toBe(3);
    expect((scene(mk("area", data())).shapes.find((x) => x.k === "path") as Extract<Shape, { k: "path" }>).fill).not.toBe("none");
    expect(count(scene(mk("stackedArea", data())), "path")).toBe(2);
  });
  it("pastel: un arco por categoría; la dona deja hueco; el semicírculo cubre media vuelta", () => {
    expect(count(scene(mk("pie", data())), "path")).toBe(5);
    expect(datums(scene(mk("donut", data()))).every((s) => (s as Extract<Shape, { k: "path" }>).d.includes("A"))).toBe(true);
    expect(count(scene(mk("semicircle", data())), "path")).toBe(5);
    const pct = datums(scene(mk("pie", data()))).map((s) => Number(/\(([\d,.]+)%\)/.exec(s.datum!.v)![1]!.replace(",", ".")));
    expect(pct.reduce((a, b) => a + b, 0)).toBeGreaterThan(99);
  });
  it("radar: anillos y radios para cada eje de 3 a 12, una polilínea por serie (RF-2.3)", () => {
    for (const n of [3, 5, 6, 12]) {
      const s = scene(mk("radar", data(n)));
      expect(s.shapes.filter((x) => x.k === "line"), `n=${n}`).toHaveLength(n);
      expect(s.shapes.filter((x) => x.k === "circle")).toHaveLength(n * 2);
      expect(s.shapes.filter((x) => x.k === "path" && x.fill !== "none" && x.opacity === 0.3)).toHaveLength(2);
    }
    expect(scene(mk("radar", data(15))).shapes.filter((x) => x.k === "line")).toHaveLength(12);
    const sin = mk("radar", data(5));
    expect(scene({ ...sin, style: { ...sin.style, fill: false } }).shapes.filter((x) => x.k === "path" && x.fill === "none").length).toBeGreaterThan(5);
  });
  it("dispersión y burbujas: un círculo por punto; el tamaño sigue al tercer valor", () => {
    const sc = scene(forType("scatter"));
    expect(sc.shapes.filter((x) => x.k === "circle")).toHaveLength(4);
    const circles = scene(forType("bubble")).shapes.filter((x) => x.k === "circle") as Extract<Shape, { k: "circle" }>[];
    expect(circles[2]!.r).toBeGreaterThan(circles[1]!.r);
  });
  it("mapa de calor: una celda por categoría × serie; con negativos usa rampa divergente", () => {
    expect(datums(scene(mk("heatmap", data()))).length).toBe(10);
    const neg = mk("heatmap", { columns: ["c", "a"], rows: [["x", -5], ["y", 5]] });
    const rs = datums(scene(neg)) as Extract<Shape, { k: "rect" }>[];
    expect(rs[0]!.fill).not.toBe(rs[1]!.fill);
  });
  it("treemap: áreas proporcionales; con agrupación aparecen los padres. Sunburst igual", () => {
    const t = { columns: ["n", "v", "g"], rows: [["a", 50, "G1"], ["b", 30, "G1"], ["c", 20, "G2"]] } as Table;
    const tree = scene(mk("treemap", t, { x: 0, y: [1], group: 2 }));
    const r = datums(tree) as Extract<Shape, { k: "rect" }>[];
    expect(r).toHaveLength(3);
    const area = (x: Extract<Shape, { k: "rect" }>) => x.w * x.h;
    expect(area(r[0]!)).toBeGreaterThan(area(r[1]!));
    expect(tree.shapes.filter((x) => x.k === "text" && x.text.startsWith("G"))).toHaveLength(2);
    expect(count(scene(mk("sunburst", t, { x: 0, y: [1], group: 2 })), "path")).toBe(5);
  });
  it("embudo: el ancho decrece; cascada: acumula y añade total; medidor: arco proporcional", () => {
    const f = datums(scene(mk("funnel", { columns: ["c", "v"], rows: [["a", 100], ["b", 60], ["c", 20]] }))) as Extract<Shape, { k: "rect" }>[];
    expect(f.map((x) => x.w)).toEqual([...f.map((x) => x.w)].sort((a, b) => b - a));
    const w = datums(scene(mk("waterfall", { columns: ["c", "v"], rows: [["a", 10], ["b", -4], ["c", 6]] }))) as Extract<Shape, { k: "rect" }>[];
    expect(w).toHaveLength(4);
    expect(w[3]!.datum!.v).toBe("12");
    expect(w[0]!.fill).not.toBe(w[1]!.fill);
    const g = scene(mk("gauge", { columns: ["c", "v"], rows: [["a", 75]] }));
    expect(g.shapes.find((x) => x.k === "text" && x.role === "title")).toMatchObject({ text: "75" });
  });
  it("histograma: la suma de barras es el total; caja y bigotes marca atípicos; velas colorean subida y bajada", () => {
    const h = datums(scene(forType("histogram"))).map((s) => Number(s.datum!.v));
    expect(h.reduce((a, b) => a + b, 0)).toBe(40);
    const b = scene(forType("boxplot"));
    expect(b.shapes.filter((x) => x.k === "circle" && x.datum?.c === "atípico").length).toBeGreaterThan(0);
    const c = datums(scene(forType("candlestick"))) as Extract<Shape, { k: "rect" }>[];
    expect(c).toHaveLength(3);
    expect(c[0]!.fill).not.toBe(c[1]!.fill);
  });
  it("Pareto ordena de mayor a menor y acumula hasta 100 %; combinada mezcla barras y línea", () => {
    const p = scene(mk("pareto", { columns: ["c", "v"], rows: [["a", 5], ["b", 50], ["c", 20]] }));
    const rects = p.shapes.filter((x) => x.k === "rect") as Extract<Shape, { k: "rect" }>[];
    expect(rects.map((r) => r.datum!.c)).toEqual(["b", "c", "a"]);
    expect(p.shapes.filter((x) => x.k === "circle").at(-1)).toMatchObject({ datum: { v: "100%" } });
    const co = scene(mk("combo", data()));
    expect(count(co, "rect")).toBe(5);
    expect(count(co, "path")).toBe(1);
  });
});

describe("estilo y leyenda (T-020, T-053)", () => {
  it("título, subtítulo y títulos de ejes aparecen como texto", () => {
    const b = mk("column", data());
    const s = scene({ ...b, style: { ...b.style, title: "Mi gráfica", subtitle: "sub", xTitle: "X", yTitle: "Y" } });
    const texts = s.shapes.filter((x) => x.k === "text").map((x) => (x as { text: string }).text);
    expect(texts).toEqual(expect.arrayContaining(["Mi gráfica", "sub", "X", "Y"]));
  });
  it("la leyenda lista series y ocultar una recalcula escalas (RF-5.2)", () => {
    const b = mk("grouped", { columns: ["c", "a", "b"], rows: [["x", 10, 5000], ["y", 20, 9000]] });
    const ds = buildDataset(b);
    expect(legendItems(b, ds, new Set())).toHaveLength(2);
    const all = scene(b), one = scene(b, [1]);
    expect(count(all, "rect")).toBe(4);
    expect(count(one, "rect")).toBe(2);
    expect(one.shapes.filter((x) => x.k === "legend" && x.hidden)).toHaveLength(1);
    const ticks = (s: Scene) => s.shapes.filter((x) => x.k === "text" && x.role === "muted").map((x) => (x as { text: string }).text).join();
    expect(ticks(one)).not.toBe(ticks(all));
  });
  it("posiciones de leyenda y 'none'", () => {
    const b = mk("grouped", data());
    const ys = (p: ChartSpec["style"]["legend"]) => (scene({ ...b, style: { ...b.style, legend: p } }).shapes.filter((x) => x.k === "legend") as Extract<Shape, { k: "legend" }>[]);
    expect(ys("none")).toHaveLength(0);
    expect(ys("top")[0]!.y).toBeLessThan(ys("bottom")[0]!.y);
    expect(ys("left")[0]!.x).toBeLessThan(ys("right")[0]!.x);
  });
  it("pastel: la leyenda lista categorías y ocultar una quita su arco", () => {
    const b = mk("pie", data());
    expect(legendItems(b, buildDataset(b), new Set())).toHaveLength(5);
    expect(count(scene(b, [0]), "path")).toBe(4);
  });
  it("escala logarítmica y límites del eje se respetan", () => {
    const b = mk("line", { columns: ["c", "v"], rows: [["a", 1], ["b", 10], ["c", 1000]] });
    const log = scene({ ...b, style: { ...b.style, scale: "log" } });
    expect(finite(log)).toBe(true);
    const lim = scene({ ...b, style: { ...b.style, min: 0, max: 5000 } });
    expect(lim.shapes.some((x) => x.k === "text" && x.text === "5000" || (x.k === "text" && x.text.includes("5")))).toBe(true);
  });
  it("categorías largas se truncan y colores manuales se usan (CL-3)", () => {
    const b = mk("column", { columns: ["c", "Ventas"], rows: [["una categoría con un nombre larguísimo", 3]] });
    const s = scene({ ...b, style: { ...b.style, colors: { Ventas: "#123456" } } });
    expect(s.shapes.some((x) => x.k === "text" && x.text.endsWith("…"))).toBe(true);
    expect(datums(s)[0]!.datum!.c).toContain("larguísimo");
    expect((datums(s)[0] as Extract<Shape, { k: "rect" }>).fill).toBe("#123456");
  });
  it("estado vacío (CL-1): no dibuja formas de datos y avisa", () => {
    const s = scene(mk("column", { columns: ["c", "v"], rows: [] }));
    expect(s.needs).toBe("noData");
    expect(datums(s)).toHaveLength(0);
  });
});
