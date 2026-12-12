import type { Misspelling } from "./checkText";

export interface ReviewCacheOptions {
  check: (text: string) => Promise<Misspelling[]>;
  onReady: () => void;
  debounceMs?: number;
}

const MAX_ENTRIES = 2000;

/** Caché de revisiones por texto: solo se revisa lo nuevo, tras un debounce, y se avisa en lote. */
export function createReviewCache({ check, onReady, debounceMs = 300 }: ReviewCacheOptions) {
  const cache = new Map<string, Misspelling[]>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wanted = new Set<string>();
  let epoch = 0; // `clear` invalida las respuestas que aún venían en camino
  let disposed = false;

  const run = async (texts: string[]) => {
    const mine = epoch;
    const results = await Promise.all(texts.map((t) => check(t).catch((): Misspelling[] => [])));
    if (disposed || mine !== epoch) return;
    texts.forEach((t, i) => cache.set(t, results[i]!));
    if (cache.size > MAX_ENTRIES) for (const k of cache.keys()) if (!wanted.has(k)) cache.delete(k);
    onReady();
  };

  return {
    get: (text: string) => cache.get(text),
    /** Declara los textos que se ven ahora; programa la revisión de los que faltan. */
    sync(texts: Iterable<string>): void {
      wanted = new Set(texts);
      const missing = [...wanted].filter((t) => !cache.has(t));
      clearTimeout(timer);
      timer = undefined;
      if (missing.length === 0) return;
      timer = setTimeout(() => { timer = undefined; void run(missing); }, debounceMs);
    },
    clear(): void { epoch++; cache.clear(); },
    dispose(): void { disposed = true; clearTimeout(timer); },
  };
}
