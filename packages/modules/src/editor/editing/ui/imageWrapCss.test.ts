// El rodeo de texto es CSS puro (jsdom no calcula diseño): se protegen las reglas que evitan desbordes y el espacio del asa.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(`${__dirname}/editor.css`, "utf8");

describe("imagen con texto alrededor (CSS)", () => {
  it("deja 48 px a los lados para el asa y limita el ancho al 60 %", () => {
    expect(css).toContain("--vn-wrap-gutter: 48px");
    expect(css).toMatch(/max-width: min\(60%, calc\(100% - var\(--vn-wrap-gutter\)/);
  });
  it("reserva al texto al menos ~200 px", () => expect(css).toContain("--vn-wrap-text-min: 200px"));
  it("todo bloque que no es texto corrido empieza debajo de la imagen", () => {
    expect(css).toMatch(/:not\(\[data-content-type="paragraph"\], \[data-content-type="heading"\], \[data-content-type="bulletListItem"\][^)]*\)\) \{ clear: both; \}/);
  });
  it("las imágenes con rodeo se apilan (clear) y los flotantes no se salen del grupo", () => {
    expect(css).toMatch(/clear: both; box-sizing: border-box;/);
    expect(css).toContain(".bn-block-group::after { content: \"\"; display: block; clear: both; }");
  });
  it("en columnas y en pantallas angostas no hay rodeo", () => {
    expect(css).toMatch(/\.vn-column \.bn-block-outer:has\([^{]*\{ float: none;/);
    expect(css).toMatch(/@media \(max-width: 640px\) \{ \.bn-container \.bn-block-outer:has\([^{]*\{ float: none;/);
  });
});

describe("aviso de párrafo vacío junto a una imagen", () => {
  it("el aviso sale del flujo para no caer a la línea de abajo", () => {
    expect(css).toMatch(/\[data-is-empty-and-focused\]::after \{ position: absolute; top: var\(--vn-above, 0\); left: 0;/);
  });
});
