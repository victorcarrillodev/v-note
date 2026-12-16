import { describe, it, expect } from "vitest";
import { blocksToMarkdown } from "./markdown";
import { blocksToHtml, newReport } from "./html";
import type { Block } from "@vnote/modules/content";

describe("exportación de atajos (InlineShortcut)", () => {
  const block: Block = {
    id: "p1",
    type: "paragraph",
    props: {},
    content: [
      { type: "text", text: "Usa ", styles: {} },
      { type: "shortcut", keys: "Ctrl+Shift+P" },
      { type: "text", text: " aquí", styles: {} },
    ],
    children: [],
  };

  it("exporta como <kbd> por tecla en Markdown", () => {
    expect(blocksToMarkdown([block]).trim()).toBe("Usa <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> aquí");
  });

  it("exporta como <kbd> por tecla en HTML escapando contenido", () => {
    expect(blocksToHtml([block], { assets: new Map(), pageAnchors: new Map(), databases: new Map(), report: newReport() })).toBe("<p>Usa <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd> aquí</p>");
  });
});
