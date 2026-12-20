import { afterEach, describe, expect, it, vi } from "vitest";
import { copyDiagramPng, svgFromElement, themeBackground } from "./exportDiagramDom";

const svg = '<svg viewBox="0 0 10 10"><rect/></svg>';

describe("exportación en el navegador (spec 017, T-016)", () => {
  afterEach(() => { vi.unstubAllGlobals(); document.documentElement.style.removeProperty("--c-canvas"); });

  it("serializa el SVG del lienzo y lee el fondo del tema", () => {
    const el = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    el.setAttribute("viewBox", "0 0 5 5");
    expect(svgFromElement(el)).toContain('viewBox="0 0 5 5"');
    document.documentElement.style.setProperty("--c-canvas", "#123456");
    expect(themeBackground()).toBe("#123456");
  });

  it("copia el PNG al portapapeles con el fondo del tema, y avisa si no se puede", async () => {
    const write = vi.fn(async () => {});
    vi.stubGlobal("ClipboardItem", class { constructor(public items: Record<string, Blob>) {} });
    Object.defineProperty(navigator, "clipboard", { value: { write }, configurable: true });
    document.documentElement.style.setProperty("--c-canvas", "#222222");
    const rasterize = vi.fn(async () => new Blob(["png"], { type: "image/png" }));
    expect(await copyDiagramPng(svg, "theme", rasterize)).toBe(true);
    expect(rasterize).toHaveBeenCalledWith(expect.stringContaining('fill="#222222"'), 2);
    expect(write).toHaveBeenCalledTimes(1);
    expect(await copyDiagramPng(svg, "theme", async () => { throw new Error("x"); })).toBe(false);
    expect(await copyDiagramPng("<p/>", "theme", rasterize)).toBe(false);
  });
});
