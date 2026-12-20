// T-077 (spec 015, RF-25, RF-26): el ajuste del asistente empieza sin proveedor y no guarda la clave.
import { describe, expect, it } from "vitest";
import { DEFAULT_MODELS, loadAssistantSettings, saveAssistantSettings } from "./settings";

const prefs = () => { const m = new Map<string, string>(); return { m, get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => { m.set(k, v); } }; };

describe("ajustes del asistente", () => {
  it("por defecto no hay proveedor", () => {
    expect(loadAssistantSettings(prefs())).toEqual({ provider: "none", model: "" });
  });
  it("guarda proveedor y modelo, y usa el modelo por defecto si falta", () => {
    const p = prefs();
    saveAssistantSettings(p, { provider: "ollama", model: "  qwen2.5 " });
    expect(loadAssistantSettings(p)).toEqual({ provider: "ollama", model: "qwen2.5" });
    saveAssistantSettings(p, { provider: "anthropic", model: "" });
    expect(loadAssistantSettings(p)).toEqual({ provider: "anthropic", model: DEFAULT_MODELS.anthropic });
    expect([...p.m.keys()].every((k) => !/key|clave|token/i.test(k))).toBe(true);
  });
  it("un valor desconocido equivale a «sin proveedor»", () => {
    const p = prefs();
    p.set("assistant.provider", "otro");
    expect(loadAssistantSettings(p).provider).toBe("none");
  });
});
