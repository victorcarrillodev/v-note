// T-19 (S6): pantalla del diccionario personal.
import { describe, it, expect, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { TooltipProvider } from "@vnote/shared/design";
import { ToastProvider } from "@vnote/shared/feedback";
import { spellcheckEsMX } from "../i18n/es-MX";
import { spellcheckEn } from "../i18n/en";
import { PersonalDictionary } from "../application/personalDictionary";
import { MemoryPersonalStore } from "../application/testSupport/fakes";
import type { ScopedDictionary } from "../domain/dictionaryScope";
import { PersonalDictionaryPanel } from "./PersonalDictionaryPanel";

const render = (ui: React.ReactElement) => renderWithDictionaries(<TooltipProvider><ToastProvider>{ui}</ToastProvider></TooltipProvider>, { "es-MX": spellcheckEsMX, en: spellcheckEn });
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
    expect(screen.getByRole("tab", { name: "Global (2)" })).toHaveAttribute("aria-selected", "true");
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

describe("PersonalDictionaryPanel: alcances (spec 018 RF-4)", () => {
  /** Alcance en memoria que anota el orden de las operaciones. */
  function scoped(words: string[], log: string[] = [], name = ""): ScopedDictionary {
    const map = new Map<string, "es" | "en" | "tech" | undefined>(words.map((w) => [w, undefined]));
    const listeners = new Set<() => void>();
    const done = () => { for (const l of listeners) l(); return Promise.resolve(); };
    return {
      entries: (q = "") => [...map].filter(([w]) => w.includes(q)).map(([word, tag]) => (tag ? { word, tag } : { word })),
      add: (w, tag) => { log.push(`${name}+${w}`); map.set(w, tag); return done(); },
      remove: (w) => { log.push(`${name}-${w}`); map.delete(w); return done(); },
      setTag: (w, tag) => { map.set(w, tag); return done(); },
      subscribe: (l) => { listeners.add(l); return () => { listeners.delete(l); }; },
    };
  }
  async function open(over: Partial<React.ComponentProps<typeof PersonalDictionaryPanel>>) {
    const dictionary = new PersonalDictionary(new MemoryPersonalStore()); await dictionary.load();
    await render(<PersonalDictionaryPanel dictionary={dictionary} {...over} />);
    return { dictionary, user: userEvent.setup() };
  }
  it("cada pestaña muestra sus palabras y de dónde son; importar y exportar solo en Global", async () => {
    const { user } = await open({ page: { name: "Redes", dictionary: scoped(["vlan"]) }, workspace: { name: "Escuela", dictionary: scoped([]) } });
    expect(screen.getByRole("button", { name: "Exportar lista (.txt)" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Página (1)" }));
    expect(screen.getByText("vlan")).toBeInTheDocument();
    expect(screen.getByText("Página: Redes")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Exportar lista (.txt)" })).toBeNull();
    await user.click(screen.getByRole("tab", { name: "Espacio (0)" }));
    expect(screen.getByText("Espacio: Escuela")).toBeInTheDocument();
    expect(screen.getByText("Este espacio no tiene palabras propias.")).toBeInTheDocument();
  });
  it("sin página ni espacio abiertos lo explica y no ofrece mover", async () => {
    const { user, dictionary } = await open({});
    await user.click(screen.getByRole("tab", { name: "Página" }));
    expect(screen.getByText("Abre una página para ver sus palabras.")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Espacio" }));
    expect(screen.getByText("Abre un espacio para ver sus palabras.")).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Global (0)" }));
    await dictionary.add("alfa");
    expect(await screen.findByText("alfa")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mover «alfa»" })).toBeNull();
  });
  it("mover agrega en el destino antes de quitar del origen", async () => {
    const log: string[] = [];
    const { user } = await open({ page: { name: "Redes", dictionary: scoped(["vlan"], log, "p") }, workspace: { name: "Escuela", dictionary: scoped([], log, "w") } });
    await user.click(screen.getByRole("tab", { name: "Página (1)" }));
    await user.click(screen.getByRole("button", { name: "Mover «vlan»" }));
    expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent)).toEqual(["Mover a: Este espacio", "Mover a: Global"]);
    await user.click(screen.getByRole("menuitem", { name: "Mover a: Este espacio" }));
    expect(await screen.findByRole("tab", { name: "Espacio (1)" })).toBeInTheDocument();
    expect(log).toEqual(["w+vlan", "p-vlan"]);
  });
  it("quitar se puede deshacer y conserva la etiqueta", async () => {
    const page = scoped([]); await page.add("deploy", "en");
    const { user } = await open({ page: { name: "Redes", dictionary: page } });
    await user.click(screen.getByRole("tab", { name: "Página (1)" }));
    await user.click(screen.getByRole("button", { name: "Quitar «deploy»" }));
    expect(await screen.findByText("Esta página no tiene palabras propias.")).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Deshacer" }));
    expect(await screen.findByText("deploy")).toBeInTheDocument();
    expect(page.entries()).toEqual([{ word: "deploy", tag: "en" }]);
  });
  it("se entera de los cambios hechos en otra parte", async () => {
    const page = scoped(["vlan"]);
    const { user } = await open({ page: { name: "Redes", dictionary: page } });
    await user.click(screen.getByRole("tab", { name: "Página (1)" }));
    await act(() => page.add("subred"));
    expect(screen.getByText("subred")).toBeInTheDocument();
  });
});
