import {
  noopGrammarEngine,
  type ExternalGrammarFinding,
  type GrammarCheckRequest,
  type GrammarEngine,
  type Language,
  type SpellEngine,
} from "@vnote/modules/spellcheck";

// Protocolo mínimo sobre un MessagePort (Worker, MessageChannel…): cada petición lleva un id.
export interface PortLike { postMessage(m: unknown): void; onmessage: ((e: MessageEvent) => void) | null }

type Request =
  | { id: number; op: "load"; lang: Language }
  | { id: number; op: "check"; lang: Language; words: string[] }
  | { id: number; op: "suggest"; lang: Language; word: string }
  | { id: number; op: "grammar"; req: GrammarCheckRequest };
type Body<T> = T extends unknown ? Omit<T, "id"> : never;
type Reply = { id: number; ok: true; value: unknown } | { id: number; ok: false; error: string };

export function serveSpellEngine(
  engine: SpellEngine,
  port: PortLike,
  grammar: GrammarEngine = noopGrammarEngine,
): void {
  port.onmessage = async ({ data }) => {
    const req = data as Request;
    try {
      const value = req.op === "load" ? await engine.load(req.lang)
        : req.op === "check" ? await engine.check(req.lang, req.words)
        : req.op === "grammar" ? await grammar.check(req.req)
        : await engine.suggest(req.lang, req.word);
      port.postMessage({ id: req.id, ok: true, value } satisfies Reply);
    } catch (e) {
      port.postMessage({ id: req.id, ok: false, error: e instanceof Error ? e.message : String(e) } satisfies Reply);
    }
  };
}

export function createRemoteSpellClient(port: PortLike): { engine: SpellEngine; grammar: GrammarEngine } {
  let next = 0;
  const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
  port.onmessage = ({ data }) => {
    const r = data as Reply;
    const p = pending.get(r.id);
    if (!p) return;
    pending.delete(r.id);
    if (r.ok) p.resolve(r.value); else p.reject(new Error(r.error));
  };
  const call = <T>(req: Body<Request>) => new Promise<T>((resolve, reject) => {
    const id = next++;
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
    port.postMessage({ ...req, id });
  });
  return {
    engine: {
      load: (lang) => call<void>({ op: "load", lang }),
      check: (lang, words) => call<boolean[]>({ op: "check", lang, words: [...words] }),
      suggest: (lang, word) => call<string[]>({ op: "suggest", lang, word }),
    },
    grammar: {
      check: (req) => call<ExternalGrammarFinding[]>({ op: "grammar", req }),
    },
  };
}

export function createRemoteSpellEngine(port: PortLike): SpellEngine {
  return createRemoteSpellClient(port).engine;
}
