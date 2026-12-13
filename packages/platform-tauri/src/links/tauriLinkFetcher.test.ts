// T-004 (spec 010): el adaptador nativo decodifica la respuesta y convierte cualquier error en `null`.
import { describe, it, expect, vi } from "vitest";
import { TauriLinkFetcher } from "./tauriLinkFetcher";

const b64 = (s: string) => btoa(s);

describe("TauriLinkFetcher", () => {
  it("lee una página en UTF-8 con su URL final", async () => {
    const invoke = vi.fn(async () => ({ finalUrl: "https://e.com/x", contentType: "text/html", body: b64("<title>hola</title>") }));
    expect(await new TauriLinkFetcher(invoke as never).fetchPage("https://e.com/")).toEqual({ html: "<title>hola</title>", finalUrl: "https://e.com/x" });
    expect(invoke).toHaveBeenCalledWith("link_fetch", { url: "https://e.com/", image: false });
  });
  it("lee una imagen con su tipo", async () => {
    const invoke = async () => ({ finalUrl: "u", contentType: "image/png", body: b64("\x01\x02") });
    expect(await new TauriLinkFetcher(invoke as never).fetchImage("https://e.com/i.png")).toEqual({ bytes: new Uint8Array([1, 2]), mime: "image/png" });
  });
  it("un error nativo da null", async () => {
    const f = new TauriLinkFetcher((async () => { throw "https requerido"; }) as never);
    expect(await f.fetchPage("http://e.com")).toBeNull();
    expect(await f.fetchImage("http://e.com")).toBeNull();
  });
});
