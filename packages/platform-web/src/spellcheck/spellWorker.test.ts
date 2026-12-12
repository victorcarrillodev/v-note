// @vitest-environment node
// T-9 (S11): el motor remoto (worker) se comporta igual que el motor directo.
import { spellEngineContract } from "@vnote/modules/spellcheck/contract/spellEngine";
import { describe, it, expect, afterEach } from "vitest";
import type { SpellEngine } from "@vnote/modules/spellcheck";
import { createNspellEngine } from "./nspellEngine";
import { serveSpellEngine, createRemoteSpellEngine } from "./spellWorker";
import { nodeDictionaryLoader } from "./testSupport/nodeLoader";

const channels: MessageChannel[] = [];
const remote = (engine: SpellEngine = createNspellEngine(nodeDictionaryLoader)) => {
  const ch = new MessageChannel(); channels.push(ch);
  serveSpellEngine(engine, ch.port1);
  return createRemoteSpellEngine(ch.port2);
};
afterEach(() => { for (const c of channels.splice(0)) { c.port1.close(); c.port2.close(); } });

spellEngineContract("worker remoto", () => remote());

describe("worker remoto", () => {
  it("responde a cada petición con su id aunque las respuestas lleguen desordenadas", async () => {
    const slow: SpellEngine = {
      load: async () => {},
      check: async (_l, words) => { if (words[0] === "lento") await new Promise((r) => setTimeout(r, 30)); return words.map((w) => w === "ok"); },
      suggest: async () => [],
    };
    const e = remote(slow);
    const [a, b] = await Promise.all([e.check("es-MX", ["lento"]), e.check("es-MX", ["ok"])]);
    expect(a).toEqual([false]);
    expect(b).toEqual([true]);
  });
  it("propaga los errores del motor como rechazo", async () => {
    const broken: SpellEngine = { load: async () => { throw new Error("sin diccionario"); }, check: async () => [], suggest: async () => [] };
    await expect(remote(broken).load("es-MX")).rejects.toThrow("sin diccionario");
  });
});
