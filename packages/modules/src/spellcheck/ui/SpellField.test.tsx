// T-27 (S8): corrección en campos de texto (títulos, celdas, comentarios) con una capa espejo que subraya.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useState } from "react";
import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { spellcheckEsMX } from "../i18n/es-MX";
import { spellcheckEn } from "../i18n/en";
import { PersonalDictionary } from "../application/personalDictionary";
import { FakeEngine, MemoryPersonalStore } from "../application/testSupport/fakes";
import { SpellcheckProvider } from "./SpellcheckContext";
import { SpellField } from "./SpellField";

let personal: PersonalDictionary;
beforeEach(async () => { vi.useFakeTimers({ shouldAdvanceTime: true }); personal = new PersonalDictionary(new MemoryPersonalStore()); await personal.load(); });
afterEach(() => vi.useRealTimers());

function Harness({ as = "input", initial = "hola holaa" }: { as?: "input" | "textarea"; initial?: string }) {
  const [v, setV] = useState(initial);
  return <SpellField as={as} aria-label="campo" value={v} onChange={(e) => setV(e.target.value)} />;
}
async function setup(ui: React.ReactElement, withProvider = true) {
  const services = { engine: new FakeEngine({ "es-MX": ["hola"] }, { "es-MX:holaa": ["hola"] }), personal, settings: () => ({ enabled: true, langs: ["es-MX" as const] }) };
  await renderWithDictionaries(withProvider ? <SpellcheckProvider value={services}>{ui}</SpellcheckProvider> : ui, { "es-MX": spellcheckEsMX, en: spellcheckEn });
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
}
const marks = () => [...document.querySelectorAll(".vn-spellfield-mirror .vn-misspelled, .vn-spellfield-mirror .vn-spell-doubt, .vn-spellfield-mirror .vn-spell-question")].map((e) => e.textContent);

describe("SpellField", () => {
  it("sin corrector en la app es un campo normal, sin capa espejo", async () => {
    await setup(<Harness />, false);
    expect(screen.getByLabelText("campo")).toHaveValue("hola holaa");
    expect(document.querySelector(".vn-spellfield-mirror")).toBeNull();
  });
  it("subraya en la capa espejo la palabra desconocida y la oculta a lectores de pantalla", async () => {
    await setup(<Harness />);
    expect(marks()).toEqual(["holaa"]);
    expect(document.querySelector(".vn-spellfield-mirror")).toHaveAttribute("aria-hidden", "true");
  });
  it("funciona también en textarea", async () => {
    await setup(<Harness as="textarea" initial={"hola\nholaa"} />);
    expect(marks()).toEqual(["holaa"]);
  });
  it("al escribir vuelve a revisar", async () => {
    await setup(<Harness initial="hola" />);
    expect(marks()).toEqual([]);
    fireEvent.change(screen.getByLabelText("campo"), { target: { value: "hola xyz" } });
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(marks()).toEqual(["xyz"]);
  });
  it("clic derecho sobre el error ofrece sugerencias y reemplazar cambia el valor", async () => {
    await setup(<Harness />);
    const input = screen.getByLabelText("campo") as HTMLInputElement;
    input.setSelectionRange(8, 8); // dentro de «holaa»
    fireEvent.contextMenu(input, { clientX: 5, clientY: 6 });
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(await screen.findByRole("menuitem", { name: "hola" }));
    expect(input).toHaveValue("hola hola");
  });
  it("clic derecho fuera de un error no abre el menú", async () => {
    await setup(<Harness />);
    const input = screen.getByLabelText("campo") as HTMLInputElement;
    input.setSelectionRange(1, 1);
    fireEvent.contextMenu(input);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(screen.queryByRole("menu")).toBeNull();
  });
  it("«Agregar al diccionario» quita el subrayado", async () => {
    await setup(<Harness />);
    const input = screen.getByLabelText("campo") as HTMLInputElement;
    input.setSelectionRange(8, 8);
    fireEvent.contextMenu(input);
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(await screen.findByRole("menuitem", { name: "Agregar al diccionario" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(marks()).toEqual([]);
    expect(personal.has("holaa")).toBe(true);
  });
  it("clic izquierdo sobre un error NO abre el menú", async () => {
    await setup(<Harness />);
    const input = screen.getByLabelText("campo") as HTMLInputElement;
    input.setSelectionRange(8, 8);
    fireEvent.click(input, { clientX: 30 });
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(screen.queryByRole("menu")).toBeNull();
  });
  it("Ctrl+. con el cursor dentro de un error abre las sugerencias encima del campo", async () => {
    await setup(<Harness />);
    const input = screen.getByLabelText("campo") as HTMLInputElement;
    input.setSelectionRange(8, 8);
    fireEvent.keyDown(input, { key: ".", ctrlKey: true });
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(await screen.findByRole("menuitem", { name: "hola" })).toBeInTheDocument();
    expect(screen.getByRole("menu").style.transform).toContain("-100%");
  });
  it.each<[string, (d: PersonalDictionary) => void | Promise<void>]>([
    ["agregar al diccionario", (d) => d.add("holaa")],
    ["ignorar", (d) => d.ignoreInSession("holaa")],
    ["ignorar en la página", (d) => d.ignoreInPage("field", "holaa")],
    ["aplicar el diccionario del respaldo (replaceAll)", (d) => d.replaceAll(["holaa"])],
  ])("%s desde otra superficie quita el subrayado (spec 018 RF-1)", async (_name, change) => {
    await setup(<Harness />);
    expect(marks()).toEqual(["holaa"]);
    await act(async () => { await change(personal); await vi.advanceTimersByTimeAsync(400); });
    expect(marks()).toEqual([]);
  });
  it("apaga el corrector del navegador solo donde trabaja el nuestro", async () => {
    await setup(<Harness />);
    expect(screen.getByLabelText("campo")).toHaveAttribute("spellcheck", "false");
  });
  it("sin nuestro corrector no toca el del navegador", async () => {
    await setup(<Harness />, false);
    expect(screen.getByLabelText("campo")).not.toHaveAttribute("spellcheck");
  });
});
