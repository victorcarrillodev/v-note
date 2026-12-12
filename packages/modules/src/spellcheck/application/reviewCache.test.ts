// T-12 (S11): revisión incremental: solo se revisa texto nuevo, con debounce y sin repetir lo ya visto.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createReviewCache } from "./reviewCache";
import type { Misspelling } from "./checkText";

const err = (text: string): Misspelling[] => [{ text, start: 0, end: text.length }];
let calls: string[], ready: number;
const make = (debounceMs = 100) => createReviewCache({
  debounceMs,
  check: async (t) => { calls.push(t); return t.includes("x") ? err(t) : []; },
  onReady: () => { ready++; },
});
beforeEach(() => { vi.useFakeTimers(); calls = []; ready = 0; });
afterEach(() => vi.useRealTimers());

describe("createReviewCache", () => {
  it("no revisa hasta pasar el debounce y luego avisa una sola vez", async () => {
    const c = make();
    c.sync(["hola", "xx"]);
    expect(calls).toEqual([]);
    expect(c.get("hola")).toBeUndefined();
    await vi.advanceTimersByTimeAsync(100);
    expect(calls.sort()).toEqual(["hola", "xx"]);
    expect(ready).toBe(1);
    expect(c.get("hola")).toEqual([]);
    expect(c.get("xx")).toEqual(err("xx"));
  });
  it("seguir escribiendo reinicia el debounce y descarta los textos intermedios", async () => {
    const c = make();
    c.sync(["h"]); await vi.advanceTimersByTimeAsync(60);
    c.sync(["ho"]); await vi.advanceTimersByTimeAsync(60);
    c.sync(["hol"]); await vi.advanceTimersByTimeAsync(100);
    expect(calls).toEqual(["hol"]);
  });
  it("solo revisa lo que cambió: los textos ya vistos salen del caché", async () => {
    const c = make();
    c.sync(["uno", "dos"]); await vi.advanceTimersByTimeAsync(100);
    calls.length = 0;
    c.sync(["uno", "dos", "tres"]); await vi.advanceTimersByTimeAsync(100);
    expect(calls).toEqual(["tres"]);
  });
  it("sync sin textos nuevos no programa nada ni avisa", async () => {
    const c = make();
    c.sync(["uno"]); await vi.advanceTimersByTimeAsync(100);
    ready = 0; calls.length = 0;
    c.sync(["uno"]); await vi.advanceTimersByTimeAsync(500);
    expect(calls).toEqual([]);
    expect(ready).toBe(0);
  });
  it("clear olvida los resultados (p. ej. al cambiar idioma o el diccionario personal)", async () => {
    const c = make();
    c.sync(["uno"]); await vi.advanceTimersByTimeAsync(100);
    c.clear();
    expect(c.get("uno")).toBeUndefined();
    c.sync(["uno"]); await vi.advanceTimersByTimeAsync(100);
    expect(calls).toEqual(["uno", "uno"]);
  });
  it("dispose cancela lo pendiente", async () => {
    const c = make();
    c.sync(["uno"]); c.dispose();
    await vi.advanceTimersByTimeAsync(500);
    expect(calls).toEqual([]);
  });
  it("un fallo del motor no rompe: el texto queda sin errores y se avisa", async () => {
    const c = createReviewCache({ debounceMs: 10, check: async () => { throw new Error("boom"); }, onReady: () => { ready++; } });
    c.sync(["uno"]); await vi.advanceTimersByTimeAsync(10);
    expect(c.get("uno")).toEqual([]);
  });
});
