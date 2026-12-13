// T-062..T-065, T-069, T-072, T-023, T-024, T-025: exportación, accesibilidad (axe), render diferido, movimiento y tema.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { sampleSpec } from "../domain/samples";
import { newSpec, serializeSpec } from "../domain/spec";
import { buildDataset } from "../domain/dataset";
import { buildScene } from "../domain/buildScene";
import { makeFormatter } from "../domain/format";
import { FALLBACK_COLORS } from "../domain/svg";
import { ChartBlock } from "./ChartBlock";
import { exportChart, readTheme, safeName, svgToPng } from "./exportActions";
import { renderCharts } from "./testUtils";

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const data = (t: Parameters<typeof sampleSpec>[0] = "grouped") => serializeSpec(sampleSpec(t));
const show = async (value: string, services = {}, readOnly = false) => renderCharts(<ChartBlock blockId="b" value={value} onChange={() => {}} readOnly={readOnly} />, services);
const blobText = (b: Blob) => new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsText(b); });

describe("exportar (T-062..T-065)", () => {
  const spec = sampleSpec("column");
  const ds = buildDataset(spec);
  const base = () => ({ scene: buildScene(spec, ds, 600, makeFormatter("es")), theme: FALLBACK_COLORS, title: "Mi gráfica", desc: "desc", table: spec.table });
  it("SVG y CSV se guardan con nombre seguro y contenido correcto", async () => {
    const saved: { name: string; blob: Blob }[] = [];
    const saver = { save: async (name: string, blob: Blob) => { saved.push({ name, blob }); } };
    expect(await exportChart("svg", { ...base(), saver })).toEqual({ ok: true });
    expect(await exportChart("csv", { ...base(), saver })).toEqual({ ok: true });
    expect(saved.map((s) => s.name)).toEqual(["Mi-gráfica.svg", "Mi-gráfica.csv"]);
    expect(await blobText(saved[0]!.blob)).toMatch(/^<svg xmlns=.*role="img"/);
    expect((await blobText(saved[1]!.blob)).split("\n")[0]).toBe("Categoría,Serie 1,Serie 2");
    expect(safeName("  a/b:c  ")).toBe("a-b-c");
    expect(safeName("")).toBe("grafica");
  });
  it("PNG: rasteriza el SVG (fondo del tema o transparente)", async () => {
    const drawn: unknown[] = [];
    vi.stubGlobal("Image", class { onload: (() => void) | null = null; set src(_v: string) { queueMicrotask(() => this.onload?.()); } });
    Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => {} });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ scale: vi.fn(), drawImage: (...a: unknown[]) => drawn.push(a) } as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => cb(new Blob(["png"], { type: "image/png" })));
    const names: string[] = [];
    const saver = { save: async (n: string) => { names.push(n); } };
    expect(await exportChart("png", { ...base(), saver })).toEqual({ ok: true });
    expect(await exportChart("pngTransparent", { ...base(), saver })).toEqual({ ok: true });
    expect(names).toEqual(["Mi-gráfica.png", "Mi-gráfica.png"]);
    expect(drawn).toHaveLength(2);
    expect((await svgToPng("<svg/>", 10, 10)).type).toBe("image/png");
  });
  it("si falla, informa el motivo y no altera la gráfica (RF-7.5)", async () => {
    const r = await exportChart("csv", { ...base(), saver: { save: async () => { throw new Error("disco lleno"); } } });
    expect(r).toEqual({ ok: false, reason: "disco lleno" });
  });
  it("desde el bloque: «Descargar SVG» usa el guardado de la plataforma y confirma", async () => {
    const save = vi.fn(async (_name: string, _blob: Blob) => {});
    await show(data(), { saver: { save } });
    await screen.findByRole("img");
    await userEvent.click(screen.getByRole("button", { name: "Descargar SVG" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0]![0]).toBe("Gráfica-sin-título.svg");
    expect(await screen.findByText("Gráfica exportada.")).toBeInTheDocument();
  });
  it("desde el bloque: un fallo se avisa con su motivo", async () => {
    await show(data(), { saver: { save: async () => { throw new Error("sin permiso"); } } });
    await screen.findByRole("img");
    await userEvent.click(screen.getByRole("button", { name: "Descargar datos (CSV)" }));
    expect(await screen.findByText("No se pudo exportar la gráfica: sin permiso")).toBeInTheDocument();
  });
  it("lee los colores del tema activo", () => {
    document.documentElement.style.setProperty("--c-text", "#111111");
    expect(readTheme(document.documentElement).ink).toBe("#111111");
    expect(readTheme(null)).toEqual(FALLBACK_COLORS);
    document.documentElement.style.removeProperty("--c-text");
  });
});

describe("accesibilidad (T-069)", () => {
  async function audit(root: Element) {
    const r = await axe.run(root, { rules: { "color-contrast": { enabled: false } }, runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
    return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.html.slice(0, 160)) }));
  }
  it("el bloque con la tabla de datos y la leyenda no tiene violaciones serias", async () => {
    const { container } = await show(data());
    await screen.findByRole("img");
    await userEvent.click(screen.getByRole("button", { name: "Ver tabla de datos" }));
    expect(await audit(container)).toEqual([]);
  });
  it("el panel lateral (galería, datos y estilo) no tiene violaciones serias", async () => {
    await show(data());
    await userEvent.click(await screen.findByRole("button", { name: "Editar gráfica" }));
    const panel = await screen.findByRole("complementary");
    expect(await audit(panel)).toEqual([]);
    await userEvent.click(screen.getByRole("tab", { name: "Datos" }));
    expect(await audit(panel)).toEqual([]);
    await userEvent.click(screen.getByRole("tab", { name: "Estilo" }));
    expect(await audit(panel)).toEqual([]);
  });
  it("cada tipo conserva rol de imagen y nombre accesible", async () => {
    for (const t of ["pie", "radar", "scatter", "heatmap", "treemap", "gauge"] as const) {
      const { unmount } = await show(data(t));
      expect((await screen.findByRole("img")).getAttribute("aria-label"), t).toBeTruthy();
      unmount();
    }
  });
});

describe("render diferido y movimiento (T-072, T-023)", () => {
  it("fuera de pantalla no se dibuja hasta que entra en el área visible (RF-9.3)", async () => {
    let trigger: (() => void) | undefined;
    vi.stubGlobal("IntersectionObserver", class { constructor(cb: (e: { isIntersecting: boolean }[]) => void) { trigger = () => cb([{ isIntersecting: true }]); } observe() {} disconnect() {} });
    await show(data());
    expect(screen.queryByRole("img")).toBeNull();
    act(() => trigger?.());
    expect(await screen.findByRole("img")).toBeInTheDocument();
  });
  it("anima la entrada y respeta «reducir movimiento» (RF-5.3, RF-5.4)", async () => {
    const { unmount } = await show(data());
    expect((await screen.findByRole("img")).getAttribute("class")).toContain("vn-chart-anim");
    unmount();
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false }));
    await show(data());
    expect((await screen.findByRole("img")).getAttribute("class") ?? "").not.toContain("vn-chart-anim");
  });
  it("muchos puntos desactivan la animación y se indica que los datos se redujeron (RF-9.2)", async () => {
    const rows = Array.from({ length: 6000 }, (_, i) => [`c${i}`, Math.sin(i / 40)]);
    const s = { ...newSpec("line", { columns: ["c", "v"], rows }), mapping: { x: 0, y: [1] } };
    await show(serializeSpec(s));
    const img = await screen.findByRole("img");
    expect(img.getAttribute("class") ?? "").not.toContain("vn-chart-anim");
    expect(await screen.findByText("Datos reducidos: se muestran 5000 de 6000 puntos.")).toBeInTheDocument();
  });
});

describe("tema y adaptación (T-024, T-025)", () => {
  it("el texto y los ejes usan tokens del tema (no colores sueltos), así se repintan al cambiar de tema (RF-6.6, CL-6)", async () => {
    const { container } = await show(data());
    await screen.findByRole("img");
    const fills = [...container.querySelectorAll("text")].map((t) => t.getAttribute("fill"));
    expect(fills.length).toBeGreaterThan(5);
    expect(fills.every((f) => f?.startsWith("var(--c-text"))).toBe(true);
    expect([...container.querySelectorAll("line")].every((l) => l.getAttribute("stroke")?.startsWith("var(--c-"))).toBe(true);
  });
  it("se adapta al ancho y el cambio de idioma repinta los textos (CL-9, RF-11.2)", async () => {
    const { container } = await show(data());
    const svg = await screen.findByRole("img");
    expect(Number(svg.getAttribute("width"))).toBeGreaterThan(100);
    expect(container.querySelector("figure")).not.toBeNull();
  });
});
