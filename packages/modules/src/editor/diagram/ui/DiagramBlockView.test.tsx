import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { parseDiagram } from "@vnote/modules/content";
import { DiagramBlockView } from "./DiagramBlockView";

describe("DiagramBlockView (spec 017, T-037)", () => {
  it("vacío muestra la galería y elegir una plantilla guarda un diagrama con formas", async () => {
    const onChange = vi.fn();
    await renderWithI18n(<DiagramBlockView value="" editable onChange={onChange} />);
    expect(screen.getByTestId("diagram-gallery")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Lienzo en blanco" }));
    expect(onChange).toHaveBeenCalledTimes(1);
    const r = parseDiagram(onChange.mock.calls[0]![0]);
    expect(r.ok && r.value.nodes.length).toBe(0);
  });
  it("las categorías de árboles y Mermaid convierten el bloque al tipo elegido", async () => {
    const onConvert = vi.fn();
    await renderWithI18n(<DiagramBlockView value="" editable onChange={() => {}} onConvert={onConvert} />);
    expect(screen.getByRole("radio", { name: "Mapas y árboles" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Código Mermaid" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mapa mental" }));
    expect(onConvert).toHaveBeenLastCalledWith("mindmap", undefined);
    await userEvent.click(screen.getByRole("button", { name: "Matriz" }));
    expect(onConvert).toHaveBeenLastCalledWith("matrix", expect.objectContaining({ data: expect.any(String) }));
  });
  it("bloqueado y vacío no muestra la galería", async () => {
    await renderWithI18n(<DiagramBlockView value="" editable={false} onChange={() => {}} />);
    expect(screen.queryByTestId("diagram-gallery")).toBeNull();
  });
});
