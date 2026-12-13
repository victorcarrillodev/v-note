// T-001/T-002 (spec 010): formas, URL públicas, embeds y metadatos.
import { describe, it, expect } from "vitest";
import { parseLinkForm } from "./linkForm";
import { isPublicHttps } from "./publicUrl";
import { embedFor } from "./embed";
import { parseMetadata } from "./metadata";
import { parseLinkSettings, serializeLinkSettings } from "./linkSettings";

describe("parseLinkForm", () => {
  it("acepta las cuatro formas y cae a texto con cualquier otro valor", () => {
    expect(["text", "mention", "card", "embed"].map(parseLinkForm)).toEqual(["text", "mention", "card", "embed"]);
    expect([undefined, "x", 3].map(parseLinkForm)).toEqual(["text", "text", "text"]);
  });
});

describe("isPublicHttps (RF-6)", () => {
  it("admite https público", () => { expect(isPublicHttps("https://example.com/a?b=1")).toBe(true); });
  it.each([
    "http://example.com", "ftp://example.com", "javascript:alert(1)", "https://user:pw@example.com", "https://localhost/x", "https://intranet", "https://nas.local",
    "https://127.0.0.1", "https://10.0.0.5", "https://192.168.1.1", "https://172.16.0.1", "https://172.31.255.255", "https://169.254.169.254", "https://100.64.0.1", "https://0.0.0.0",
    "https://[::1]/", "https://2130706433/", "https://0x7f.0.0.1/", "https://300.1.1.1", "no es url", "",
  ])("rechaza %s", (u) => { expect(isPublicHttps(u)).toBe(false); });
  it("admite IP públicas y rangos vecinos a los privados", () => {
    expect(isPublicHttps("https://8.8.8.8")).toBe(true);
    expect(isPublicHttps("https://172.32.0.1")).toBe(true);
    expect(isPublicHttps("https://100.63.0.1")).toBe(true);
  });
});

describe("embedFor", () => {
  it("YouTube en sus formas, siempre por el dominio sin cookies", () => {
    for (const u of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ", "https://youtube.com/shorts/dQw4w9WgXcQ"])
      expect(embedFor(u)?.src).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  });
  it("Vimeo, Loom, Figma y mapas incrustables", () => {
    expect(embedFor("https://vimeo.com/123456789")?.src).toBe("https://player.vimeo.com/video/123456789");
    expect(embedFor("https://www.loom.com/share/0123456789abcdef0123")?.src).toBe("https://www.loom.com/embed/0123456789abcdef0123");
    expect(embedFor("https://www.figma.com/design/abc/Nombre")?.src).toMatch(/^https:\/\/www\.figma\.com\/embed\?/);
    expect(embedFor("https://www.google.com/maps/embed?pb=!1m18")?.title).toBe("Google Maps");
  });
  it("rechaza sitios fuera de la lista, http y enlaces que no son de un video", () => {
    for (const u of ["https://example.com/watch?v=dQw4w9WgXcQ", "http://youtu.be/dQw4w9WgXcQ", "https://www.youtube.com/", "https://www.google.com/maps/place/x", "https://evil.com/?u=https://youtu.be/dQw4w9WgXcQ", "no"])
      expect(embedFor(u)).toBeNull();
  });
});

describe("parseMetadata (RF-8)", () => {
  const base = "https://example.com/post/1";
  it("prefiere Open Graph y resuelve la imagen relativa", () => {
    const m = parseMetadata(`<head><title>Otro</title><meta property="og:title" content="Hola &amp; adiós"><meta property="og:description" content="Una &#233;poca"><meta property="og:image" content="/img/a.png"><meta property="og:site_name" content="Ejemplo"></head>`, base);
    expect(m).toEqual({ title: "Hola & adiós", description: "Una época", imageUrl: "https://example.com/img/a.png", siteName: "Ejemplo" });
  });
  it("cae a Twitter, description y <title>", () => {
    expect(parseMetadata(`<title> Solo\n título </title><meta name="description" content="d">`, base)).toMatchObject({ title: "Solo título", description: "d" });
    expect(parseMetadata(`<meta name="twitter:title" content="T"><meta name="twitter:image" content="https://cdn.example.com/x.jpg">`, base)).toMatchObject({ title: "T", imageUrl: "https://cdn.example.com/x.jpg" });
  });
  it("devuelve texto plano: las etiquetas no sobreviven", () => {
    expect(parseMetadata(`<meta property="og:title" content="<img src=x onerror=alert(1)>Hola">`, base).title).toBe("Hola");
  });
  it("descarta imágenes http o de hosts privados", () => {
    expect(parseMetadata(`<meta property="og:image" content="http://example.com/a.png">`, base).imageUrl).toBe("");
    expect(parseMetadata(`<meta property="og:image" content="https://192.168.0.1/a.png">`, base).imageUrl).toBe("");
  });
  it("recorta textos largos y tolera HTML vacío", () => {
    expect(parseMetadata(`<meta property="og:title" content="${"a".repeat(500)}">`, base).title).toHaveLength(200);
    expect(parseMetadata("", base)).toEqual({ title: "", description: "", imageUrl: "", siteName: "" });
  });
});

describe("linkSettings (RF-5)", () => {
  it("apagado por defecto y ante datos dañados", () => {
    for (const raw of [null, "", "{", "null", '{"fetchPreview":"yes"}']) expect(parseLinkSettings(raw).fetchPreview).toBe(false);
  });
  it("va y viene", () => { expect(parseLinkSettings(serializeLinkSettings({ fetchPreview: true }))).toEqual({ fetchPreview: true }); });
});

import { loneUrl, hostOf } from "./publicUrl";
describe("loneUrl / hostOf", () => {
  it("solo acepta una URL http(s) sola", () => {
    expect(loneUrl("  https://example.com/a?b=1 \n")).toBe("https://example.com/a?b=1");
    expect(loneUrl("http://example.com")).toBe("http://example.com/");
    for (const t of ["", "hola mundo", "https://a.com y más", "ftp://a.com", "javascript:alert(1)", "example.com", "https://a.com\nhttps://b.com"]) expect(loneUrl(t)).toBeNull();
  });
  it("hostOf quita www", () => { expect(hostOf("https://www.example.com/x")).toBe("example.com"); expect(hostOf("raro")).toBe("raro"); });
});
