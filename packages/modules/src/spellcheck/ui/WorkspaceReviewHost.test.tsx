import { describe, it, expect, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { spellcheckEsMX } from "../i18n/es-MX";
import { spellcheckEn } from "../i18n/en";
import { SPELL_WORKSPACE_EVENT, createSpellSession, type SpellSession } from "../application/spellSession";
import { PersonalDictionary } from "../application/personalDictionary";
import { FakeEngine, MemoryPersonalStore } from "../application/testSupport/fakes";
import { WorkspaceReviewHost } from "./WorkspaceReviewHost";

const session = { analyze: async (t: string) => [...t.matchAll(/zz\w*/g)].map((m) => ({ text: m[0], start: m.index!, end: m.index! + m[0].length })) } as unknown as SpellSession;
const source = async () => [
  { pageId: "a", title: "Limpia", text: "todo bien" },
  { pageId: "b", title: "Con errores", text: "zzuno\nzzdos" },
];
const quiet = () => () => {};

describe("WorkspaceReviewHost", () => {
  it("el evento lo abre, lista solo páginas con errores y «Abrir» navega", async () => {
    const onOpenPage = vi.fn();
    await renderWithDictionaries(<><main id="contenido" /><WorkspaceReviewHost source={source} subscribe={quiet} session={session} onOpenPage={onOpenPage} /></>, { "es-MX": spellcheckEsMX, en: spellcheckEn });
    expect(screen.queryByRole("region", { name: "Revisión de todo el espacio" })).toBeNull();
    act(() => { window.dispatchEvent(new Event(SPELL_WORKSPACE_EVENT)); });
    expect(await screen.findByText("Con errores")).toBeInTheDocument();
    expect(screen.queryByText("Limpia")).toBeNull();
    expect(screen.getByText("Corrección ortográfica: 2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    expect(onOpenPage).toHaveBeenCalledWith("b");
    const area = screen.getByRole("main");
    expect(area).toHaveFocus();
    act(() => area.blur());
    expect(area).not.toHaveAttribute("tabindex"); // un clic en blanco no debe enfocarla
  });
  it("sin errores lo dice", async () => {
    await renderWithDictionaries(<WorkspaceReviewHost source={async () => []} subscribe={quiet} session={session} onOpenPage={() => {}} />, { "es-MX": spellcheckEsMX, en: spellcheckEn });
    act(() => { window.dispatchEvent(new Event(SPELL_WORKSPACE_EVENT)); });
    expect(await screen.findByText("No hay errores en ninguna página.")).toBeInTheDocument();
  });
  it("con la revisión abierta, cambiar el texto vuelve a contar una sola vez por tanda y sin vaciar la lista (spec 018 RF-1)", async () => {
    let text = "zzuno", changed = () => {};
    const stop = vi.fn();
    const pages = vi.fn(async () => [{ pageId: "b", title: "Con errores", text }]);
    const subscribe = (listener: () => void) => { changed = listener; return stop; };
    await renderWithDictionaries(<WorkspaceReviewHost source={pages} subscribe={subscribe} session={session} onOpenPage={() => {}} />, { "es-MX": spellcheckEsMX, en: spellcheckEn });
    act(() => { window.dispatchEvent(new Event(SPELL_WORKSPACE_EVENT)); });
    expect(await screen.findByText("Corrección ortográfica: 1")).toBeInTheDocument();
    text = "uno";
    changed(); changed(); changed();
    expect(screen.getByText("Con errores")).toBeInTheDocument();
    expect(await screen.findByText("No hay errores en ninguna página.", {}, { timeout: 3000 })).toBeInTheDocument();
    expect(pages).toHaveBeenCalledTimes(2);
    await userEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(stop).toHaveBeenCalled();
  });
  describe("palabras aceptadas (spec 018 RF-1)", () => {
    const setup = async () => {
      const personal = new PersonalDictionary(new MemoryPersonalStore());
      const real = createSpellSession({ engine: new FakeEngine({ "es-MX": ["hola", "con", "errores"] }), personal, settings: () => ({ enabled: true, langs: ["es-MX"] }) }, () => ({ pageId: "workspace" }));
      const pages = async () => [{ pageId: "b", title: "Con errores", text: "Hola holaa" }];
      await renderWithDictionaries(<WorkspaceReviewHost source={pages} subscribe={quiet} session={real} onOpenPage={() => {}} />, { "es-MX": spellcheckEsMX, en: spellcheckEn });
      return personal;
    };
    const open = () => act(() => { window.dispatchEvent(new Event(SPELL_WORKSPACE_EVENT)); });

    it("agregar una palabra con el panel abierto deja de contarla", async () => {
      const personal = await setup(); open();
      expect(await screen.findByText("Duda ortográfica: 1")).toBeInTheDocument(); // solo «holaa»: el título también se revisa
      await act(async () => { await personal.add("holaa"); });
      expect(await screen.findByText("No hay errores en ninguna página.")).toBeInTheDocument();
    });
    it("una palabra ignorada en su página no se cuenta", async () => {
      const personal = await setup();
      personal.ignoreInPage("b", "holaa"); open();
      expect(await screen.findByText("No hay errores en ninguna página.")).toBeInTheDocument();
    });
  });
});
