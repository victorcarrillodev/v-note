import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { WELCOME_VIDEOS, nextVideoIndex, pickRandomStartIndex } from "./welcomeVideos";

const FALLBACK_SLIDE_MS = 6000;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

function tryPlay(el: HTMLVideoElement): void {
  // WebView2 (Windows) exige `muted` como propiedad DOM antes de `play()` para permitir autoplay silencioso.
  el.defaultMuted = true;
  el.muted = true;
  if (typeof el.play === "function") {
    void Promise.resolve(el.play()).catch(() => {});
  }
}

export interface WelcomePreviewProps {
  /** Generador aleatorio opcional (útil para pruebas deterministas). */
  random?: () => number;
}

/**
 * Fondo de video a sangre completa para la mitad izquierda de la pantalla de bienvenida.
 * Al abrir elige aleatoriamente uno de los 5 videos dinámicos y los reproduce uno tras otro de forma continua.
 * Prioriza MP4 (H.264 +faststart, decodificación por hardware más rápida) con respaldo WebM (VP9),
 * póster inmediato y respaldo visual si el entorno carece de códecs de video.
 */
export function WelcomePreview({ random }: WelcomePreviewProps = {}) {
  const { t } = useTranslation();
  const [activeIndex, setActiveIndex] = useState<number>(() =>
    pickRandomStartIndex(WELCOME_VIDEOS.length, random),
  );
  const [failedIds, setFailedIds] = useState<Record<string, true>>({});
  const reduced = prefersReducedMotion();
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const current = WELCOME_VIDEOS[activeIndex] ?? WELCOME_VIDEOS[0]!;
  const usePosterFallback = Boolean(failedIds[current.id]);

  const advanceTo = (nextIdx: number) => {
    const target = WELCOME_VIDEOS[nextIdx];
    if (target) {
      setFailedIds((prev) => {
        if (!prev[target.id]) return prev;
        const next = { ...prev };
        delete next[target.id];
        return next;
      });
    }
    setActiveIndex(nextIdx);
  };

  useEffect(() => {
    if (reduced) return;
    if (usePosterFallback) {
      const id = window.setTimeout(() => {
        setActiveIndex((prev) => nextVideoIndex(prev, WELCOME_VIDEOS.length));
      }, FALLBACK_SLIDE_MS);
      return () => window.clearTimeout(id);
    }
    const el = videoRef.current;
    if (el) tryPlay(el);
  }, [activeIndex, reduced, usePosterFallback]);

  useEffect(() => {
    const next = WELCOME_VIDEOS[nextVideoIndex(activeIndex, WELCOME_VIDEOS.length)];
    if (next?.posterUrl && typeof Image !== "undefined") {
      const preloadImg = new Image();
      preloadImg.src = next.posterUrl;
    }
  }, [activeIndex]);

  const handleEnded = () => {
    advanceTo(nextVideoIndex(activeIndex, WELCOME_VIDEOS.length));
  };

  const handleVideoError = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    // MEDIA_ERR_ABORTED (1) puede dispararse al cambiar rápido de clip; no debe marcar el video como roto.
    if (e.currentTarget.error?.code === 1) return;
    setFailedIds((prev) => (prev[current.id] ? prev : { ...prev, [current.id]: true }));
  };

  const handleSourceError = () => {
    setFailedIds((prev) => (prev[current.id] ? prev : { ...prev, [current.id]: true }));
  };

  return (
    <div className="relative h-72 w-full overflow-hidden bg-[var(--c-raised)] lg:sticky lg:top-0 lg:h-screen lg:min-h-screen">
      {/* Video limpio a sangre completa (arriba, abajo e izquierda sin márgenes ni barra inferior) */}
      {usePosterFallback ? (
        <img
          src={current.posterUrl}
          alt={t(current.titleKey)}
          data-welcome-fallback={current.id}
          draggable={false}
          className="absolute inset-0 block h-full w-full select-none object-cover"
        />
      ) : (
        <>
          {current.posterUrl && (
            <img
              src={current.posterUrl}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="pointer-events-none absolute inset-0 block h-full w-full select-none object-cover"
            />
          )}
          <video
            ref={videoRef}
            key={current.id}
            data-welcome-video={current.id}
            autoPlay={!reduced}
            muted
            playsInline
            preload="auto"
            {...(current.posterUrl ? { poster: current.posterUrl } : {})}
            aria-label={t(current.titleKey)}
            onCanPlay={(e) => {
              if (!reduced && e.currentTarget.paused) tryPlay(e.currentTarget);
            }}
            onEnded={handleEnded}
            onError={handleVideoError}
            className="absolute inset-0 block h-full w-full object-cover"
          >
            <source src={current.mp4Url} type="video/mp4" />
            <source src={current.webmUrl} type="video/webm" onError={handleSourceError} />
          </video>
        </>
      )}
    </div>
  );
}
