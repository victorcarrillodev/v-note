// T-013 (spec 010, RF-9): las formas nuevas de las ligas se exportan como enlaces y viajan por Yjs sin perderse.
import { describe, it, expect } from "vitest";
import * as Y from "yjs";
import { fromYjs, toYjs, type Block, type Inline } from "@vnote/modules/content";
import { blocksToHtml, collectAssetUrls, newReport } from "./html";
import { blocksToMarkdown } from "./markdown";

const t = (text: string): Inline => ({ type: "text", text, styles: {} });
const blk = (type: string, content: Block["content"], props: Record<string, unknown> = {}): Block => ({ id: "b", type, props, content, children: [] } as Block);
const html = (b: Block[]) => blocksToHtml(b, { assets: new Map(), databases: new Map(), pageAnchors: new Map(), report: newReport() });

describe("ligas web en la exportación", () => {
  const mention: Inline = { type: "linkMention", url: "https://e.com/a", title: "Ej <b>" };
  it("mención: HTML con enlace seguro y escapado, Markdown como enlace", () => {
    expect(html([blk("paragraph", [t("ver "), mention])])).toBe('<p>ver <a class="link-mention" href="https://e.com/a">Ej &lt;b&gt;</a></p>');
    expect(html([blk("paragraph", [{ type: "linkMention", url: "javascript:x", title: "x" }])])).toBe("<p>x</p>");
    expect(blocksToMarkdown([blk("paragraph", [mention])])).toContain("[Ej <b>](https://e.com/a)");
  });
  it("tarjeta con descripción y embed", () => {
    const card = blk("linkCard", undefined, { url: "https://e.com/a", title: "Ej", description: "Una <i>desc</i>" });
    expect(html([card])).toBe('<a class="link-card" href="https://e.com/a">Ej</a><p class="link-card-description">Una &lt;i&gt;desc&lt;/i&gt;</p>');
    expect(blocksToMarkdown([card])).toContain("> Una <i>desc</i>");
    const embed = blk("embed", undefined, { url: "https://youtu.be/dQw4w9WgXcQ" });
    expect(html([embed])).toBe('<a class="embed" href="https://youtu.be/dQw4w9WgXcQ">https://youtu.be/dQw4w9WgXcQ</a>');
    expect(blocksToMarkdown([embed])).toContain("[https://youtu.be/dQw4w9WgXcQ](https://youtu.be/dQw4w9WgXcQ)");
  });
  it("la mención y el embed sobreviven a Yjs", () => {
    const doc = new Y.Doc(), frag = doc.getXmlFragment("doc");
    toYjs([blk("paragraph", [t("a "), mention, t(" b")]), blk("embed", undefined, { url: "https://vimeo.com/123456789" })], frag);
    const back = fromYjs(frag);
    expect(back[0]!.content).toEqual([t("a "), mention, t(" b")]);
    expect(back[1]).toMatchObject({ type: "embed", props: { url: "https://vimeo.com/123456789" } });
  });
  it("la imagen de la tarjeta viaja en collectAssetUrls y en la exportación HTML", () => {
    const imgUrl = `asset:${"a".repeat(64)}`;
    const card = blk("linkCard", undefined, { url: "https://e.com/a", title: "Ej", image: imgUrl });
    expect(collectAssetUrls([card])).toEqual([imgUrl]);
    const out = blocksToHtml([card], {
      assets: new Map([[imgUrl, { dataUri: "data:image/png;base64,AA==" }]]),
      databases: new Map(),
      pageAnchors: new Map(),
      report: newReport(),
    });
    expect(out).toContain('<img class="link-card-image" src="data:image/png;base64,AA==" alt="">');
  });
});
