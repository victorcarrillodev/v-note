// Opciones de la página: idioma del corrector y acceso a la revisión del documento.
import { describe, it, expect } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "../testSupport/renderWithI18n";
import { makeController } from "@vnote/modules/editor/testing/withController";
import { AppHeader } from "../layout/AppHeader";
import { ToastProvider } from "@vnote/shared/feedback";
import { PersonalDictionary, SPELL_REVIEW_EVENT } from "@vnote/modules/spellcheck";
import { SpellcheckProvider } from "@vnote/modules/spellcheck/ui";
import { FakeEngine, MemoryPersonalStore } from "@vnote/modules/spellcheck/testing";

async function setup(withSpell: boolean) {
  const { controller } = await makeController();
  const r = await controller.createPage(null, "Página");
  if (!r.ok) throw new Error("x");
  await controller.select(r.value.id);
  const personal = new PersonalDictionary(new MemoryPersonalStore());
  const services = { engine: new FakeEngine({}), personal, settings: () => ({ enabled: true, langs: ["es-MX" as const, "en-US" as const] }) };
  await renderWithI18n(
    <SpellcheckProvider value={withSpell ? services : null}>
      <ToastProvider><header><AppHeader controller={controller} now={() => 0} onNavigate={() => {}} /></header></ToastProvider>
    </SpellcheckProvider>);
  const style = () => { const f = (ns: ReturnType<typeof controller.getSnapshot>["tree"]): any => ns.flatMap((n) => (n.page.id === r.value.id ? [n.page] : f(n.children)))[0]; return f(controller.getSnapshot().tree).style; };
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Opciones de la página" }));
  await screen.findByRole("group", { name: "Opciones de la página" });
  return { user, style };
}

describe("opciones de la página: corrector ortográfico", () => {
  it("sin corrector en la app no aparece nada", async () => {
    await setup(false);
    expect(screen.queryByRole("radio", { name: "Usar el ajuste global" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Revisar la ortografía de la página" })).toBeNull();
  });
  it("elegir un idioma lo guarda en el estilo de la página y «global» lo quita", async () => {
    const { user, style } = await setup(true);
    expect(screen.getByRole("radio", { name: "Usar el ajuste global" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Inglés" }));
    await waitFor(() => expect(style().spellLangs).toEqual(["en-US"]));
    await user.click(screen.getByRole("radio", { name: "Usar el ajuste global" }));
    await waitFor(() => expect(style().spellLangs).toBeUndefined());
  });
  it("«Revisar la ortografía de la página» pide abrir el panel de revisión", async () => {
    const { user } = await setup(true);
    let fired = 0;
    const on = () => { fired++; };
    window.addEventListener(SPELL_REVIEW_EVENT, on);
    await user.click(screen.getByRole("button", { name: "Revisar la ortografía de la página" }));
    window.removeEventListener(SPELL_REVIEW_EVENT, on);
    expect(fired).toBe(1);
  });
  it("los interruptores «Solo español» y «No enviar esta página a la nube» se guardan y limpian en el estilo", async () => {
    const { user, style } = await setup(true);
    const spanishOnly = screen.getByRole("switch", { name: "Solo español" });
    const noCloud = screen.getByRole("switch", { name: "No enviar a la nube" });
    expect(spanishOnly).not.toBeChecked();
    expect(noCloud).not.toBeChecked();

    await user.click(spanishOnly);
    await waitFor(() => expect(style().spellSpanishOnly).toBe(true));
    await user.click(noCloud);
    await waitFor(() => expect(style().spellNoCloud).toBe(true));

    await user.click(spanishOnly);
    await waitFor(() => expect(style().spellSpanishOnly).toBeUndefined());
    await user.click(noCloud);
    await waitFor(() => expect(style().spellNoCloud).toBeUndefined());
  });
});
