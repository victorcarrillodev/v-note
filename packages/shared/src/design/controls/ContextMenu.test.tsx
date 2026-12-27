import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ContextMenu } from "./ContextMenu";

describe("ContextMenu", () => {
  it("el clic derecho abre las opciones, ejecuta la elegida y marca la peligrosa", async () => {
    const onSelect = vi.fn();
    render(<ContextMenu items={[{ label: "Abrir", onSelect: () => {} }, "separator", { label: "Eliminar", danger: true, onSelect }]}><div>fila</div></ContextMenu>);
    expect(screen.queryByRole("menu")).toBeNull();
    await userEvent.pointer({ keys: "[MouseRight]", target: screen.getByText("fila") });
    expect(await screen.findByRole("menuitem", { name: "Abrir" })).toBeInTheDocument();
    const del = screen.getByRole("menuitem", { name: "Eliminar" });
    expect(del.className).toContain("--c-danger");
    await userEvent.click(del);
    expect(onSelect).toHaveBeenCalledOnce();
  });
  it("comparte con `Menu` el dato secundario, la marca y lo desactivado", async () => {
    const off = vi.fn();
    render(<ContextMenu items={[{ label: "Lista", checked: true, onSelect: () => {} }, { label: "Copiar", hint: "Ctrl+C", disabled: true, onSelect: off }]}><div>fila</div></ContextMenu>);
    await userEvent.pointer({ keys: "[MouseRight]", target: screen.getByText("fila") });
    expect(await screen.findByRole("menuitemradio", { name: "Lista" })).toHaveAttribute("aria-checked", "true");
    await userEvent.click(screen.getByRole("menuitem", { name: "Copiar Ctrl+C" }));
    expect(off).not.toHaveBeenCalled();
  });
  it("sin ítems no envuelve nada", () => {
    render(<ContextMenu items={[]}><div>fila</div></ContextMenu>);
    expect(screen.getByText("fila")).toBeInTheDocument();
  });
});
