// T-003 (spec 010): sin ajuste no hay red; con ajuste se rellenan los datos; todo fallo cae al modo manual.
import { describe, it, expect, vi } from "vitest";
import { resolvePreview } from "./resolvePreview";
import type { LinkFetcher } from "../ports/linkFetcher";

const HTML = `<meta property="og:title" content="Título"><meta property="og:description" content="Desc"><meta property="og:image" content="https://example.com/i.png">`;
const fetcher = (over: Partial<LinkFetcher> = {}): LinkFetcher => ({
  fetchPage: vi.fn(async () => ({ html: HTML, finalUrl: "https://example.com/" })),
  fetchImage: vi.fn(async () => ({ bytes: new Uint8Array([1]), mime: "image/png" })),
  ...over,
});
const on = { fetchPreview: true }, off = { fetchPreview: false };
const URL_ = "https://example.com/";

describe("resolvePreview", () => {
  it("con el ajuste apagado no toca la red", async () => {
    const f = fetcher();
    expect(await resolvePreview(URL_, off, f)).toEqual({ url: URL_, title: "", description: "", image: "" });
    expect(f.fetchPage).not.toHaveBeenCalled();
  });
  it("no consulta URL que no sean públicas ni sin fetcher (web)", async () => {
    const f = fetcher();
    expect((await resolvePreview("https://192.168.0.1/", on, f)).title).toBe("");
    expect((await resolvePreview(URL_, on, null)).title).toBe("");
    expect(f.fetchPage).not.toHaveBeenCalled();
  });
  it("con el ajuste encendido llena título, descripción e imagen guardada", async () => {
    const save = vi.fn(async () => "hash1");
    expect(await resolvePreview(URL_, on, fetcher(), save)).toEqual({ url: URL_, title: "Título", description: "Desc", image: "hash1" });
    expect(save).toHaveBeenCalledWith(new Uint8Array([1]), "image/png");
  });
  it("sin guardador de imágenes no descarga la imagen", async () => {
    const f = fetcher();
    expect((await resolvePreview(URL_, on, f)).image).toBe("");
    expect(f.fetchImage).not.toHaveBeenCalled();
  });
  it("si la página o la imagen fallan conserva lo que haya", async () => {
    expect((await resolvePreview(URL_, on, fetcher({ fetchPage: async () => null }))).title).toBe("");
    expect((await resolvePreview(URL_, on, fetcher({ fetchPage: async () => { throw new Error("x"); } }))).title).toBe("");
    const r = await resolvePreview(URL_, on, fetcher({ fetchImage: async () => { throw new Error("x"); } }), async () => "h");
    expect(r).toMatchObject({ title: "Título", image: "" });
    const r2 = await resolvePreview(URL_, on, fetcher(), async () => { throw new Error("disco"); });
    expect(r2).toMatchObject({ title: "Título", image: "" });
  });
});
