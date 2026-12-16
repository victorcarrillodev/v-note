import { describe, it, expect } from "vitest";
import * as Y from "yjs";
import { formatShortcutKbd, parseShortcutKeys } from "./shortcutKeys";
import { toYjs } from "./toYjs";
import { fromYjs } from "./fromYjs";
import { inlineToText, type Block } from "./types";

describe("parseShortcutKeys", () => {
  it("divide combinaciones por '+' respetando espacios", () => {
    expect(parseShortcutKeys("Ctrl + Shift + P")).toEqual(["Ctrl", "Shift", "P"]);
    expect(parseShortcutKeys("Alt+F4")).toEqual(["Alt", "F4"]);
  });

  it("conserva teclas literales y solo adapta el alias Mod", () => {
    expect(parseShortcutKeys("Ctrl+K", "mac")).toEqual(["Ctrl", "K"]);
    expect(parseShortcutKeys("Mod+K", "mac")).toEqual(["⌘", "K"]);
    expect(parseShortcutKeys("mod+Shift+P", "other")).toEqual(["Ctrl", "Shift", "P"]);
  });

  it("soporta la tecla '+' literal en 'Ctrl++' o '+' solo", () => {
    expect(parseShortcutKeys("Ctrl++")).toEqual(["Ctrl", "+"]);
    expect(parseShortcutKeys("+")).toEqual(["+"]);
    expect(parseShortcutKeys("   ")).toEqual([]);
  });

  it("formatea etiquetas <kbd> para exportación", () => {
    const esc = (s: string) => s.replace(/</g, "&lt;");
    expect(formatShortcutKbd("Ctrl+Shift+P", esc)).toBe("<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>");
    expect(formatShortcutKbd("", esc)).toBe("");
  });
});

describe("InlineShortcut Yjs round-trip", () => {
  it("serializa, deserializa y aporta texto plano para búsqueda", () => {
    const blk: Block = {
      id: "b1",
      type: "paragraph",
      props: {},
      content: [
        { type: "text", text: "Pulsa ", styles: {} },
        { type: "shortcut", keys: "Ctrl+Shift+P" },
        { type: "text", text: " para abrir", styles: {} },
      ],
      children: [],
    };
    const doc = new Y.Doc();
    const frag = doc.getXmlFragment("doc");
    toYjs([blk], frag);
    const back = fromYjs(frag);
    expect(back[0]!.content).toEqual(blk.content);
    expect(inlineToText(back[0]!.content as never)).toBe("Pulsa Ctrl+Shift+P para abrir");
  });
});
