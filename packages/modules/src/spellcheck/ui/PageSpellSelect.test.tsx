// T-18 (S4): selector del idioma del corrector en una página.
import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { spellcheckEsMX } from "../i18n/es-MX";
import { spellcheckEn } from "../i18n/en";
import { PageSpellSelect } from "./PageSpellSelect";

const render = (ui: React.ReactElement) => renderWithDictionaries(ui, { "es-MX": spellcheckEsMX, en: spellcheckEn });

describe("PageSpellSelect", () => {
  it("sin override marca «Usar el ajuste global»", async () => {
    render(<PageSpellSelect value={undefined} globalLangs={["es-MX"]} onChange={() => {}} />);
    expect(await screen.findByRole("radio", { name: "Usar el ajuste global" })).toBeChecked();
  });
  it("refleja el override de la página", async () => {
    render(<PageSpellSelect value={["en-US"]} globalLangs={["es-MX"]} onChange={() => {}} />);
    expect(await screen.findByRole("radio", { name: "Inglés" })).toBeChecked();
  });
  it("elegir un idioma devuelve las variantes del ajuste global; global devuelve undefined", async () => {
    const onChange = vi.fn(); const user = userEvent.setup();
    render(<PageSpellSelect value={undefined} globalLangs={["es-ES", "en-GB"]} onChange={onChange} />);
    await user.click(await screen.findByRole("radio", { name: "Inglés" }));
    expect(onChange).toHaveBeenLastCalledWith(["en-GB"]);
    await user.click(screen.getByRole("radio", { name: "Español e inglés" }));
    expect(onChange).toHaveBeenLastCalledWith(["es-ES", "en-GB"]);
  });
  it("volver a global limpia el override", async () => {
    const onChange = vi.fn();
    render(<PageSpellSelect value={["en-US"]} globalLangs={["es-MX"]} onChange={onChange} />);
    await userEvent.click(await screen.findByRole("radio", { name: "Usar el ajuste global" }));
    expect(onChange).toHaveBeenCalledWith(undefined);
  });
  it("muestra y cambia los interruptores «Solo español» y «No enviar a la nube»", async () => {
    const onSpanishOnlyChange = vi.fn();
    const onNoCloudChange = vi.fn();
    const user = userEvent.setup();
    render(
      <PageSpellSelect
        value={undefined}
        globalLangs={["es-MX", "en-US"]}
        onChange={() => {}}
        spanishOnly={false}
        onSpanishOnlyChange={onSpanishOnlyChange}
        noCloud={true}
        onNoCloudChange={onNoCloudChange}
      />,
    );
    await user.click(await screen.findByRole("switch", { name: "Solo español" }));
    expect(onSpanishOnlyChange).toHaveBeenCalledWith(true);
    const nc = screen.getByRole("switch", { name: "No enviar a la nube" });
    expect(nc).toBeChecked();
    await user.click(nc);
    expect(onNoCloudChange).toHaveBeenCalledWith(false);
  });
});
