import type { Misspelling } from "./checkText";

export interface ReviewCacheOptions {
  check: (text: string) => Promise<Misspelling[]>;
  onReady: () => void;
  debounceMs?: number;
}

const MAX_ENTRIES = 2000;

/** Caché de revisiones por texto: solo se revisa lo nuevo, tras un debounce, y se avisa en lote. */
export function createReviewCache({ check, onReady, debounceMs = 300 }: ReviewCacheOptions) {
  const cache = new Map<string, { found: Misspelling[]; epoch: number }>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let wanted = new Set<string>();
  let epoch = 0; // `clear` invalida las respuestas que aún venían en camino
  let disposed = false;

  const run = async (texts: string[]) => {
    const mine = epoch;
    const results = await Promise.all(texts.map((t) => check(t).catch((): Misspelling[] => [])));
    if (disposed || mine !== epoch) return;
    texts.forEach((t, i) => cache.set(t, { found: results[i]!, epoch }));
    if (cache.size > MAX_ENTRIES) for (const k of cache.keys()) if (!wanted.has(k)) cache.delete(k);
    onReady();
  };

  const get = (text: string) => { const e = cache.get(text); return e?.epoch === epoch ? e.found : undefined; };
  return {
    get,
    /** Lo último que se supo del texto, aunque `clear` lo haya dejado viejo: evita que todo parpadee mientras se revisa otra vez. */
    last: (text: string) => cache.get(text)?.found,
    /** Declara los textos que se ven ahora; programa la revisión de los que faltan. */
    sync(texts: Iterable<string>): void {
      wanted = new Set(texts);
      const missing = [...wanted].filter((t) => get(t) === undefined);
      clearTimeout(timer);
      timer = undefined;
      if (missing.length === 0) return;
      timer = setTimeout(() => { timer = undefined; void run(missing); }, debounceMs);
    },
    clear(): void { epoch++; },
    dispose(): void { disposed = true; clearTimeout(timer); },
  };
}
