// T-10 (prueba primero): los lenguajes de datos y marcado «se ejecutan» validando y mostrando su resultado.
import { describe, it, expect } from "vitest";
import { PREVIEW_LANGUAGES, runPreview } from "./previewRunner";

describe("runPreview", () => {
  it("declara los lenguajes que atiende", () => {
    expect([...PREVIEW_LANGUAGES].sort()).toEqual(["css", "html", "json", "markdown", "xml", "yaml"]);
  });
  it("JSON válido sale formateado; el inválido dice dónde falla", async () => {
    const ok = await runPreview("json", '{"a":1,"b":[true,null]}');
    expect(ok.ok).toBe(true);
    expect(ok.stdout).toContain('"a": 1');
    expect(ok.stdout.split("\n").length).toBeGreaterThan(3);
    const bad = await runPreview("json", '{"a":}');
    expect(bad.ok).toBe(false);
    expect(bad.error ?? "").not.toBe("");
  });
  it("YAML se convierte a JSON; el inválido da error", async () => {
    const ok = await runPreview("yaml", "nombre: Ana\nedades:\n  - 3\n  - 4\n");
    expect(ok.ok).toBe(true);
    expect(JSON.parse(ok.stdout)).toEqual({ nombre: "Ana", edades: [3, 4] });
    const bad = await runPreview("yaml", "a: [1, 2\nb: 3");
    expect(bad.ok).toBe(false);
  });
  it("XML bien formado dice su raíz y cuenta elementos; el mal formado da error", async () => {
    const ok = await runPreview("xml", "<lista><item>1</item><item>2</item></lista>");
    expect(ok.ok).toBe(true);
    expect(ok.stdout).toContain("lista");
    expect(ok.stdout).toMatch(/3 elementos/);
    const bad = await runPreview("xml", "<a><b></a>");
    expect(bad.ok).toBe(false);
    expect(bad.error ?? "").not.toBe("");
  });
  it("HTML se muestra saneado y aislado: sin scripts ni recursos externos", async () => {
    const r = await runPreview("html", '<h1>Hola</h1><script>alert(1)</script><img src="https://ejemplo.com/x.png"><a href="javascript:alert(1)">x</a>');
    expect(r.ok).toBe(true);
    expect(r.html).toContain("<h1>Hola</h1>");
    expect(r.html).not.toMatch(/<script|javascript:/i);
    expect(r.html).toContain("Content-Security-Policy");
    expect(r.html).toContain("default-src 'none'");
  });
  it("Markdown se renderiza a HTML saneado", async () => {
    const r = await runPreview("markdown", "# Título\n\n- uno\n- dos\n\n<script>alert(1)</script>\n\n**negrita**");
    expect(r.ok).toBe(true);
    expect(r.html).toContain("<h1");
    expect(r.html).toContain("<li>uno</li>");
    expect(r.html).toContain("<strong>negrita</strong>");
    expect(r.html).not.toMatch(/<script/i);
  });
  it("CSS lista sus reglas y avisa si no hay ninguna", async () => {
    const ok = await runPreview("css", "a { color: red; margin: 0 }\n.b > p { font-size: 12px }");
    expect(ok.ok).toBe(true);
    expect(ok.stdout).toContain("a");
    expect(ok.stdout).toMatch(/2 reglas/);
    const none = await runPreview("css", "esto no es css");
    expect(none.ok).toBe(false);
  });
  it("un lenguaje que no atiende falla con claridad", async () => {
    const r = await runPreview("cobol" as never, "x");
    expect(r.ok).toBe(false);
  });
});
