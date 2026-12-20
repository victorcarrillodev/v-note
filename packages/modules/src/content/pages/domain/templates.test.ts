// T-063 (RF-19): cada plantilla produce bloques válidos y no vacíos, que sobreviven al documento Yjs.
import { describe, it, expect } from "vitest";
import * as Y from "yjs";
import { TEMPLATE_IDS, templatePage } from "./templates";
import { toYjs } from "../../blocks/domain/toYjs";
import { fromYjs } from "../../blocks/domain/fromYjs";
import { inlineToText, type Block, type TableContent } from "../../blocks/domain/types";

const t = (key: string) => `«${key}»`;
const all = (bs: Block[]): Block[] => bs.flatMap((b) => [b, ...all(b.children)]);

describe("plantillas de página", () => {
  it("ofrece las cuatro de RF-19", () => {
    expect(TEMPLATE_IDS).toEqual(expect.arrayContaining(["classNotes", "cornell", "paper", "algorithm"]));
  });

  it.each(TEMPLATE_IDS)("%s: bloques con id único, tipo y texto", (id) => {
    const blocks = all(templatePage(id, t));
    expect(blocks.length).toBeGreaterThan(5);
    expect(new Set(blocks.map((b) => b.id)).size).toBe(blocks.length);
    for (const b of blocks) {
      expect(b.type).not.toBe("");
      if (Array.isArray(b.content)) for (const i of b.content) expect(i.type).toBe("text");
      if (b.content && !Array.isArray(b.content)) expect(b.content.rows.length).toBeGreaterThan(1);
    }
    const text = blocks.map((b) => (Array.isArray(b.content) ? inlineToText(b.content) : "")).join("");
    expect(text).toContain("«study.templates.");
  });

  it.each(TEMPLATE_IDS)("%s: se guarda y se lee igual en el documento", (id) => {
    const blocks = templatePage(id, t);
    const doc = new Y.Doc();
    toYjs(blocks, doc.getXmlFragment("doc"));
    const back = fromYjs(doc.getXmlFragment("doc"));
    expect(all(back).map((b) => [b.id, b.type])).toEqual(all(blocks).map((b) => [b.id, b.type]));
  });

  it("las tablas conservan la fila de encabezado en el documento (como el menú «/»)", () => {
    const doc = new Y.Doc();
    toYjs(templatePage("classNotes", t), doc.getXmlFragment("doc"));
    const rows = doc.getXmlFragment("doc").createTreeWalker((n) => n instanceof Y.XmlElement && n.nodeName === "tableRow");
    const names = [...rows].map((r) => (r as Y.XmlElement).toArray().map((c) => (c as Y.XmlElement).nodeName));
    expect(names[0]!.every((n) => n === "tableHeader")).toBe(true);
    expect(names[1]!.every((n) => n === "tableCell")).toBe(true);
    const table = all(fromYjs(doc.getXmlFragment("doc"))).find((b) => b.type === "table")!;
    expect(table.content).toMatchObject({ type: "table", headerRows: 1 });
    expect(inlineToText((table.content as TableContent).rows[0]![0]!)).toBe("«study.templates.concept»");
  });

  it("cada llamada usa ids nuevos (se puede usar dos veces)", () => {
    expect(templatePage("cornell", t)[0]!.id).not.toBe(templatePage("cornell", t)[0]!.id);
  });
});
