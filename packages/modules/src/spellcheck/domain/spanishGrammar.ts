// Errores gramaticales frecuentes del español (norma de México). Reglas conservadoras: solo patrones casi siempre erróneos.
export interface GrammarFinding { text: string; start: number; end: number; suggestions: string[] }

const keepCase = (m: string, fix: string) => (m[0] === m[0]!.toUpperCase() && m[0] !== m[0]!.toLowerCase() ? fix[0]!.toUpperCase() + fix.slice(1) : fix);
const QUANT = "muchos|muchas|varios|varias|pocos|pocas|algunos|algunas|tantos|tantas|demasiados|demasiadas";
const VERBS_DEQ = "pienso|piensa|creo|cree|opino|opina|dijo|dije|digo|dice|supongo|supone|pienso|aseguró|comentó|mencionó|afirmó";

const RULES: Array<{ re: RegExp; fix: (m: RegExpMatchArray) => string[] }> = [
  // Tildes que la RAE eliminó (2010).
  { re: /\bsólo\b/giu, fix: (m) => [keepCase(m[0], "solo")] },
  { re: /\bguión\b/giu, fix: (m) => [keepCase(m[0], "guion")] },
  // Dequeísmo: «pienso de que» → «pienso que».
  { re: new RegExp(`\\b(${VERBS_DEQ})\\s+de\\s+que\\b`, "giu"), fix: (m) => [`${m[1]} que`] },
  // Queísmo: «me alegro que» → «me alegro de que».
  { re: /\b(me\s+alegro|se\s+olvid[óo]|me\s+olvid[ée]|te\s+olvidaste|me\s+acuerdo|nos\s+acordamos|se\s+acord[óo]|me\s+di\s+cuenta)\s+que\b/giu, fix: (m) => [`${m[1]} de que`] },
  // «haber» impersonal no se pluraliza: «habían muchas» → «había muchas»; «hubieron» → «hubo».
  { re: new RegExp(`\\b(habían|habrán|habrían|hayan)\\s+(${QUANT})\\b`, "giu"), fix: (m) => [`${{ habían: "había", habrán: "habrá", habrían: "habría", hayan: "haya" }[m[1]!.toLowerCase() as "habían"]} ${m[2]}`] },
  { re: /\bhubieron\b/giu, fix: (m) => [keepCase(m[0], "hubo")] },
  { re: /\bmás\s+(mejor|peor|mayor|menor)\b/giu, fix: (m) => [m[1]!] },
  { re: /\bpero\s+sin\s+embargo\b/giu, fix: (m) => [keepCase(m[0], "sin embargo"), keepCase(m[0], "pero")] },
  { re: /\b(subir|bajar|salir|entrar)\s+(arriba|abajo|afuera|adentro|para\s+(?:arriba|abajo|afuera|adentro))\b/giu, fix: (m) => [m[1]!] },
  { re: /\ben\s+base\s+a\b/giu, fix: (m) => [keepCase(m[0], "con base en"), keepCase(m[0], "en función de")] },
  { re: /\bde\s+por\s+si\b/giu, fix: (m) => [keepCase(m[0], "de por sí")] },
  { re: /\ba\s+grosso\s+modo\b/giu, fix: (m) => [keepCase(m[0], "grosso modo")] },
  { re: /\bvolver\s+a\s+repetir\b/giu, fix: (m) => [keepCase(m[0], "repetir")] },
  { re: /\bpor\s+eso\s+es\s+que\b/giu, fix: (m) => [keepCase(m[0], "por eso")] },
];

export function analyzeSpanishGrammar(text: string): GrammarFinding[] {
  const out: GrammarFinding[] = [];
  for (const r of RULES) {
    for (const m of text.matchAll(r.re)) {
      out.push({ text: m[0], start: m.index!, end: m.index! + m[0].length, suggestions: r.fix(m) });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
