import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { parseMatrix } from "@vnote/modules/content";
import { MatrixDiagramEditor } from "./MatrixDiagramEditor";

describe("MatrixDiagramEditor (spec 017, T-035)", () => {
  it("la plantilla FODA crea 4 cuadrantes de color y se guarda", async () => {
    const saved: string[] = [];
    await renderWithI18n(<MatrixDiagramEditor value="" onChange={(t) => saved.push(t)} />);
    await userEvent.click(screen.getByRole("button", { name: "Plantillas" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "FODA (SWOT)" }));
    expect(document.querySelectorAll("[data-cell][data-color]")).toHaveLength(4);
    const back = parseMatrix(saved.at(-1)!);
    expect(back.ok && Object.keys(back.value.colors ?? {}).length).toBe(4);
  });
  it("bloqueada no ofrece edición", async () => {
    await renderWithI18n(<MatrixDiagramEditor value="" onChange={() => {}} editable={false} />);
    expect(screen.queryByRole("button", { name: "Agregar fila" })).toBeNull();
  });
});
