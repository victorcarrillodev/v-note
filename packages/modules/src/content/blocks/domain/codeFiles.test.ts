import { describe, it, expect } from "vitest";
import { groupCodeFiles, joinFile } from "./codeFiles";
import type { Block } from "./types";

const code = (id: string, file: string, language: string, text: string, children: Block[] = []): Block =>
  ({ id, type: "codeBlock", props: { language, file }, content: [{ type: "text", text, styles: {} }], children }) as Block;
const para = (id: string): Block => ({ id, type: "paragraph", props: {}, content: [], children: [] }) as Block;

describe("groupCodeFiles", () => {
  const blocks = [code("a", "main.py", "python", "x = 1\ny = 2"), para("p"), code("b", "", "js", "solo"), code("c", "main.py", "javascript", "print(x)", [code("d", "util.py", "python", "z")])];
  const files = groupCodeFiles(blocks);

  it("agrupa por nombre en orden de aparición, incluso en hijos, e ignora los independientes", () => {
    expect([...files.keys()]).toEqual(["main.py", "util.py"]);
    expect(files.get("main.py")!.parts.map((p) => p.id)).toEqual(["a", "c"]);
  });
  it("el primer fragmento define el lenguaje y da posición n/total", () => {
    const main = files.get("main.py")!;
    expect(main.language).toBe("python");
    expect(main.parts.map((p) => [p.index, p.total])).toEqual([[1, 2], [2, 2]]);
  });
  it("calcula la línea inicial de cada fragmento (numeración continua)", () => {
    expect(files.get("main.py")!.parts.map((p) => p.startLine)).toEqual([1, 3]);
  });
  it("une los fragmentos, o solo hasta el pedido", () => {
    expect(joinFile(files.get("main.py")!)).toBe("x = 1\ny = 2\nprint(x)");
  });
});
