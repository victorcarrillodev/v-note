import { describe, it, expect } from "vitest";
import type { Block } from "@vnote/modules/content";
import { blocksToMarkdown } from "./markdown";
import { blocksToHtml, newReport } from "./html";

const code = (file: string, language = "python"): Block =>
  ({ id: "1", type: "codeBlock", props: { language, file }, content: [{ type: "text", text: "x = 1", styles: {} }], children: [] }) as Block;

describe("bloque de código con archivo", () => {
  it("Markdown escribe file= en la cabecera (con comillas si hay espacios) y siempre el lenguaje", () => {
    expect(blocksToMarkdown([code("main.py")])).toContain("```python file=main.py\nx = 1\n```");
    expect(blocksToMarkdown([code("mi app.py")])).toContain('```python file="mi app.py"');
    expect(blocksToMarkdown([code("a.txt", "text")])).toContain("```text file=a.txt");
    expect(blocksToMarkdown([code("")])).toContain("```python\n");
  });
  it("HTML marca el archivo con data-file escapado", () => {
    expect(blocksToHtml([code('a".py')], { report: newReport() } as never)).toContain('<pre data-file="a&quot;.py">');
  });
});
