// U-163 (prueba primero): bloque de código con lenguaje y botón «Copiar» que confirma «Copiado» 1,5 s.
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { defaultBlockSpecs } from "@blocknote/core";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { CodeBlockView, codeBlock } from "./CodeBlock";
import { choose, dropdownOptions } from "@vnote/shared/testing";

function setup(language = "text") {
  const updateBlock = vi.fn();
  const editor = { updateBlock } as never;
  const block = { id: "b1", type: "codeBlock", props: { language }, content: [] } as never;
  return { updateBlock, editor, block };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("bloque de código (U-163)", () => {
  it("muestra el lenguaje con su nombre accesible y lo guarda al cambiarlo", async () => {
    const { editor, block, updateBlock } = setup();
    await renderWithI18n(<CodeBlockView block={block} editor={editor} contentRef={() => {}} />);
    const select = screen.getByRole("combobox", { name: "Lenguaje del bloque" });
    expect(select).toHaveAttribute("data-value", "text");
    await choose(userEvent.setup(), select, "javascript");
    expect(updateBlock).toHaveBeenCalledWith("b1", { props: { language: "javascript" } });
  });

  it("muestra el idioma tal cual cuando no está en la lista (importado)", async () => {
    const { editor, block } = setup("cobol");
    await renderWithI18n(<CodeBlockView block={block} editor={editor} contentRef={() => {}} />);
    const sel = screen.getByRole("combobox", { name: "Lenguaje del bloque" });
    expect(sel).toHaveAttribute("data-value", "cobol");
    expect((await dropdownOptions(sel)).map((o) => o.value)).toContain("cobol");
  });

  it("conserva el análisis de HTML y el lenguaje del bloque predeterminado", () => {
    const spec = codeBlock();
    const pre = document.createElement("pre");
    const code = document.createElement("code");
    code.className = "language-typescript";
    pre.appendChild(code);
    expect(spec.implementation.parse?.(pre)).toEqual({ language: "typescript" });
    expect(spec.implementation.parseContent).toBe(defaultBlockSpecs.codeBlock.implementation.parseContent);
  });

  it("copia el contenido y muestra «Copiado» durante 1,5 s", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const { editor, block } = setup("javascript");
    await renderWithI18n(
      <CodeBlockView block={block} editor={editor} contentRef={(node) => { if (node) node.textContent = "const a = 1;"; }} />,
    );
    const copy = screen.getByRole("button", { name: "Copiar código" });
    await act(async () => { fireEvent.click(copy); });
    expect(writeText).toHaveBeenCalledWith("const a = 1;");
    expect(copy).toHaveAccessibleName("Copiado");
    expect(screen.getByText("Copiado")).toHaveAttribute("role", "status");
    await act(async () => { vi.advanceTimersByTime(1500); });
    expect(copy).toHaveAccessibleName("Copiar código");
  });

  it("un fragmento de archivo muestra «archivo · n/total», hereda el lenguaje del primero y numera las líneas de corrido", async () => {
    const mk = (id: string, language: string, text: string) => ({ id, type: "codeBlock", props: { language, file: "main.py" }, content: [{ type: "text", text, styles: {} }], children: [] });
    const doc = [mk("b0", "python", "a = 1\nb = 2"), mk("b1", "javascript", "print(a)")];
    const editor = { updateBlock: vi.fn(), document: doc } as never;
    await renderWithI18n(<CodeBlockView block={doc[1] as never} editor={editor} contentRef={() => {}} />);
    expect(screen.getByText("main.py · 2/2")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Lenguaje del bloque" })).toHaveAttribute("data-value", "python");
    expect(screen.getByRole("combobox", { name: "Lenguaje del bloque" })).toBeDisabled();
    expect(document.querySelector("[data-code-gutter]")?.textContent).toBe("3");
  });

  it("cambiar el lenguaje del primer fragmento lo propaga a los demás del archivo", async () => {
    const mk = (id: string) => ({ id, type: "codeBlock", props: { language: "python", file: "m.py" }, content: [{ type: "text", text: "x", styles: {} }], children: [] });
    const doc = [mk("b0"), mk("b1")];
    const updateBlock = vi.fn();
    await renderWithI18n(<CodeBlockView block={doc[0] as never} editor={{ updateBlock, document: doc } as never} contentRef={() => {}} />);
    await choose(userEvent.setup(), screen.getByRole("combobox", { name: "Lenguaje del bloque" }), "javascript");
    expect(updateBlock.mock.calls.map((c) => c[0])).toEqual(["b0", "b1"]);
    expect(updateBlock).toHaveBeenCalledWith("b1", { props: { language: "javascript" } });
  });
});
