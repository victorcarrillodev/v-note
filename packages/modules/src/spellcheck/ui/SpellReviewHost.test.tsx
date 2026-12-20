// Panel de revisión del documento: se abre con el evento, lista los errores y salta al elegido.
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Schema } from "prosemirror-model";
import { EditorState } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { spellcheckEsMX } from "../i18n/es-MX";
import { spellcheckEn } from "../i18n/en";
import { SPELL_REVIEW_EVENT } from "../application/spellSession";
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
    expect(await screen.findByText("2 errores")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ir al error «zzdos»" })).toBeInTheDocument();
  });
  it("elegir un error selecciona su rango en el documento", async () => {
    await render(); open();
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(await screen.findByRole("button", { name: "Ir al error «zzdos»" }));
    const { from, to } = view.state.selection;
    expect(view.state.doc.textBetween(from, to)).toBe("zzdos");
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
    expect(await screen.findByRole("button", { name: "Ir al error «zzraro»" })).toBeInTheDocument();
  });
});
