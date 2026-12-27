// Columnas (2 y 3) e imagen con texto alrededor: se guardan en el documento y salen en las exportaciones.
import { describe, it, expect } from "vitest";
import * as Y from "yjs";
import { BlockNoteEditor } from "@blocknote/core";
import { defaultProps, fromYjs, toYjs, type Block } from "@vnote/modules/content";
import { blocksToHtml, newReport } from "../../../export/domain/html";
import { blocksToMarkdown } from "../../../export/domain/markdown";
import { buildSlashItems } from "./slashItems";
import { schema } from "./schema";

const p = (id: string, text: string): Block => ({ id, type: "paragraph", props: defaultProps("paragraph"), content: [{ type: "text", text, styles: {} }], children: [] });
const layout = (id: string, type: string, children: Block[]): Block => ({ id, type, props: {}, content: undefined, children });
const doc: Block[] = [layout("l", "columnList", [layout("a", "column", [p("p1", "uno")]), layout("b", "column", [p("p2", "dos")])])];

describe("columnas", () => {
  it("el documento las conserva al escribirse y leerse", () => {
    const ydoc = new Y.Doc();
    toYjs(doc, ydoc.getXmlFragment("doc"));
    expect(fromYjs(ydoc.getXmlFragment("doc"))).toEqual(doc);
  });
  const wide = (a: number, b: number): Block[] => [{ ...doc[0]!, children: [a, b].map((width, i) => ({ ...doc[0]!.children[i]!, props: { width } })) }];
  it("el ancho se conserva, con decimales, al escribirse y leerse (spec 018, RF-66)", () => {
    const blocks = wide(100 / 3, 200 / 3), ydoc = new Y.Doc();
    toYjs(blocks, ydoc.getXmlFragment("doc"));
    expect(fromYjs(ydoc.getXmlFragment("doc"))).toEqual(blocks);
  });
  it.each([["sin anchos", doc, ["50", "50"]], ["con anchos", wide(100 / 3, 200 / 3), ["33.33", "66.67"]], ["con anchos que no cuadran", wide(50, 25), ["50", "50"]]])("en HTML, %s, el ancho sale como flex-grow", (_, blocks, want) => {
    const html = blocksToHtml(blocks, { assets: new Map(), databases: new Map(), pageAnchors: new Map(), report: newReport() });
    expect([...html.matchAll(/flex:([\d.]+) 1/g)].map((m) => m[1])).toEqual(want);
  });
  it("en Markdown su contenido sale seguido", () => {
    expect(blocksToMarkdown(doc)).toMatch(/^uno\n\ndos\n?$/);
  });
  it.each([["2 columnas", 2], ["3 columnas", 3]])("«%s» del menú «/» inserta %i columnas", (_, count) => {
    const editor = BlockNoteEditor.create({ schema });
    const t = (key: string) => ({ "columns.slash2": "2 columnas", "columns.slash3": "3 columnas" })[key] ?? key;
    buildSlashItems(editor as never, t, "").find((i) => i.title === `${count} columnas`)!.onItemClick();
    const list = editor.document.find((b) => b.type === "columnList")!;
    expect(list.children.map((c) => c.type)).toEqual(Array(count).fill("column"));
  });
});

describe("imagen con texto alrededor", () => {
  it("el ajuste es una propiedad de la imagen, apagada de serie", () => {
    const editor = BlockNoteEditor.create({ schema });
    editor.replaceBlocks(editor.document, [{ type: "image", props: { url: "https://x.test/a.png" } }]);
    expect((editor.document[0]!.props as { wrap: string }).wrap).toBe("none");
    editor.updateBlock(editor.document[0]!, { props: { wrap: "left" } } as never);
    expect((editor.document[0]!.props as { wrap: string }).wrap).toBe("left");
  });
});
