import { describe, it, expect } from "vitest";
import type { Block } from "@vnote/modules/content";
import { markdownToBlocks } from "@vnote/modules/import";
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

describe("fragmento oculto al exportar (RF-55)", () => {
  const make = (props: Record<string, unknown>, text: string, children: Block[] = []): Block =>
    ({ id: "1", type: "codeBlock", props: { language: "python", file: "", hidden: false, ...props }, content: text ? [{ type: "text", text, styles: {} }] : [], children }) as Block;
  const html = (blocks: Block[]) => blocksToHtml(blocks, { report: newReport() } as never);
  const back = (blocks: Block[]) => markdownToBlocks(blocksToMarkdown(blocks)).blocks.map(({ props, content }) => ({ props, content }));

  it("Markdown y HTML incluyen su código con la marca", () => {
    const b = make({ file: "main.py", hidden: true }, "x = 1");
    expect(blocksToMarkdown([b])).toBe("```python file=main.py hidden\nx = 1\n```\n");
    expect(html([b])).toBe('<pre data-file="main.py" data-hidden="true"><code class="language-python">x = 1</code></pre>');
  });
  it("sin ocultar, la salida no cambia respecto a las notas anteriores", () => {
    expect(blocksToMarkdown([make({}, "x")])).toBe(blocksToMarkdown([code("")]).replace("x = 1", "x"));
    expect(html([make({}, "x = 1")])).toBe(html([code("")]));
  });
  it.each([
    ["en archivo", { file: "main.py", hidden: true }, "x = 1\n\n\ny = 2"],
    ["independiente y sin lenguaje", { language: "text", hidden: true }, "hola"],
    ["vacío", { file: "main.py", hidden: true }, ""],
    ["visible en un archivo que se llama «hidden»", { file: "hidden" }, "x"],
    ["visible en un archivo con «hidden» entre espacios", { file: "a hidden b.py" }, "x"],
    ["código con una valla de Markdown dentro", { file: "leeme.md", hidden: true }, "```js\n1\n```\nfin"],
    ["archivo con comillas y espacios en el nombre", { file: 'mi "copia" 2.py' }, "x = 1"],
    ["archivo con un acento grave en el nombre", { file: "a`b.py" }, "x = 1"],
    ["archivo con una barra invertida ante un signo", { file: "src\\_main.py" }, "x = 1"],
    ["archivo con «&amp;» y un porcentaje que parece codificado", { file: "a&amp;b %22.py" }, "x = 1"],
  ])("ida y vuelta por Markdown: %s", (_n, props, text) => {
    const b = make(props, text);
    expect(back([b])).toEqual([{ props: b.props, content: b.content }]);
  });
  it("un fragmento oculto anidado conserva su código, también con líneas en blanco", () => {
    const inner = make({ file: "m.py", hidden: true }, "def f():\n    a\n\n\n    b");
    const list = { id: "l", type: "bulletListItem", props: {}, content: [{ type: "text", text: "paso", styles: {} }], children: [inner] } as Block;
    const [item] = markdownToBlocks(blocksToMarkdown([list])).blocks;
    expect(item!.children.map(({ props, content }) => ({ props, content }))).toEqual([{ props: inner.props, content: inner.content }]);
    expect(html([make({ file: "m.py" }, "1", [inner])])).toContain("def f():");
  });
});
