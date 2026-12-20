import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "@vnote/modules/editor/testing/renderWithI18n";
import { parseDiagram } from "@vnote/modules/content";
import { MermaidBlockEditor } from "./MermaidBlock";

const render = async () => '<svg viewBox="0 0 10 10"><text>A</text><text>B</text></svg>';

describe("bloque mermaid con el editor unificado (spec 017, T-025)", () => {
  it("convertir en lienzo entrega un diagrama válido para el bloque `diagram`", async () => {
    const onReplaceWithDiagram = vi.fn();
    await renderWithI18n(<MermaidBlockEditor code={"graph TD\n  A-->B"} editable onChange={vi.fn()} onReplaceWithDiagram={onReplaceWithDiagram} onCreateCard={vi.fn()} render={render} />);
    await userEvent.click(screen.getByRole("button", { name: "Convertir a lienzo visual" }));
    await userEvent.click(await screen.findByRole("button", { name: "Convertir" }));
    const r = parseDiagram(onReplaceWithDiagram.mock.calls[0]![0] as string);
    expect(r.ok && r.value.nodes.map((n) => n.text)).toEqual(["A", "B"]);
  });

  it("el Modo Repaso crea una tarjeta con las etiquetas del dibujo", async () => {
    const onCreateCard = vi.fn();
    await renderWithI18n(<MermaidBlockEditor code={'%% vnote: {"title":"Flujo"}\ngraph TD\n  A-->B'} editable={false} onChange={vi.fn()} onReplaceWithDiagram={vi.fn()} onCreateCard={onCreateCard} render={render} />);
    await screen.findByTestId("mermaid-drawing");
    await userEvent.click(screen.getByRole("button", { name: /Repaso/ }));
    await userEvent.click(screen.getByRole("button", { name: "Crear tarjeta" }));
    expect(onCreateCard).toHaveBeenCalledWith({ front: "Flujo", back: "A\nB" });
    expect(screen.queryByRole("button", { name: "Convertir a lienzo visual" })).toBeNull();
  });
});
