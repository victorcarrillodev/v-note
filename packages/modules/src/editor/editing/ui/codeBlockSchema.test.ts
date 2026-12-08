import { describe, it, expect } from "vitest";
import { BlockNoteEditor } from "@blocknote/core";
import { schema } from "./schema";

describe("bloque de código en el documento", () => {
  it("es un nodo de código: conserva los saltos de línea al releer el DOM (si no, se vuelven espacios)", () => {
    const node = BlockNoteEditor.create({ schema }).pmSchema.nodes.codeBlock!;
    expect(node.spec.code).toBe(true);
    expect(node.whitespace).toBe("pre");
  });
});
