// Panel de revisión del documento: se abre con el evento, lista los errores y salta al elegido.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Schema } from "prosemirror-model";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { spellcheckEsMX } from "../i18n/es-MX";
import { spellcheckEn } from "../i18n/en";
import { SPELL_REVIEW_EVENT, SPELL_WORKSPACE_EVENT } from "../application/spellSession";
import { checkableWords } from "../domain/skip";
import { spellPlugin } from "./spellPlugin";
import { SpellReviewHost } from "./SpellReviewHost";

const schema = new Schema({ nodes: { doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} } });
let view: EditorView, host: HTMLElement;
beforeEach(async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  host = document.createElement("div"); document.body.append(host);
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("a zzuno b")]), schema.node("paragraph", null, [schema.text("zzdos")])]);
  const check = async (t: string) => [...t.matchAll(/zz\w+/g)].map((m) => ({ text: m[0], start: m.index!, end: m.index! + m[0].length }));
  view = new EditorView(host, { state: EditorState.create({ schema, doc, plugins: [spellPlugin({ check, debounceMs: 10, onMisspelledMenu: () => {} })] }) });
  await vi.advanceTimersByTimeAsync(30);
});
afterEach(() => { view.destroy(); host.remove(); vi.useRealTimers(); });

const render = async () => renderWithDictionaries(<SpellReviewHost getView={() => view} />, { "es-MX": spellcheckEsMX, en: spellcheckEn });
const open = () => act(() => { window.dispatchEvent(new Event(SPELL_REVIEW_EVENT)); });

describe("SpellReviewHost", () => {
  it("cerrado no muestra nada; el evento lo abre con los errores del documento", async () => {
    await render();
    expect(screen.queryByRole("region", { name: "Revisión ortográfica" })).toBeNull();
    open();
    expect(await screen.findByText("1 de 2")).toBeInTheDocument();
    expect(screen.getByText("zzuno", { selector: "strong" })).toBeInTheDocument();
  });
  it("ir a un error lo resalta y deja el cursor al final, sin seleccionar ni tomar el foco (spec 018 RF-6)", async () => {
    await render(); open();
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(await screen.findByRole("button", { name: "Siguiente error" }));
    expect(host.querySelector(".vn-spell-active")?.textContent).toBe("zzdos");
    const { empty, from } = view.state.selection;
    expect(empty).toBe(true);
    expect(view.state.doc.textBetween(from - 5, from)).toBe("zzdos");
    expect(view.hasFocus()).toBe(false);
  });
  it("empieza por el primer error a partir del cursor", async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
    await render(); open();
    expect(await screen.findByText("2 de 2")).toBeInTheDocument();
  });
  it("sigue los cambios del documento sin sondeo y conserva los demás errores mientras se revisa", async () => {
    await render(); open();
    await screen.findByText("1 de 2");
    act(() => { view.dispatch(view.state.tr.insertText("zztres ", 1)); });
    expect(screen.getByText("1 de 2")).toBeInTheDocument(); // aún sin revisar: no se vacía
    await act(async () => { await vi.advanceTimersByTimeAsync(30); });
    expect(screen.getByText(/^\d de 3$/)).toBeInTheDocument();
  });
  it("«Cambiar todas» cambia cada aparición en una sola transacción", async () => {
    act(() => { view.dispatch(view.state.tr.insertText(" zzuno zzuno", view.state.doc.content.size - 1)); });
    await vi.advanceTimersByTimeAsync(30);
    await render(); open();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const box = await screen.findByRole("textbox", { name: "Cambiar por" });
    await user.clear(box); await user.type(box, "uno");
    let changes = 0;
    view.setProps({ dispatchTransaction: (tr) => { if (tr.docChanged) changes++; view.updateState(view.state.apply(tr)); } });
    await user.click(screen.getByRole("button", { name: "Cambiar todas" }));
    expect(view.state.doc.textBetween(0, view.state.doc.content.size, "\n")).toBe("a uno b\nzzdos uno uno");
    expect(changes).toBe(1);
  });
  it.each([
    ["cassa", "casa", "Cassa grande y otra cassa. Una CASSA más.", "Casa grande y otra casa. Una CASSA más."],
    ["Cassa", "Casa", "Cassa grande y otra cassa. Una CASSA más.", "Casa grande y otra casa. Una CASSA más."],
    ["problemma", "problema", "El problemma, Problemma y PROBLEMMA", "El problema, Problema y PROBLEMA"],
    ["ia", "la", "Abre ia puerta de ia IA", "Abre la puerta de la IA"],
  ])("«Cambiar todas» desde «%s» cambia lo señalado sin distinguir mayúsculas, conserva las de cada aparición y no toca siglas (spec 018 RF-9)", async (word, replacement, before, after) => {
    // Como el corrector real: se salta las siglas, el tipo varía con las mayúsculas y un inicio de bloque da dos hallazgos.
    const check = async (t: string) => checkableWords(t).filter((w) => w.text.toLowerCase() === word.toLowerCase()).flatMap((w) => [
      { ...w, kind: w.text === w.text.toLowerCase() ? "spelling" as const : "doubt" as const },
      ...(w.start === 0 ? [{ ...w, kind: "capital" as const }] : []),
    ]);
    const paragraph = (text: string) => schema.node("paragraph", null, [schema.text(text)]);
    view.destroy();
    view = new EditorView(host, { state: EditorState.create({ schema, doc: schema.node("doc", null, [paragraph(before), paragraph(word)]), plugins: [spellPlugin({ check, debounceMs: 10, onMisspelledMenu: () => {} })] }) });
    await vi.advanceTimersByTimeAsync(30);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, before.indexOf(word) + 1)));
    await render(); open();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    expect(await screen.findByText(word, { selector: "strong" })).toBeInTheDocument();
    const box = screen.getByRole("textbox", { name: "Cambiar por" });
    await user.clear(box); await user.type(box, replacement);
    let changes = 0;
    view.setProps({ dispatchTransaction: (tr) => { if (tr.docChanged) changes++; view.updateState(view.state.apply(tr)); } });
    await user.click(screen.getByRole("button", { name: "Cambiar todas" }));
    expect(view.state.doc.textBetween(0, view.state.doc.content.size, "\n")).toBe(`${after}\n${replacement}`);
    expect(changes).toBe(1);
  });
  it("«Cambiar todas» no toca la misma palabra donde es inglés permitido (spec 018 RF-9)", async () => {
    const check = async (t: string) => checkableWords(t).filter((w) => w.text === "meeting").map((w) => ({ ...w, kind: "english" as const, isError: !t.startsWith("The") }));
    const paragraph = (text: string) => schema.node("paragraph", null, [schema.text(text)]);
    view.destroy();
    view = new EditorView(host, { state: EditorState.create({ schema, doc: schema.node("doc", null, [paragraph("Una meeting hoy"), paragraph("The meeting")]), plugins: [spellPlugin({ check, debounceMs: 10, onMisspelledMenu: () => {} })] }) });
    await vi.advanceTimersByTimeAsync(30);
    await render(); open();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const box = await screen.findByRole("textbox", { name: "Cambiar por" });
    await user.clear(box); await user.type(box, "junta");
    await user.click(screen.getByRole("button", { name: "Cambiar todas" }));
    expect(view.state.doc.textBetween(0, view.state.doc.content.size, "\n")).toBe("Una junta hoy\nThe meeting");
  });
  it("abierto desde un botón, cerrar con la X devuelve el foco al editor (spec 018 RF-6)", async () => {
    const opener = document.createElement("button"); host.append(opener); opener.focus();
    await render(); open();
    await screen.findByText("1 de 2");
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole("button", { name: spellcheckEsMX.spell.panel.close }));
    expect(document.activeElement).toBe(view.dom);
  });
  it("al cerrar se quita el resaltado, y la revisión del espacio cierra la de la página", async () => {
    await render(); open();
    await screen.findByText("1 de 2");
    expect(host.querySelector(".vn-spell-active")).not.toBeNull();
    act(() => { window.dispatchEvent(new Event(SPELL_WORKSPACE_EVENT)); });
    expect(host.querySelector(".vn-spell-active")).toBeNull();
  });
  it("F7 con el panel abierto vuelve al campo", async () => {
    await render(); open();
    const box = await screen.findByRole("textbox", { name: "Cambiar por" });
    act(() => { view.focus(); });
    expect(box).not.toHaveFocus();
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "F7", cancelable: true })); });
    expect(box).toHaveFocus();
  });
  it("sin errores lo dice", async () => {
    view.destroy(); view = new EditorView(host, { state: EditorState.create({ schema, doc: schema.node("doc", null, [schema.node("paragraph", null, [schema.text("limpio")])]), plugins: [spellPlugin({ check: async () => [], onMisspelledMenu: () => {} })] }) });
    await render(); open();
    expect(await screen.findByText("No hay errores ortográficos.")).toBeInTheDocument();
  });
  it("«Cerrar» oculta el panel", async () => {
    await render(); open();
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(await screen.findByRole("button", { name: "Cerrar" }));
    expect(screen.queryByRole("region", { name: "Revisión ortográfica" })).toBeNull();
  });
  it("«Corregir 2 seguras» reemplaza solo las correcciones seguras y deja los errores inseguros", async () => {
    const check = async (t: string) =>
      [...t.matchAll(/\b(?:tambien|probelma|zzraro)\b/g)].map((m) => ({
        text: m[0],
        start: m.index!,
        end: m.index! + m[0].length,
        kind: "spelling" as const,
      }));
    view.destroy();
    view = new EditorView(host, {
      state: EditorState.create({
        schema,
        doc: schema.node("doc", null, [schema.node("paragraph", null, [schema.text("tambien probelma zzraro")])]),
        plugins: [spellPlugin({ check, debounceMs: 10, onMisspelledMenu: () => {} })],
      }),
    });
    await vi.advanceTimersByTimeAsync(30);
    await render(); open();
    const btn = await screen.findByRole("button", { name: "Corregir 2 seguras" });
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(btn);
    await vi.advanceTimersByTimeAsync(30);
    expect(view.state.doc.textContent).toBe("también problema zzraro");
    expect(await screen.findByText("zzraro", { selector: "strong" })).toBeInTheDocument();
  });
  it("«Cambiar por» conserva el foco y lo escrito mientras el panel sigue abierto (spec 018 RF-6)", async () => {
    await render();
    view.focus(); open();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const box = await screen.findByRole("textbox", { name: "Cambiar por" });
    await user.click(box); await user.type(box, "ca");
    await act(async () => { await vi.advanceTimersByTimeAsync(400); }); // una vuelta de la relectura periódica
    expect(box).toHaveFocus();
    await user.keyboard("sa");
    expect(box).toHaveValue("casa");
  });
});
