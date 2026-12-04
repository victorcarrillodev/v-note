// T-200 (prueba primero): adaptador de llavero sobre los comandos nativos. La integración real corre en el e2e de escritorio.
import { describe, it, expect } from "vitest";
import { TauriKeychain } from "./tauriKeychain";
import type { Invoke } from "../databases/tauriSqlStore";

function fake(handler: (cmd: string, args: any) => unknown) {
  const calls: { cmd: string; args: unknown }[] = [];
  const invoke: Invoke = async (cmd, args) => { calls.push({ cmd, args }); return handler(cmd, args); };
  return { calls, invoke };
}

describe("TauriKeychain", () => {
  it("get/set/delete usan el servicio de la aplicación y la cuenta indicada", async () => {
    const { calls, invoke } = fake((cmd) => (cmd === "keychain_get" ? "ghp_x" : null));
    const k = new TauriKeychain(invoke, "dev.vnote.app");
    expect(await k.get("github-token:a")).toBe("ghp_x");
    await k.set("github-token:a", "ghp_y");
    await k.delete("github-token:a");
    expect(calls).toEqual([
      { cmd: "keychain_get", args: { service: "dev.vnote.app", account: "github-token:a" } },
      { cmd: "keychain_set", args: { service: "dev.vnote.app", account: "github-token:a", secret: "ghp_y" } },
      { cmd: "keychain_delete", args: { service: "dev.vnote.app", account: "github-token:a" } },
    ]);
  });
  it("si no existe devuelve null", async () => {
    expect(await new TauriKeychain(fake(() => null).invoke, "s").get("a")).toBeNull();
  });
  it("un error del lado nativo se propaga como Error (para que el almacén de token use el respaldo en memoria)", async () => {
    const k = new TauriKeychain(fake(() => { throw "No hay servicio de llavero"; }).invoke, "s");
    await expect(k.get("a")).rejects.toThrow("No hay servicio de llavero");
  });

  it("caché write-through: una sola llamada nativa keychain_get por account mientras no cambia", async () => {
    const { calls, invoke } = fake((cmd) => (cmd === "keychain_get" ? "s1" : null));
    const k = new TauriKeychain(invoke, "svc");
    expect(await k.get("a")).toBe("s1");
    expect(await k.get("a")).toBe("s1");
    expect(await k.get("a")).toBe("s1");
    expect(calls.filter((c) => c.cmd === "keychain_get")).toHaveLength(1);
  });

  it("una cuenta ausente (null) se cachea como ausente hasta que se hace set", async () => {
    const { calls, invoke } = fake(() => null);
    const k = new TauriKeychain(invoke, "svc");
    expect(await k.get("a")).toBeNull();
    expect(await k.get("a")).toBeNull();
    expect(calls.filter((c) => c.cmd === "keychain_get")).toHaveLength(1);
    await k.set("a", "x");
    expect(await k.get("a")).toBe("x");
  });

  it("set actualiza caché, sirve get sin nativo y no re-escribe si el valor es idéntico", async () => {
    const { calls, invoke } = fake(() => null);
    const k = new TauriKeychain(invoke, "svc");
    await k.set("a", "x");
    await k.set("a", "x"); // no-op: ya persistido idéntico
    expect(calls.filter((c) => c.cmd === "keychain_set")).toHaveLength(1);
    expect(await k.get("a")).toBe("x");
    expect(calls.filter((c) => c.cmd === "keychain_get")).toHaveLength(0);
  });

  it("set tras get sirve el nuevo valor; delete invalida caché y vuelve a leer nativo", async () => {
    const store = new Map<string, string>();
    const { calls, invoke } = fake((cmd, args) => {
      const a = (args as { account: string }).account;
      if (cmd === "keychain_set") { store.set(a, (args as { secret: string }).secret); return null; }
      if (cmd === "keychain_get") return store.get(a) ?? null;
      if (cmd === "keychain_delete") { store.delete(a); return null; }
      return null;
    });
    const k = new TauriKeychain(invoke, "svc");
    await k.set("a", "x");
    expect(await k.get("a")).toBe("x");
    await k.delete("a");
    expect(await k.get("a")).toBeNull();
    expect(calls.filter((c) => c.cmd === "keychain_get")).toHaveLength(1);
  });

  it("un error nativo NO se cachea: se propaga y el siguiente acceso reintenta", async () => {
    let fail = true;
    const { calls, invoke } = fake((cmd) => { if (fail) throw "sin llavero"; return cmd === "keychain_get" ? "ok" : null; });
    const k = new TauriKeychain(invoke, "svc");
    await expect(k.get("a")).rejects.toThrow("sin llavero");
    fail = false;
    expect(await k.get("a")).toBe("ok");
    expect(calls.filter((c) => c.cmd === "keychain_get")).toHaveLength(2);
  });

  it("set fallido no envenena la caché", async () => {
    let fail = true;
    const { invoke } = fake((cmd) => { if (cmd === "keychain_set" && fail) throw "no se puede escribir"; return null; });
    const k = new TauriKeychain(invoke, "svc");
    await expect(k.set("a", "x")).rejects.toThrow("no se puede escribir");
    fail = false;
    await k.set("a", "x");
    expect(await k.get("a")).toBe("x");
  });

  it("clearCache obliga a releer nativo", async () => {
    const { calls, invoke } = fake((cmd) => (cmd === "keychain_get" ? "v" : null));
    const k = new TauriKeychain(invoke, "svc");
    expect(await k.get("a")).toBe("v");
    k.clearCache();
    expect(await k.get("a")).toBe("v");
    expect(calls.filter((c) => c.cmd === "keychain_get")).toHaveLength(2);
  });
  it("un get lento en vuelo no pisa en caché el valor que un set posterior dejó", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const { invoke } = fake(async (cmd) => { if (cmd === "keychain_get") { await gate; return "viejo"; } return null; });
    const k = new TauriKeychain(invoke, "svc");
    const slow = k.get("a");
    await k.set("a", "nuevo");
    release();
    await slow;
    expect(await k.get("a")).toBe("nuevo");
  });
  it("clearCache invalida también un get en vuelo de una cuenta aún no cacheada", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let n = 0;
    const { calls, invoke } = fake(async (cmd) => { if (cmd === "keychain_get") { n++; if (n === 1) { await gate; return "viejo"; } return "nuevo"; } return null; });
    const k = new TauriKeychain(invoke, "svc");
    const slow = k.get("a");
    k.clearCache();
    release();
    expect(await slow).toBe("viejo");
    expect(await k.get("a")).toBe("nuevo");
    expect(calls.filter((c) => c.cmd === "keychain_get")).toHaveLength(2);
  });
});
