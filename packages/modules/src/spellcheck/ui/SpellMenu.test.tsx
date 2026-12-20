// T-15 (S10): menú contextual de una palabra mal escrita.
import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { spellcheckEsMX } from "../i18n/es-MX";
import { spellcheckEn } from "../i18n/en";
import { SpellMenu } from "./SpellMenu";

const render = (ui: React.ReactElement) => renderWithDictionaries(ui, { "es-MX": spellcheckEsMX, en: spellcheckEn });
function setup(suggestions = ["casa", "caza"], extra: { onMarkEnglish?: () => void } = {}) {
  const h = { onReplace: vi.fn(), onAdd: vi.fn(), onIgnore: vi.fn(), onIgnoreAll: vi.fn(), onClose: vi.fn(), ...extra };
  const view = render(<SpellMenu word="cassa" suggestions={suggestions} x={10} y={20} {...h} />);
  return { h, view, user: userEvent.setup() };
}

describe("SpellMenu", () => {
  it("lista las sugerencias y reemplaza al elegir una", async () => {
    const { h, user } = setup();
    await screen.findByRole("menu", { name: "Corrector ortográfico: cassa" });
    await user.click(screen.getByRole("menuitem", { name: "caza" }));
    expect(h.onReplace).toHaveBeenCalledWith("caza");
    expect(h.onClose).toHaveBeenCalled();
  });
  it("sin sugerencias lo dice y lo deshabilita", async () => {
    setup([]);
    expect(await screen.findByRole("menuitem", { name: "Sin sugerencias" })).toBeDisabled();
  });
  it("agregar, ignorar e ignorar todas llaman a su acción y cierran", async () => {
    const { h, user } = setup();
    await user.click(await screen.findByRole("menuitem", { name: "Agregar al diccionario" }));
    await user.click(screen.getByRole("menuitem", { name: "Ignorar" }));
    await user.click(screen.getByRole("menuitem", { name: "Ignorar todas en la página" }));
    expect(h.onAdd).toHaveBeenCalledOnce();
    expect(h.onIgnore).toHaveBeenCalledOnce();
    expect(h.onIgnoreAll).toHaveBeenCalledOnce();
    expect(h.onClose).toHaveBeenCalledTimes(3);
  });
  it("Escape cierra el menú", async () => {
    const { h, user } = setup();
    await screen.findByRole("menu");
    await user.keyboard("{Escape}");
    expect(h.onClose).toHaveBeenCalled();
  });
  it("se posiciona en las coordenadas del clic", async () => {
    setup();
    const menu = await screen.findByRole("menu");
    expect(menu).toHaveStyle({ left: "10px", top: "20px" });
  });
  it("muestra «Es inglés» cuando se pasa onMarkEnglish y navega con flechas", async () => {
    const onMarkEnglish = vi.fn();
    const { user } = setup(["casa", "caza"], { onMarkEnglish });
    const first = await screen.findByRole("menuitem", { name: "casa" });
    expect(first).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "caza" })).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(first).toHaveFocus();
    await user.click(screen.getByRole("menuitem", { name: "Es inglés" }));
    expect(onMarkEnglish).toHaveBeenCalledOnce();
  });
});
