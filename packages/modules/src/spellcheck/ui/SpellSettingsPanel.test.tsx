// T-17 (S3): ajustes globales del corrector.
import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { spellcheckEsMX } from "../i18n/es-MX";
import { spellcheckEn } from "../i18n/en";
import { SpellSettingsPanel } from "./SpellSettingsPanel";

const render = (ui: React.ReactElement) => renderWithDictionaries(ui, { "es-MX": spellcheckEsMX, en: spellcheckEn });

describe("SpellSettingsPanel", () => {
  it("muestra el estado actual", async () => {
    render(<SpellSettingsPanel settings={{ enabled: true, langs: ["es-MX", "en-US"] }} onChange={() => {}} />);
    expect(await screen.findByRole("switch", { name: "Activar el corrector ortográfico" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Español (México)" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Español (España)" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Inglés (EE. UU.)" })).toBeChecked();
  });
  it("activar o desactivar el corrector", async () => {
    const onChange = vi.fn();
    render(<SpellSettingsPanel settings={{ enabled: true, langs: ["es-MX"] }} onChange={onChange} />);
    await userEvent.click(await screen.findByRole("switch", { name: "Activar el corrector ortográfico" }));
    expect(onChange).toHaveBeenCalledWith({ enabled: false, langs: ["es-MX"] });
  });
  it("marcar una variante la agrega en el orden del catálogo", async () => {
    const onChange = vi.fn();
    render(<SpellSettingsPanel settings={{ enabled: true, langs: ["en-US"] }} onChange={onChange} />);
    await userEvent.click(await screen.findByRole("checkbox", { name: "Español (España)" }));
    expect(onChange).toHaveBeenCalledWith({ enabled: true, langs: ["es-ES", "en-US"] });
  });
  it("no permite quitar el último idioma", async () => {
    const onChange = vi.fn();
    render(<SpellSettingsPanel settings={{ enabled: true, langs: ["en-US"] }} onChange={onChange} />);
    await userEvent.click(await screen.findByRole("checkbox", { name: "Inglés (EE. UU.)" }));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByText("Debe quedar al menos un idioma.")).toBeInTheDocument();
  });
  it("muestra autocorrección encendida por defecto incluso en inglés y permite apagarla", async () => {
    const onChange = vi.fn();
    render(<SpellSettingsPanel settings={{ enabled: true, primaryLang: "en-US", langs: ["en-US"] }} onChange={onChange} />);
    const box = await screen.findByRole("checkbox", { name: "Autocorregir errores seguros al escribir (se revierte con Retroceso)" });
    expect(box).toBeChecked();
    await userEvent.click(box);
    expect(onChange).toHaveBeenCalledWith({ enabled: true, primaryLang: "en-US", langs: ["en-US"], autoCorrect: false });
  });
  it("activar gramática en la nube pide confirmación de privacidad la primera vez", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<SpellSettingsPanel settings={{ enabled: true, langs: ["es-MX", "en-US"] }} onChange={onChange} />);
    const sw = await screen.findByRole("switch", { name: "Gramática avanzada en la nube (LanguageTool)" });
    expect(sw).not.toBeChecked();
    await user.click(sw);
    expect(onChange).not.toHaveBeenCalled();
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Activar" }));
    expect(onChange).toHaveBeenCalledWith({
      enabled: true,
      langs: ["es-MX", "en-US"],
      cloudGrammar: true,
      cloudConsentAccepted: true,
    });
  });
});
