import { describe, expect, it, vi } from "vitest";
import { exportDiagram, exportFileName, prepareSvgForExport } from "./exportDiagram";

const svg = '<svg viewBox="0 0 200 100" width="100%"><rect/></svg>';

describe("exportar un diagrama (spec 017, T-016)", () => {
  it("añade xmlns, tamaño y el fondo elegido", () => {
    const theme = prepareSvgForExport(svg, "theme", "#101010");
    expect(theme.ok && theme.value).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100"><rect x="0" y="0" width="200" height="100" fill="#101010"/><rect/></svg>');
    const light = prepareSvgForExport(svg, "light", "#101010");
    expect(light.ok && light.value).toContain('fill="#ffffff"');
    const clear = prepareSvgForExport(svg, "transparent", "#101010");
    expect(clear.ok && clear.value).not.toContain("fill=");
    expect(prepareSvgForExport("<div/>", "theme", "#000").ok).toBe(false);
  });

  it("el nombre de archivo sale del título sin caracteres inválidos", () => {
    expect(exportFileName('Red: TCP/IP "v4"', "png")).toBe("Red TCPIP v4.png");
    expect(exportFileName("   ", "svg")).toBe("diagrama.svg");
  });

  it("SVG se guarda tal cual; PNG pasa por el rasterizado a 2×; los fallos no lanzan", async () => {
    const save = vi.fn(async () => {});
    const rasterize = vi.fn(async () => new Blob(["png"], { type: "image/png" }));
    const r1 = await exportDiagram({ svg, title: "Flujo", format: "svg", background: "light", themeColor: "#000" }, { saver: { save }, rasterize });
    expect(r1).toEqual({ ok: true, value: "Flujo.svg" });
    expect((save.mock.calls[0] as unknown as [string, Blob])[1].type).toBe("image/svg+xml");
    await exportDiagram({ svg, format: "png", background: "transparent", themeColor: "#000" }, { saver: { save }, rasterize });
    expect(rasterize).toHaveBeenCalledWith(expect.stringContaining('width="200"'), 2);
    const failing = await exportDiagram({ svg, format: "png", background: "theme", themeColor: "#000" }, { saver: { save }, rasterize: async () => { throw new Error("sin canvas"); } });
    expect(!failing.ok && failing.error.message).toBe("sin canvas");
  });
});
