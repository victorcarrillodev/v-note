import { describe, it, expect } from "vitest";
import { WELCOME_VIDEOS, nextVideoIndex, pickRandomStartIndex, resolveWelcomeVideos } from "./welcomeVideos";

describe("welcomeVideos", () => {
  it("expone los 5 videos empaquetados en orden con URLs mp4, webm y poster webp", () => {
    expect(WELCOME_VIDEOS).toHaveLength(5);
    expect(WELCOME_VIDEOS.map((v) => v.id)).toEqual([
      "bauhaus-codigo",
      "pop-diagramas",
      "memphis-estudio",
      "chevron-datos",
      "material-temas",
    ]);
    for (const v of WELCOME_VIDEOS) {
      expect(v.mp4Url).toContain(".mp4");
      expect(v.webmUrl).toContain(".webm");
      expect(v.posterUrl).toContain("-poster.webp");
    }
  });

  it("resolveWelcomeVideos normaliza rutas con barra invertida de Windows (\\)", () => {
    const winMap: Record<string, string> = {
      ".\\videos\\welcome-1-bauhaus-codigo.mp4": "/assets/v1.mp4",
      ".\\videos\\welcome-1-bauhaus-codigo.webm": "/assets/v1.webm",
      ".\\videos\\welcome-1-bauhaus-codigo-poster.webp": "/assets/v1.webp",
      "videos\\welcome-2-pop-diagramas.mp4": "/assets/v2.mp4",
      "videos\\welcome-2-pop-diagramas.webm": "/assets/v2.webm",
      "videos\\welcome-2-pop-diagramas-poster.webp": "/assets/v2.webp",
      "./videos/welcome-3-memphis-estudio.mp4": "/assets/v3.mp4",
      "./videos/welcome-3-memphis-estudio.webm": "/assets/v3.webm",
      "./videos/welcome-3-memphis-estudio-poster.webp": "/assets/v3.webp",
      ".\\videos\\welcome-4-chevron-datos.mp4": "/assets/v4.mp4",
      ".\\videos\\welcome-4-chevron-datos.webm": "/assets/v4.webm",
      ".\\videos\\welcome-4-chevron-datos-poster.webp": "/assets/v4.webp",
      "videos\\welcome-5-material-temas.mp4": "/assets/v5.mp4",
      "videos\\welcome-5-material-temas.webm": "/assets/v5.webm",
      "videos\\welcome-5-material-temas-poster.webp": "/assets/v5.webp",
    };
    const resolved = resolveWelcomeVideos(winMap);
    expect(resolved[0]).toMatchObject({ mp4Url: "/assets/v1.mp4", webmUrl: "/assets/v1.webm", posterUrl: "/assets/v1.webp" });
    expect(resolved[3]).toMatchObject({ mp4Url: "/assets/v4.mp4", webmUrl: "/assets/v4.webm", posterUrl: "/assets/v4.webp" });
    expect(resolved[4]).toMatchObject({ mp4Url: "/assets/v5.mp4", webmUrl: "/assets/v5.webm", posterUrl: "/assets/v5.webp" });
  });

  it("pickRandomStartIndex selecciona uniformemente entre 0..4 y acota extremos", () => {
    expect(pickRandomStartIndex(5, () => 0)).toBe(0);
    expect(pickRandomStartIndex(5, () => 0.21)).toBe(1);
    expect(pickRandomStartIndex(5, () => 0.41)).toBe(2);
    expect(pickRandomStartIndex(5, () => 0.61)).toBe(3);
    expect(pickRandomStartIndex(5, () => 0.99)).toBe(4);
    expect(pickRandomStartIndex(5, () => 1)).toBe(4);
    expect(pickRandomStartIndex(5, () => -0.5)).toBe(0);
    expect(pickRandomStartIndex(1, () => 0.9)).toBe(0);
  });

  it("nextVideoIndex recorre los 5 videos en secuencia circular", () => {
    expect(nextVideoIndex(0, 5)).toBe(1);
    expect(nextVideoIndex(1, 5)).toBe(2);
    expect(nextVideoIndex(2, 5)).toBe(3);
    expect(nextVideoIndex(3, 5)).toBe(4);
    expect(nextVideoIndex(4, 5)).toBe(0);
  });
});
