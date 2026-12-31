import { describe, it, expect, vi, afterEach } from "vitest";
import { act, fireEvent } from "@testing-library/react";
import { renderWithI18n } from "../testSupport/renderWithI18n";
import { WelcomePreview } from "./WelcomePreview";

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("WelcomePreview", () => {
  it("arranca aleatoriamente según el generador, encadena los 5 videos en secuencia y no superpone barra inferior", async () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const { container } = await renderWithI18n(<WelcomePreview random={() => 0.45} />);

    // Sin barra/talón flotante encima del video
    expect(container.querySelectorAll("button")).toHaveLength(0);

    // 0.45 * 5 -> índice 2 (memphis-estudio)
    const expectedOrder = [
      "memphis-estudio",
      "chevron-datos",
      "material-temas",
      "bauhaus-codigo",
      "pop-diagramas",
    ] as const;

    for (const id of expectedOrder) {
      const video = container.querySelector("video") as HTMLVideoElement;
      expect(video).not.toBeNull();
      expect(video.dataset.welcomeVideo).toBe(id);
      expect(video.loop).toBe(false);
      expect(video.muted).toBe(true);
      expect(video.defaultMuted).toBe(true);
      expect(video.getAttribute("poster")).toContain("-poster.webp");
      fireEvent.ended(video);
    }
    expect(playSpy).toHaveBeenCalled();
  });

  it("WebView2: prioriza MP4 (H.264 +faststart) con respaldo WebM (VP9) y reintenta play() en canplay si estaba pausado", async () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const { container } = await renderWithI18n(<WelcomePreview random={() => 0} />);
    const video = container.querySelector("video") as HTMLVideoElement;
    const sources = [...video.querySelectorAll("source")].map((s) => s.getAttribute("type"));
    expect(sources).toEqual(["video/mp4", "video/webm"]);

    playSpy.mockClear();
    Object.defineProperty(video, "paused", { configurable: true, value: true });
    fireEvent.canPlay(video);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(video.muted).toBe(true);
    expect(video.defaultMuted).toBe(true);
  });

  it("Windows sin códecs (N/KN): ante error de decodificación muestra el póster y avanza automáticamente al siguiente clip", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const { container } = await renderWithI18n(<WelcomePreview random={() => 0} />);
    vi.useFakeTimers();

    const sources = container.querySelectorAll("source");
    const lastSource = sources[sources.length - 1]!;
    fireEvent.error(lastSource);

    const img = container.querySelector("img[data-welcome-fallback='bauhaus-codigo']");
    expect(img).not.toBeNull();
    expect(img?.getAttribute("src")).toContain("-poster.webp");

    act(() => {
      vi.advanceTimersByTime(6000);
    });
    expect(container.querySelector("video")?.getAttribute("data-welcome-video")).toBe("pop-diagramas");
  });

  it("Windows con efectos de animación desactivados (prefers-reduced-motion): no dispara play() y mantiene el póster visible", async () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as unknown as typeof window.matchMedia;
    try {
      const { container } = await renderWithI18n(<WelcomePreview random={() => 0} />);
      const video = container.querySelector("video") as HTMLVideoElement;
      expect(video.autoplay).toBe(false);
      expect(video.getAttribute("poster")).toContain("-poster.webp");
      expect(playSpy).not.toHaveBeenCalled();
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });
});
