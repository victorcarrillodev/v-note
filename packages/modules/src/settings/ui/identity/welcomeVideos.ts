import type { IconName } from "@vnote/shared/design";
import bauhausMp4 from "./videos/welcome-1-bauhaus-codigo.mp4?url";
import bauhausWebm from "./videos/welcome-1-bauhaus-codigo.webm?url";
import bauhausPoster from "./videos/welcome-1-bauhaus-codigo-poster.webp?url";
import popMp4 from "./videos/welcome-2-pop-diagramas.mp4?url";
import popWebm from "./videos/welcome-2-pop-diagramas.webm?url";
import popPoster from "./videos/welcome-2-pop-diagramas-poster.webp?url";
import memphisMp4 from "./videos/welcome-3-memphis-estudio.mp4?url";
import memphisWebm from "./videos/welcome-3-memphis-estudio.webm?url";
import memphisPoster from "./videos/welcome-3-memphis-estudio-poster.webp?url";
import chevronMp4 from "./videos/welcome-4-chevron-datos.mp4?url";
import chevronWebm from "./videos/welcome-4-chevron-datos.webm?url";
import chevronPoster from "./videos/welcome-4-chevron-datos-poster.webp?url";
import materialMp4 from "./videos/welcome-5-material-temas.mp4?url";
import materialWebm from "./videos/welcome-5-material-temas.webm?url";
import materialPoster from "./videos/welcome-5-material-temas-poster.webp?url";

const MEDIA_FILES: Record<string, string> = {
  "./videos/welcome-1-bauhaus-codigo.mp4": bauhausMp4,
  "./videos/welcome-1-bauhaus-codigo.webm": bauhausWebm,
  "./videos/welcome-1-bauhaus-codigo-poster.webp": bauhausPoster,
  "./videos/welcome-2-pop-diagramas.mp4": popMp4,
  "./videos/welcome-2-pop-diagramas.webm": popWebm,
  "./videos/welcome-2-pop-diagramas-poster.webp": popPoster,
  "./videos/welcome-3-memphis-estudio.mp4": memphisMp4,
  "./videos/welcome-3-memphis-estudio.webm": memphisWebm,
  "./videos/welcome-3-memphis-estudio-poster.webp": memphisPoster,
  "./videos/welcome-4-chevron-datos.mp4": chevronMp4,
  "./videos/welcome-4-chevron-datos.webm": chevronWebm,
  "./videos/welcome-4-chevron-datos-poster.webp": chevronPoster,
  "./videos/welcome-5-material-temas.mp4": materialMp4,
  "./videos/welcome-5-material-temas.webm": materialWebm,
  "./videos/welcome-5-material-temas-poster.webp": materialPoster,
};

export interface WelcomeVideoItem {
  id: string;
  icon: IconName;
  titleKey: string;
  descKey: string;
  mp4Url: string;
  webmUrl: string;
  posterUrl: string;
}

const CLIP_SPECS: readonly { id: string; fileStem: string; icon: IconName; titleKey: string; descKey: string }[] = [
  {
    id: "bauhaus-codigo",
    fileStem: "welcome-1-bauhaus-codigo",
    icon: "code",
    titleKey: "welcome.clip1Title",
    descKey: "welcome.clip1Desc",
  },
  {
    id: "pop-diagramas",
    fileStem: "welcome-2-pop-diagramas",
    icon: "graph",
    titleKey: "welcome.clip2Title",
    descKey: "welcome.clip2Desc",
  },
  {
    id: "memphis-estudio",
    fileStem: "welcome-3-memphis-estudio",
    icon: "board",
    titleKey: "welcome.clip3Title",
    descKey: "welcome.clip3Desc",
  },
  {
    id: "chevron-datos",
    fileStem: "welcome-4-chevron-datos",
    icon: "database",
    titleKey: "welcome.clip4Title",
    descKey: "welcome.clip4Desc",
  },
  {
    id: "material-temas",
    fileStem: "welcome-5-material-temas",
    icon: "palette",
    titleKey: "welcome.clip5Title",
    descKey: "welcome.clip5Desc",
  },
];

/** Normaliza rutas con `\` (Windows) o `/` para resolver activos empaquetados sin depender del SO. */
export function resolveWelcomeVideos(files: Record<string, string>): readonly WelcomeVideoItem[] {
  const normalized = new Map<string, string>();
  for (const [rawKey, url] of Object.entries(files)) {
    const clean = rawKey.replace(/\\/g, "/").replace(/^\.\//, "");
    normalized.set(clean, url);
  }
  const urlOf = (fileName: string) => normalized.get(`videos/${fileName}`) ?? "";

  return CLIP_SPECS.map((spec) => ({
    id: spec.id,
    icon: spec.icon,
    titleKey: spec.titleKey,
    descKey: spec.descKey,
    mp4Url: urlOf(`${spec.fileStem}.mp4`),
    webmUrl: urlOf(`${spec.fileStem}.webm`),
    posterUrl: urlOf(`${spec.fileStem}-poster.webp`),
  }));
}

/** Los 5 videos dinámicos HD (30 s c/u) empaquetados explícitamente (sin depender de glob ni red). */
export const WELCOME_VIDEOS: readonly WelcomeVideoItem[] = resolveWelcomeVideos(MEDIA_FILES);

/** Elige un índice inicial aleatorio dentro de `[0, count - 1]`. */
export function pickRandomStartIndex(count: number, random: () => number = Math.random): number {
  if (count <= 1) return 0;
  const r = random();
  if (!Number.isFinite(r) || r <= 0) return 0;
  if (r >= 1) return count - 1;
  return Math.floor(r * count);
}

/** Avanza de forma secuencial al siguiente video y vuelve al primero al terminar la lista. */
export function nextVideoIndex(current: number, count: number): number {
  if (count <= 1) return 0;
  return ((current % count) + count + 1) % count;
}
