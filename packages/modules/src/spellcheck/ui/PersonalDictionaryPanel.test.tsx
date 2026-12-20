// T-19 (S6): pantalla del diccionario personal.
import { describe, it, expect, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { spellcheckEsMX } from "../i18n/es-MX";
import { spellcheckEn } from "../i18n/en";
import { PersonalDictionary } from "../application/personalDictionary";
import { MemoryPersonalStore } from "../application/testSupport/fakes";
import { PersonalDictionaryPanel } from "./PersonalDictionaryPanel";

const render = (ui: React.ReactElement) => renderWithDictionaries(ui, { "es-MX": spellcheckEsMX, en: spellcheckEn });
async function setup(words: string[] = []) {
  const store = new MemoryPersonalStore(); store.words = words;
  const dict = new PersonalDictionary(store); await dict.load();
  const onDownload = vi.fn();
  render(<PersonalDictionaryPanel dictionary={dict} onDownload={onDownload} />);
  return { dict, store, onDownload, user: userEvent.setup() };
}

describe("PersonalDictionaryPanel", () => {
  it("vacío muestra el mensaje", async () => {
    await setup();
    expect(await screen.findByText("Aún no hay palabras en tu diccionario.")).toBeInTheDocument();
  });
  it("lista las palabras con su conteo", async () => {
    await setup(["alfa", "beta"]);
    expect(await screen.findByText("alfa")).toBeInTheDocument();
    expect(screen.getByText("2 palabras")).toBeInTheDocument();
  });
  it("busca por subcadena", async () => {
    const { user } = await setup(["alfa", "beta", "zeta"]);
    await user.type(await screen.findByRole("searchbox", { name: "Buscar palabra" }), "et");
    expect(screen.queryByText("alfa")).not.toBeInTheDocument();
    expect(screen.getByText("beta")).toBeInTheDocument();
    await user.clear(screen.getByRole("searchbox"));
    await user.type(screen.getByRole("searchbox"), "qqq");
    expect(screen.getByText("Ninguna palabra coincide.")).toBeInTheDocument();
  });
  it("borra una palabra y la persiste", async () => {
    const { store, user } = await setup(["alfa", "beta"]);
    await user.click(await screen.findByRole("button", { name: "Quitar «alfa»" }));
    await waitFor(() => expect(screen.queryByText("alfa")).not.toBeInTheDocument());
    expect(store.words).toEqual(["beta"]);
  });
  it("importa un .txt fusionando sin duplicados", async () => {
    const { dict, user } = await setup(["beta"]);
    const file = new File(["alfa\nBeta\n"], "lista.txt", { type: "text/plain" });
    await user.upload(await screen.findByLabelText("Importar lista (.txt)"), file);
    await waitFor(() => expect(screen.getByText("alfa")).toBeInTheDocument());
    expect(dict.list()).toEqual(["alfa", "beta"]);
  });
  it("exporta el .txt determinista", async () => {
    const { onDownload, user } = await setup(["beta", "alfa"]);
    await user.click(await screen.findByRole("button", { name: "Exportar lista (.txt)" }));
    expect(onDownload).toHaveBeenCalledWith("alfa\nbeta\n", "personal-dictionary.txt");
  });
  it("permite etiquetar el idioma de una palabra (es/en/tech)", async () => {
    const { dict, user } = await setup(["deploy"]);
    const dd = await screen.findByRole("combobox", { name: "Idioma de «deploy»" });
    await user.click(dd);
    await user.click(await screen.findByRole("menuitemradio", { name: "Técnico" }));
    await waitFor(() => expect(dict.tagOf("deploy")).toBe("tech"));
  });
});
