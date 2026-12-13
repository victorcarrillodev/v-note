// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { buildScene } from "./buildScene";
import { buildDataset } from "./dataset";
import { makeFormatter } from "./format";
import { newSpec } from "./spec";
import { FALLBACK_COLORS, escapeXml, sceneToSvg } from "./svg";

describe("SVG autónomo (T-062)", () => {
  const spec = { ...newSpec("grouped"), style: { ...newSpec("grouped").style, title: "Ventas <2024> & más" } };
  const scene = buildScene(spec, buildDataset(spec), 600, makeFormatter("es"));
  const svg = sceneToSvg(scene, FALLBACK_COLORS, { background: "#FFFFFF", title: "T", desc: "D" });
  it("es un SVG válido, con estilos incrustados y sin variables CSS ni recursos externos", () => {
    expect(svg.startsWith("<svg xmlns=")).toBe(true);
    expect(svg).not.toMatch(/var\(|href=|url\(/);
    expect(svg).toContain('role="img"');
    const doc = new DOMParser().parseFromString(svg, "image/svg+xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(doc.querySelectorAll("rect").length).toBeGreaterThan(10);
  });
  it("escapa el texto del usuario", () => {
    expect(svg).toContain("Ventas &lt;2024&gt; &amp; más");
    expect(escapeXml('"')).toBe("&quot;");
  });
  it("el fondo es opcional (PNG transparente)", () => {
    expect(sceneToSvg(scene, FALLBACK_COLORS, { background: null, title: "T", desc: "D" })).not.toContain('<rect width="600"');
  });
  it("el mismo contenido da los mismos bytes", () => {
    expect(sceneToSvg(scene, FALLBACK_COLORS, { background: "#FFFFFF", title: "T", desc: "D" })).toBe(svg);
  });
});
