import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { VIVID_ACCENTS } from "@vnote/shared/design";
import { diagramsEsMX } from "../i18n/es-MX";
import { DiagramStyleBar } from "./DiagramStyleBar";

const open = async (onChange = vi.fn(), scheme = "semantic" as const) => {
  await renderWithDictionaries(<DiagramStyleBar value={{ look: "clean", scheme }} onChange={onChange} />, { "es-MX": diagramsEsMX });
  await userEvent.click(screen.getByRole("button", { name: "Estilo" }));
  return onChange;
};

describe("DiagramStyleBar (spec 017, T-017)", () => {
  it("cambia el aspecto y el esquema", async () => {
    const onChange = await open();
    await userEvent.click(screen.getByRole("radio", { name: /Boceto/ }));
    expect(onChange).toHaveBeenCalledWith({ look: "sketch" });
    await userEvent.click(screen.getByRole("radio", { name: /Monocromo/ }));
    expect(onChange).toHaveBeenCalledWith({ scheme: "monochrome" });
  });

  it("elige un color de las paletas de 84 y cambia de pestaña", async () => {
    const onChange = await open();
    expect(screen.getAllByRole("radio", { name: /^Vivos \d+$/ })).toHaveLength(84);
    await userEvent.click(screen.getByRole("radio", { name: "Vivos 3" }));
    expect(onChange).toHaveBeenCalledWith({ scheme: `accent:${VIVID_ACCENTS[2]}` });
    await userEvent.click(screen.getByRole("tab", { name: "Grises" }));
    expect(screen.getAllByRole("radio", { name: /^Grises \d+$/ })).toHaveLength(84);
    await userEvent.click(screen.getByRole("tab", { name: "Degradados" }));
    expect(screen.getAllByRole("radio", { name: /^Degradados \d+$/ })).toHaveLength(84);
  });

  it("marca el color de acento elegido", async () => {
    await open(vi.fn(), `accent:${VIVID_ACCENTS[5]}` as never);
    expect(screen.getByRole("radio", { name: "Vivos 6" })).toHaveAttribute("aria-checked", "true");
  });
});
