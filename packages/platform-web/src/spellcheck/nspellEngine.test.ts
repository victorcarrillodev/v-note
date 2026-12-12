// @vitest-environment node
// T-7 (S5,S3): el adaptador Hunspell cumple el contrato del puerto con diccionarios reales.
import { spellEngineContract } from "@vnote/modules/spellcheck/contract/spellEngine";
import { describe, it, expect } from "vitest";
import { createNspellEngine } from "./nspellEngine";
import { nodeDictionaryLoader } from "./testSupport/nodeLoader";

spellEngineContract("nspell", () => createNspellEngine(nodeDictionaryLoader));

describe("nspell · carga perezosa", () => {
  it("solo carga el idioma pedido, una vez, aunque se pida en paralelo", async () => {
    const loaded: string[] = [];
    const e = createNspellEngine(async (l) => { loaded.push(l); return nodeDictionaryLoader(l); });
    await Promise.all([e.load("en-GB"), e.load("en-GB")]);
    expect(loaded).toEqual(["en-GB"]);
  });
  it("las cuatro variantes cargan y distinguen ortografía regional", async () => {
    const e = createNspellEngine(nodeDictionaryLoader);
    for (const l of ["es-MX", "es-ES", "en-US", "en-GB"] as const) await e.load(l);
    expect(await e.check("en-GB", ["colour"])).toEqual([true]);
    expect(await e.check("en-US", ["colour"])).toEqual([false]);
    expect(await e.check("es-ES", ["ordenador"])).toEqual([true]);
  });
});
