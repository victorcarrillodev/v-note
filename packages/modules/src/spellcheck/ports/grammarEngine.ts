// Puerto de motor gramatical externo (Harper WASM en worker, LanguageTool Cloud opcional).
import type { Language } from "../domain/languages";
import type { SpellKind } from "../domain/misspelled";

export interface GrammarCheckRequest {
  text: string;
  lang: Language;
  /** Si es false, el adaptador no debe enviar texto fuera del dispositivo (ej. «No enviar a la nube»). */
  allowCloud?: boolean;
  /** Ámbito solicitado por el llamador para evitar llamadas redundantes entre motores locales y en la nube. */
  mode?: "local" | "cloud";
}

export interface ExternalGrammarFinding {
  text: string;
  start: number;
  end: number;
  kind?: SpellKind;
  suggestions?: string[];
  source: "local" | "cloud";
}

export interface GrammarEngine {
  check(req: GrammarCheckRequest): Promise<ExternalGrammarFinding[]>;
}

/** Implementación vacía segura cuando no hay motor gramatical externo configurado. */
export const noopGrammarEngine: GrammarEngine = {
  check: async () => [],
};

/** Combina varios motores gramaticales en paralelo; un fallo individual no afecta a los demás. */
export function createCompositeGrammarEngine(...engines: readonly GrammarEngine[]): GrammarEngine {
  return {
    async check(req) {
      if (engines.length === 0 || !req.text.trim()) return [];
      const lists = await Promise.all(engines.map((e) => e.check(req).catch((): ExternalGrammarFinding[] => [])));
      return lists.flat();
    },
  };
}
