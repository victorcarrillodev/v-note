// T-077 y T-078 (spec 015, RF-25, RF-26): acciones del asistente solo con proveedor; ajuste para elegirlo con la clave en el llavero.
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryKeychain } from "@vnote/shared";
import { choose, renderWithDictionaries } from "@vnote/shared/testing";
import { ToastProvider } from "@vnote/shared/feedback";
import { assistantEsMX } from "../i18n/es-MX";
import { aiKeyAccount } from "../domain/settings";
import type { AiFetch } from "../ports/AiProvider";
import { AssistantProvider, type AssistantRuntime } from "./AssistantContext";
import { AssistantPageActions, ExplainCodeButton } from "./AssistantActions";
import { AssistantSettings } from "./AssistantSettings";

const x = assistantEsMX.assistant;
const prefs = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); return { m, get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => { m.set(k, v); } }; };
const fakeFetch = (json: unknown) => vi.fn<AiFetch>(async () => ({ ok: true, status: 200, json: async () => json }));

function setup(ui: ReactNode, o: { runtime?: AssistantRuntime; prefs?: ReturnType<typeof prefs> } = {}) {
  return renderWithDictionaries(<ToastProvider><AssistantProvider runtime={o.runtime} preferences={o.prefs ?? prefs()}>{ui}</AssistantProvider></ToastProvider>, { "es-MX": assistantEsMX });
}
const actions = (onInsert = vi.fn()) => (
  <>
    <AssistantPageActions getText={async () => "TCP es un protocolo fiable"} onInsertCards={onInsert} />
    <ExplainCodeButton getCode={() => "print(1)"} language="python" />
  </>
);

describe("acciones del asistente (T-078)", () => {
  it("sin proveedor configurado no se muestran ni se hace ninguna petición (RF-26)", async () => {
    const fetch = fakeFetch({});
    await setup(actions(), { runtime: { platform: "desktop", keychain: new MemoryKeychain(), fetch } });
    expect(screen.queryByRole("button", { name: x.actions.summarize })).toBeNull();
    expect(screen.queryByRole("button", { name: x.actions.cards })).toBeNull();
    expect(screen.queryByRole("button", { name: x.actions.explain })).toBeNull();
    await setup(actions()); // cascarón sin asistente
    expect(screen.queryByRole("button", { name: x.actions.summarize })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("con la API elegida pero sin clave tampoco se muestran", async () => {
    await setup(actions(), { runtime: { platform: "desktop", keychain: new MemoryKeychain(), fetch: fakeFetch({}) }, prefs: prefs({ "assistant.provider": "openai" }) });
    expect(screen.queryByRole("button", { name: x.actions.summarize })).toBeNull();
  });

  it("con Ollama, «Resumir» manda el texto a localhost y muestra el resumen", async () => {
    const fetch = fakeFetch({ response: "• TCP es fiable" });
    await setup(actions(), { runtime: { platform: "desktop", keychain: new MemoryKeychain(), fetch }, prefs: prefs({ "assistant.provider": "ollama" }) });
    expect(screen.getByRole("button", { name: x.actions.explain })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: x.actions.summarize }));
    expect(await screen.findByText("• TCP es fiable")).toBeInTheDocument();
    expect(fetch.mock.calls[0]![0]).toBe("http://127.0.0.1:11434/api/generate");
    expect(fetch.mock.calls[0]![1].body).toContain("TCP es un protocolo fiable");
  });

  it("con la API y clave en el llavero, las tarjetas sugeridas se insertan en la página", async () => {
    const keychain = new MemoryKeychain();
    await keychain.set(aiKeyAccount("openai"), "sk-x");
    const onInsert = vi.fn();
    const fetch = fakeFetch({ choices: [{ message: { content: "¿TCP? :: Fiable" } }] });
    await setup(actions(onInsert), { runtime: { platform: "desktop", keychain, fetch }, prefs: prefs({ "assistant.provider": "openai" }) });
    await userEvent.click(await screen.findByRole("button", { name: x.actions.cards }));
    await userEvent.click(await screen.findByRole("button", { name: x.insertCards }));
    expect(onInsert).toHaveBeenCalledWith([{ front: "¿TCP?", back: "Fiable" }]);
  });

  it("si Ollama no responde, explica el motivo", async () => {
    const fetch = vi.fn<AiFetch>(async () => { throw new TypeError("Failed to fetch"); });
    await setup(actions(), { runtime: { platform: "desktop", keychain: new MemoryKeychain(), fetch }, prefs: prefs({ "assistant.provider": "ollama" }) });
    await userEvent.click(screen.getByRole("button", { name: x.actions.explain }));
    expect(await screen.findByText(x.errors.unreachable)).toBeInTheDocument();
  });
});

describe("ajuste «Asistente» (T-077)", () => {
  it("elige proveedor y guarda la clave solo en el llavero", async () => {
    const p = prefs();
    const keychain = new MemoryKeychain();
    await setup(<><AssistantSettings />{actions()}</>, { runtime: { platform: "desktop", keychain, fetch: fakeFetch({}) }, prefs: p });
    expect(screen.queryByRole("button", { name: x.actions.summarize })).toBeNull();
    await choose(userEvent, screen.getByLabelText(x.provider), "openai");
    expect(p.m.get("assistant.provider")).toBe("openai");
    await userEvent.type(screen.getByLabelText(x.keyLabel), "sk-secreta");
    await userEvent.click(screen.getByRole("button", { name: x.saveKey }));
    await waitFor(() => expect(screen.getByRole("button", { name: x.actions.summarize })).toBeInTheDocument());
    expect(await keychain.get(aiKeyAccount("openai"))).toBe("sk-secreta");
    expect([...p.m.values()].join("|")).not.toContain("sk-secreta");
  });
});
