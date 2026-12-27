import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { parseCodeViewSettings } from "./codeViewSettings";

const KEY = "vnote:codeEditor";
const DEFAULTS = { fontSize: 13, wrap: false, indent: { kind: "space", size: 2 }, boundaries: true };
/** Como al abrir la app: el módulo lee lo guardado al cargarse. */
const load = async () => { vi.resetModules(); return (await import("./codeViewSettings")).useCodeViewSettings; };

afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

describe("ajustes de la vista de código (RF-54)", () => {
  it("sin nada guardado, o con datos dañados, usa los valores por defecto", () => {
    for (const raw of [null, "", "{", "null", "[]", "3", '{"fontSize":99,"wrap":"sí","indent":{"kind":"x","size":3},"boundaries":0}', '{"indent":null}']) expect(parseCodeViewSettings(raw)).toEqual(DEFAULTS);
  });
  it("un campo inválido no arrastra a los demás", () => {
    expect(parseCodeViewSettings('{"fontSize":18,"wrap":true,"indent":{"kind":"tab","size":"4"},"boundaries":false,"otro":1}')).toEqual({ fontSize: 18, wrap: true, indent: { kind: "tab", size: 2 }, boundaries: false });
  });
  it("un cambio parcial llega a todos los componentes y se recuerda al volver a abrir", async () => {
    const useSettings = await load();
    const [a, b] = [renderHook(() => useSettings()), renderHook(() => useSettings())];
    act(() => a.result.current[1]({ fontSize: 16 }));
    act(() => b.result.current[1]({ indent: { kind: "tab", size: 4 } }));
    const expected = { ...DEFAULTS, fontSize: 16, indent: { kind: "tab", size: 4 } };
    expect(a.result.current[0]).toEqual(expected);
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual(expected);
    const useAgain = await load();
    expect(renderHook(() => useAgain()).result.current[0]).toEqual(expected);
  });
  it("sin almacenamiento sigue funcionando en la sesión", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("bloqueado"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("bloqueado"); });
    const useSettings = await load();
    const { result } = renderHook(() => useSettings());
    expect(result.current[0]).toEqual(DEFAULTS);
    act(() => result.current[1]({ wrap: true }));
    expect(result.current[0].wrap).toBe(true);
  });
});
