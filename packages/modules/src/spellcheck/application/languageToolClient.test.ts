import { describe, it, expect, vi } from "vitest";
import { grammarEngineContract } from "../ports/grammarEngine.contract";
import { createLanguageToolEngine, LANGUAGETOOL_ENDPOINT, type LanguageToolFetch } from "./languageToolClient";

const okFetch = (matches: unknown[] = []): LanguageToolFetch =>
  vi.fn(async () => ({ status: 200, json: async () => ({ matches }) }));

grammarEngineContract("languageTool (disabled)", () =>
  createLanguageToolEngine({ fetch: okFetch(), isEnabled: () => false }),
);

describe("createLanguageToolEngine", () => {
  it("no envía nada si está apagado, en modo local o con allowCloud: false", async () => {
    const f = okFetch();
    const off = createLanguageToolEngine({ fetch: f, isEnabled: () => false });
    expect(await off.check({ text: "hola mundo", lang: "es-MX", allowCloud: true })).toEqual([]);
    const on = createLanguageToolEngine({ fetch: f, isEnabled: () => true });
    expect(await on.check({ text: "hola mundo", lang: "es-MX", allowCloud: false })).toEqual([]);
    expect(await on.check({ text: "hola mundo", lang: "es-MX", allowCloud: true, mode: "local" })).toEqual([]);
    expect(f).not.toHaveBeenCalled();
  });

  it("mapea matches, filtra código protegido y cachea el resultado", async () => {
    const f = okFetch([
      { offset: 0, length: 5, replacements: [{ value: "casa" }], rule: { issueType: "misspelling" } },
      { offset: 6, length: 6, replacements: [{ value: "estilo" }], rule: { issueType: "style" } },
      { offset: 14, length: 6, replacements: [{ value: "foo" }], rule: { issueType: "misspelling" } },
    ]);
    const engine = createLanguageToolEngine({ fetch: f, isEnabled: () => true });
    const text = "cassa prueba `codigo`";
    const first = await engine.check({ text, lang: "es-MX", allowCloud: true, mode: "cloud" });
    const second = await engine.check({ text, lang: "es-MX", allowCloud: true, mode: "cloud" });
    expect(first).toEqual([
      { text: "cassa", start: 0, end: 5, kind: "spelling", suggestions: ["casa"], source: "cloud" },
      { text: "prueba", start: 6, end: 12, kind: "doubt", suggestions: ["estilo"], source: "cloud" },
    ]);
    expect(second).toEqual(first);
    expect(f).toHaveBeenCalledTimes(1);
    expect((f as ReturnType<typeof vi.fn>).mock.calls[0]?.[0]).toBe(LANGUAGETOOL_ENDPOINT);
  });

  it("degrada en silencio ante errores de red, HTTP 500, HTTP 429 y límite por minuto", async () => {
    const offline = createLanguageToolEngine({
      fetch: vi.fn(async () => { throw new Error("network down"); }),
      isEnabled: () => true,
    });
    expect(await offline.check({ text: "texto uno", lang: "es-MX", allowCloud: true })).toEqual([]);

    const serverErr = createLanguageToolEngine({
      fetch: vi.fn(async () => ({ status: 500, json: async () => ({}) })),
      isEnabled: () => true,
    });
    expect(await serverErr.check({ text: "texto dos", lang: "es-MX", allowCloud: true })).toEqual([]);

    let time = 1_000;
    const f429 = vi.fn(async () => ({ status: 429, json: async () => ({}) }));
    const limited = createLanguageToolEngine({ fetch: f429, isEnabled: () => true, now: () => time, maxRequestsPerMinute: 2 });
    expect(await limited.check({ text: "uno", lang: "es-MX", allowCloud: true })).toEqual([]);
    expect(await limited.check({ text: "dos", lang: "es-MX", allowCloud: true })).toEqual([]);
    expect(f429).toHaveBeenCalledTimes(1); // cooldown activo tras 429
    time += 61_000;
    await limited.check({ text: "tres", lang: "es-MX", allowCloud: true });
    expect(f429).toHaveBeenCalledTimes(2);
  });
});
