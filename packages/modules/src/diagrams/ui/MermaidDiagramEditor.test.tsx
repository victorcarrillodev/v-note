import { describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { diagramsEsMX } from "../i18n/es-MX";
import { mermaidTemplate } from "../domain/mermaidCatalog";
import { MermaidDiagramEditor, mermaidErrorLine, type MermaidRender } from "./MermaidDiagramEditor";

const ok: MermaidRender = async (_id, code) => `<svg width="100%" style="max-width: 300px" viewBox="0 0 10 10"><text>${code.split("\n")[1]?.trim() ?? ""}</text></svg>`;
const mount = (props: Partial<Parameters<typeof MermaidDiagramEditor>[0]> = {}) =>
  renderWithDictionaries(<MermaidDiagramEditor code={"graph TD\n  A-->B"} editable onChange={vi.fn()} render={ok} {...props} />, { "es-MX": diagramsEsMX });

describe("MermaidDiagramEditor (spec 017, T-021..T-024)", () => {
  it("dibuja limpio por defecto, con el SVG normalizado y el tema base", async () => {
    const render = vi.fn(ok);
    await mount({ render });
    const drawing = await screen.findByTestId("mermaid-drawing");
    expect(drawing.innerHTML).not.toContain('width="100%"');
    expect(render.mock.calls[0]![2]).toMatchObject({ theme: "base", securityLevel: "strict" });
    expect(screen.queryByRole("textbox", { name: "Código Mermaid" })).toBeNull();
  });

  it("título vía directiva %% vnote, sin que llegue a Mermaid; aspecto boceto usa handDrawn", async () => {
    const render = vi.fn(ok);
    await mount({ code: '%% vnote: {"title":"Flujo","look":"sketch"}\ngraph TD\n  A-->B', render });
    expect(screen.getByDisplayValue("Flujo")).toBeInTheDocument();
    await waitFor(() => expect(render).toHaveBeenCalled());
    expect(render.mock.calls[0]![1]).toBe("graph TD\n  A-->B");
    expect(render.mock.calls[0]![2]).toMatchObject({ look: "handDrawn" });
  });

  it("vista dividida: editar código conserva la directiva; Tab indenta", async () => {
    const onChange = vi.fn();
    await mount({ code: '%% vnote: {"title":"X"}\ngraph TD', onChange });
    await userEvent.click(screen.getByRole("button", { name: /Editar código/ }));
    const ta = screen.getByRole("textbox", { name: "Código Mermaid" });
    await userEvent.click(ta);
    await userEvent.keyboard("{Tab}");
    expect(onChange).toHaveBeenLastCalledWith('%% vnote: {"title":"X"}\ngraph TD  ');
  });

  it("con un error conserva el último dibujo y avisa la línea", async () => {
    const render: MermaidRender = async (_i, code) => { if (code.includes("mal")) throw new Error("Parse error on line 2:"); return ok(_i, code, {} as never); };
    await mount({ render });
    await screen.findByTestId("mermaid-drawing");
    await userEvent.click(screen.getByRole("button", { name: /Editar código/ }));
    await userEvent.type(screen.getByRole("textbox", { name: "Código Mermaid" }), " mal");
    expect(await screen.findByRole("alert")).toHaveTextContent("Error en la línea 2");
    expect(screen.getByTestId("mermaid-drawing")).toHaveTextContent("A-->B");
    expect(mermaidErrorLine("sin datos")).toBeNull();
  });

  it("plantilla: vacío la aplica directo; con código pide confirmación", async () => {
    const onChange = vi.fn();
    await mount({ code: "graph TD\n  A-->B", onChange });
    await userEvent.click(screen.getByRole("button", { name: "Plantillas" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Secuencia" }));
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole("button", { name: "Reemplazar" }));
    expect(onChange).toHaveBeenCalledWith(mermaidTemplate("sequence", "es-MX"));
  });

  it("fragmentos contextuales según la familia detectada", async () => {
    const onChange = vi.fn();
    await mount({ code: "sequenceDiagram\n  A->>B: hola", onChange });
    await userEvent.click(screen.getByRole("button", { name: /Editar código/ }));
    const snippets = screen.getByRole("group", { name: "Fragmentos rápidos" });
    await userEvent.click(snippets.querySelector("button")!);
    expect(onChange).toHaveBeenCalledWith("sequenceDiagram\n  A->>B: hola\n  A->>B: mensaje");
  });

  it("convertir en lienzo con confirmación; solo en familias convertibles", async () => {
    const onConvertToCanvas = vi.fn();
    const { unmount } = await mount({ onConvertToCanvas });
    await userEvent.click(screen.getByRole("button", { name: "Convertir a lienzo visual" }));
    await userEvent.click(await screen.findByRole("button", { name: "Convertir" }));
    expect(onConvertToCanvas.mock.calls[0]![0]).toMatchObject({ version: 3, nodes: [{ text: "A" }, { text: "B" }] });
    unmount();
    await mount({ code: "gantt\n  title X", onConvertToCanvas });
    expect(screen.queryByRole("button", { name: "Convertir a lienzo visual" })).toBeNull();
  });

  it("bloqueado: sin editar código, pero con zoom y exportación", async () => {
    await mount({ editable: false });
    await act(async () => {});
    expect(screen.queryByRole("button", { name: /Editar código/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Acercar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Exportar/ })).toBeInTheDocument();
  });
});
