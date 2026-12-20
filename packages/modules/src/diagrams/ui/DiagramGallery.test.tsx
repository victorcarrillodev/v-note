import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "../../editor/session/ui/testSupport/renderWithI18n";
import { DiagramGallery } from "./DiagramGallery";

const entries = [
  { id: "er", title: "Entidad-relación", category: "systems", keywords: ["base de datos"], svg: "<svg xmlns='http://www.w3.org/2000/svg'/>" },
  { id: "venn2", title: "Venn de 2", category: "general", svg: "<svg xmlns='http://www.w3.org/2000/svg'/>" },
];
const cats = [{ id: "systems", label: "Sistemas" }, { id: "general", label: "General" }];

describe("DiagramGallery (spec 017, T-036)", () => {
  it("filtra por búsqueda (sin acentos) y categoría, y elige plantilla o lienzo en blanco", async () => {
    const pick = vi.fn(), blank = vi.fn();
    await renderWithI18n(<DiagramGallery entries={entries} categories={cats} onPick={pick} onBlank={blank} />);
    expect(document.querySelectorAll("img")).toHaveLength(2);
    await userEvent.type(screen.getByRole("textbox", { name: "Buscar plantilla…" }), "BASE");
    expect(screen.queryByRole("button", { name: "Venn de 2" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Entidad-relación" }));
    expect(pick).toHaveBeenCalledWith("er");
    await userEvent.click(screen.getByRole("button", { name: "Lienzo en blanco" }));
    expect(blank).toHaveBeenCalled();
    await userEvent.clear(screen.getByRole("textbox", { name: "Buscar plantilla…" }));
    await userEvent.click(screen.getByRole("radio", { name: "General" }));
    expect(screen.queryByRole("button", { name: "Entidad-relación" })).toBeNull();
  });
});
