// Errores gramaticales frecuentes del español (norma de México).
// Reglas conservadoras: solo patrones casi siempre erróneos; los ambiguos usan kind: "doubt".
import { overlapsProtected, protectedSpans } from "./skip";

export interface GrammarFinding {
  text: string;
  start: number;
  end: number;
  suggestions: string[];
  kind?: "grammar" | "doubt";
}

const keepCase = (m: string, fix: string) =>
  m[0] === m[0]!.toUpperCase() && m[0] !== m[0]!.toLowerCase()
    ? fix[0]!.toUpperCase() + fix.slice(1)
    : fix;

const QUANT = "muchos|muchas|varios|varias|pocos|pocas|algunos|algunas|tantos|tantas|demasiados|demasiadas";
const VERBS_DEQ = "pienso|piensa|creo|cree|opino|opina|dijo|dije|digo|dice|supongo|supone|aseguró|comentó|mencionó|afirmó";

const PARTICIPLES: Readonly<Record<string, string>> = {
  escribido: "escrito", rompido: "roto", abrido: "abierto", ponido: "puesto", hacido: "hecho",
  decido: "dicho", volvido: "vuelto", morido: "muerto", resolvido: "resuelto", cubrido: "cubierto",
};

const RULES: Array<{ re: RegExp; fix: (m: RegExpMatchArray) => string[]; kind?: "grammar" | "doubt" }> = [
  // Tildes que la RAE eliminó (2010).
  { re: /\bsólo\b/giu, fix: (m) => [keepCase(m[0], "solo")] },
  { re: /\bguión\b/giu, fix: (m) => [keepCase(m[0], "guion")] },

  // Dequeísmo: «pienso de que» → «pienso que».
  { re: new RegExp(`\\b(${VERBS_DEQ})\\s+de\\s+que\\b`, "giu"), fix: (m) => [`${m[1]} que`] },

  // Queísmo: «me alegro que» → «me alegro de que».
  {
    re: /\b(me\s+alegro|se\s+olvid[óo]|me\s+olvid[ée]|te\s+olvidaste|me\s+acuerdo|nos\s+acordamos|se\s+acord[óo]|me\s+di\s+cuenta)\s+que\b/giu,
    fix: (m) => [`${m[1]} de que`],
  },

  // «haber» impersonal no se pluraliza.
  {
    re: new RegExp(`\\b(habían|habrán|habrían|hayan)\\s+(${QUANT})\\b`, "giu"),
    fix: (m) => [`${({ habían: "había", habrán: "habrá", habrían: "habría", hayan: "haya" } as const)[m[1]!.toLowerCase() as "habían"]} ${m[2]}`],
  },
  { re: /\bhubieron\b/giu, fix: (m) => [keepCase(m[0], "hubo")] },
  { re: /\bhan\s+habido\b/giu, fix: (m) => [keepCase(m[0], "ha habido")] },
  { re: /\bhabían\s+habido\b/giu, fix: (m) => [keepCase(m[0], "había habido")] },

  // Concordancia género/número
  {
    re: /\b(la|una)\s+([\p{Ll}]+(?:ciones|siones|dades|mientos|dores|ajes)|errores|archivos|datos|servidores|problemas|sistemas)\b/giu,
    fix: (m) => {
      const art = m[1]!.toLowerCase();
      const noun = m[2]!.toLowerCase();
      const isFem = /(?:ciones|siones|dades)$/.test(noun);
      const next = isFem ? (art === "la" ? "las" : "unas") : (art === "la" ? "los" : "unos");
      return [`${keepCase(m[1]!, next)} ${m[2]}`];
    },
  },
  {
    re: /\b(el|un)\s+([\p{Ll}]+(?:ciones|siones|dades|mientos|dores)|errores|archivos|datos|servidores|funciones|aplicaciones|páginas)\b/giu,
    fix: (m) => {
      const art = m[1]!.toLowerCase();
      const noun = m[2]!.toLowerCase();
      const isFem = /(?:ciones|siones|dades)$/.test(noun) || /^(?:funciones|aplicaciones|páginas)$/.test(noun);
      const next = isFem ? (art === "el" ? "las" : "unas") : (art === "el" ? "los" : "unos");
      return [`${keepCase(m[1]!, next)} ${m[2]}`];
    },
  },
  {
    re: /\b(los|las)\s+([\p{Ll}]+(?:ción|sión|dad|miento)|función|sistema|página|archivo|servidor|problema)\b/giu,
    fix: (m) => {
      const noun = m[2]!.toLowerCase();
      const isFem = /(?:ción|sión|dad)$/.test(noun) || noun === "función" || noun === "página";
      const sg = isFem ? "la" : "el";
      const pl = isFem ? "las" : "los";
      const pluralNoun = noun.endsWith("ón") ? `${m[2]!.slice(0, -2)}ones` : /(?:[aeiou])$/.test(noun) ? `${m[2]}s` : `${m[2]}es`;
      return [`${keepCase(m[1]!, sg)} ${m[2]}`, `${keepCase(m[1]!, pl)} ${pluralNoun}`];
    },
  },
  {
    re: /\b(el|un)\s+((?!(?:agua|área|acta|aula|arma|hacha|alma|hambre|águila)(?![\p{L}\p{N}_]))[\p{Ll}]+(?:ción|sión|dad|tud)|interfaz|tabla|página|carpeta|nota|regla|lista|cuenta|línea|prueba)(?![\p{L}\p{N}_])/giu,
    fix: (m) => [`${keepCase(m[1]!, m[1]!.toLowerCase() === "el" ? "la" : "una")} ${m[2]}`],
  },
  {
    re: /\b(la|una)\s+(problema|sistema|idioma|servidor|código|algoritmo|archivo|programa|diagrama|tema|mapa|esquema|método|módulo|bloque|campo|valor|error)\b/giu,
    fix: (m) => [`${keepCase(m[1]!, m[1]!.toLowerCase() === "la" ? "el" : "un")} ${m[2]}`],
  },
  {
    re: /\b(este|ese|aquel)\s+(agua|área|acta|aula|arma|hacha|alma)\b/giu,
    fix: (m) => {
      const map: Record<string, string> = { este: "esta", ese: "esa", aquel: "aquella" };
      return [`${keepCase(m[1]!, map[m[1]!.toLowerCase()]!)} ${m[2]}`];
    },
  },

  // Concordancia sujeto-verbo
  {
    re: /\b(los|las)\s+(datos|archivos|servidores|errores|cambios|usuarios|sistemas|módulos|bloques|pruebas|páginas|notas|reglas|registros|eventos|valores|campos)\s+(se\s+)?(es|está|fue|tiene|hace|puede|debe|guarda|carga|muestra|ejecuta|procesa|valida)(?![\p{L}\p{N}_])/giu,
    fix: (m) => {
      const verbMap: Record<string, string> = {
        es: "son", está: "están", fue: "fueron", tiene: "tienen", hace: "hacen",
        puede: "pueden", debe: "deben", guarda: "guardan", carga: "cargan",
        muestra: "muestran", ejecuta: "ejecutan", procesa: "procesan", valida: "validan",
      };
      return [`${m[1]} ${m[2]} ${m[3] ?? ""}${verbMap[m[4]!.toLowerCase()]}`];
    },
  },
  {
    re: /\byo\s+(es|está|tiene|puede)(?![\p{L}\p{N}_])/giu,
    fix: (m) => {
      const verbMap: Record<string, string> = { es: "soy", está: "estoy", tiene: "tengo", puede: "puedo" };
      return [`${m[0].split(/\s+/)[0]} ${verbMap[m[1]!.toLowerCase()]}`];
    },
  },

  // Tildes diacríticas por contexto
  {
    re: /\b(tu)\s+(tienes|puedes|quieres|sabes|eres|estás|haces|vas|dices|crees|debes|escribes|piensas|necesitas|dijiste|hiciste|fuiste)\b/giu,
    fix: (m) => [`${keepCase(m[1]!, "tú")} ${m[2]}`],
  },
  {
    re: /\b(tú)\s+(casa|código|nota|notas|página|proyecto|archivo|cuenta|equipo|nombre|correo|trabajo|espacio|carpeta|sistema|error|respuesta|pregunta|ejemplo|idea|problema|versión|configuración|aplicación|función)\b/giu,
    fix: (m) => [`${keepCase(m[1]!, "tu")} ${m[2]}`],
  },
  {
    re: /\b(para|con|por|sin|según|contra)\s+(el)(?=[.,;:!?])/giu,
    fix: (m) => [`${m[1]} él`],
  },
  {
    re: /\b(él)\s+(servidor|archivo|código|sistema|problema|usuario|proyecto|error|bloque|texto|documento|valor|estado|proceso|tiempo|mundo|día|caso|ejemplo|cambio|resultado|método|módulo|menú|panel|botón)\b/giu,
    fix: (m) => [`${keepCase(m[1]!, "el")} ${m[2]}`],
  },
  {
    re: /\b(para|a|por|sin|contra|según)\s+(mi)(?=[.,;:!?])/giu,
    fix: (m) => [`${m[1]} mí`],
  },
  {
    re: /\b(no|ya)\s+(lo\s+)?(se)(?=[.,;:!?]|\s+(?:qué|cómo|cuándo|dónde|quién|cuál|cuánto|si)(?![\p{L}\p{N}_]))/giu,
    fix: (m) => [`${m[1]} ${m[2] ?? ""}sé`],
  },
  {
    re: /\b(mas)\s+(rápido|lento|fácil|difícil|grande|pequeño|alto|bajo|claro|simple|potente|importante|común|frecuente|reciente|tarde|temprano|adelante|arriba|abajo|allá|bien)\b/giu,
    fix: (m) => [`${keepCase(m[1]!, "más")} ${m[2]}`],
  },
  {
    re: /\b(nada|algo|mucho|poco|cada\s+vez)\s+(mas)\b/giu,
    fix: (m) => [`${m[1]} más`],
  },
  {
    re: /\b(creo|claro|dijo|dice|parece|supongo|espero|seguro)\s+que\s+(si)(?=[.,;:!?]|$)/giu,
    fix: (m) => [`${m[1]} que sí`],
  },
  {
    re: /\b(ojalá|espero\s+que)\s+((?:no\s+)?(?:me\s+|te\s+|le\s+|nos\s+)?)(de)\s+(tiempo|igual|error|problemas|resultado)\b/giu,
    fix: (m) => [`${m[1]} ${m[2]}dé ${m[4]}`],
  },

  // Casos ambiguos de tilde por contexto (kind: "doubt")
  {
    re: /,\s+(mas)\s+(?!(?:rápido|lento|fácil|difícil|grande|pequeño|alto|bajo|claro|simple|potente|importante|tarde|temprano|adelante|arriba|abajo|allá|bien)\b)(\p{Ll}+)/giu,
    fix: () => ["más", "mas"],
    kind: "doubt",
  },
  {
    re: /\bno\s+(?:sé|se|entiendo|sabemos)\s+(porque)\b/giu,
    fix: (m) => [m[0].replace(/porque$/i, "por qué"), m[0]],
    kind: "doubt",
  },

  // Homófonos
  { re: /\b(haber)\s+(si|qué|cómo|cuándo|quién|cuál)\b/giu, fix: (m) => [`${keepCase(m[1]!, "a ver")} ${m[2]}`] },
  { re: /\bvamos\s+a\s+haber\b/giu, fix: (m) => [keepCase(m[0], "vamos a ver")] },
  {
    re: /\b(va|debe|puede|suele|tiene\s+que)\s+a\s+ver\s+(problemas|errores|cambios|muchos|muchas|pocos|pocas|algo|nada)\b/giu,
    fix: (m) => [`${m[1]} haber ${m[2]}`],
  },
  { re: /\bahí\s+que\s+([\p{Ll}]+(?:ar|er|ir))\b/giu, fix: (m) => [`${keepCase(m[0].slice(0, 3), "hay")} que ${m[1]}`] },
  { re: /\bpor\s+hay(?=[.,;:!?\s]|$)/giu, fix: (m) => [keepCase(m[0], "por ahí")] },
  {
    re: /\bno\s+ahí\s+(problema|problemas|datos|error|errores|nada|nadie|forma|manera|duda)\b/giu,
    fix: (m) => [`${keepCase(m[0].slice(0, 2), "no")} hay ${m[1]}`],
  },
  { re: /\bhay\s+(está|están)\b/giu, fix: (m) => [`${keepCase(m[0].slice(0, 3), "ahí")} ${m[1]}`] },
  { re: /\bde\s+echo(?=[.,;:])/giu, fix: (m) => [keepCase(m[0], "de hecho")] },
  { re: /\b(he|has|ha|hemos|han|había|habían)\s+echo\b/giu, fix: (m) => [`${m[1]} hecho`] },
  { re: /\bvalla\s+a\s+([\p{Ll}]+(?:ar|er|ir))\b/giu, fix: (m) => [`${keepCase(m[0].slice(0, 5), "vaya")} a ${m[1]}`] },
  { re: /¡valla!/giu, fix: (m) => [m[0][1] === "V" ? "¡Vaya!" : "¡vaya!"] },
  { re: /\b(ojalá|quizá|quizás|aunque|cuando)\s+halla\b/giu, fix: (m) => [`${m[1]} haya`] },
  {
    re: /\bhalla\s+([\p{Ll}]+(?:ado|ido)|hecho|visto|dicho|puesto|escrito|abierto|resuelto|roto|sido|estado)\b/giu,
    fix: (m) => [`${keepCase(m[0].slice(0, 5), "haya")} ${m[1]}`],
  },
  { re: /\bsi\s+no\s+que\b/giu, fix: (m) => [keepCase(m[0], "sino que")] },
  { re: /\b(el|un|su)\s+porque\b/giu, fix: (m) => [`${m[1]} porqué`] },
  { re: /\b(los|las|lo)\s+de\s+más\b/giu, fix: (m) => [`${m[1]} demás`] },

  // Participios irregulares
  {
    re: /\b(escribido|rompido|abrido|ponido|hacido|decido|volvido|morido|resolvido|cubrido)\b/giu,
    fix: (m) => [keepCase(m[0], PARTICIPLES[m[0]!.toLowerCase()]!)],
  },

  // Laísmo claro
  {
    re: /\bla\s+(dije|pregunté|contesté|expliqué|pedí|di|envié|escribí|comenté)\b/giu,
    fix: (m) => [`${keepCase(m[0].slice(0, 2), "le")} ${m[1]}`],
  },

  // Comparativos, locuciones y puntuación
  { re: /\bmás\s+(mejor|peor|mayor|menor)\b/giu, fix: (m) => [m[1]!] },
  { re: /\ben\s+base\s+a\b/giu, fix: (m) => [keepCase(m[0], "con base en"), keepCase(m[0], "en función de")] },
  { re: /\bde\s+por\s+si\b/giu, fix: (m) => [keepCase(m[0], "de por sí")] },
  { re: /\ba\s+grosso\s+modo\b/giu, fix: (m) => [keepCase(m[0], "grosso modo")] },
  { re: /\bpor\s+eso\s+es\s+que\b/giu, fix: (m) => [keepCase(m[0], "por eso")] },
  { re: /\.{4,}/g, fix: () => ["..."] },
  { re: /(?<!\.)\.\.(?!\.)/g, fix: () => ["."] },

  // Redundancias y estilo (kind: "doubt")
  { re: /\bpero\s+sin\s+embargo\b/giu, fix: (m) => [keepCase(m[0], "sin embargo"), keepCase(m[0], "pero")], kind: "doubt" },
  { re: /\b(subir|bajar|salir|entrar)\s+(arriba|abajo|afuera|adentro|para\s+(?:arriba|abajo|afuera|adentro))\b/giu, fix: (m) => [m[1]!], kind: "doubt" },
  { re: /\bvolver\s+a\s+repetir\b/giu, fix: (m) => [keepCase(m[0], "repetir")], kind: "doubt" },
  { re: /\bambos\s+dos\b/giu, fix: (m) => [keepCase(m[0], "ambos")], kind: "doubt" },
  { re: /\blapso\s+de\s+tiempo\b/giu, fix: (m) => [keepCase(m[0], "lapso")], kind: "doubt" },
  { re: /\bprever\s+de\s+antemano\b/giu, fix: (m) => [keepCase(m[0], "prever")], kind: "doubt" },
  { re: /\btotalmente\s+gratis\b/giu, fix: (m) => [keepCase(m[0], "gratis")], kind: "doubt" },
  { re: /\bmi\s+opinión\s+personal\b/giu, fix: (m) => [keepCase(m[0], "mi opinión")], kind: "doubt" },
];

export function analyzeSpanishGrammar(text: string): GrammarFinding[] {
  const spans = protectedSpans(text);
  const out: GrammarFinding[] = [];
  for (const r of RULES) {
    for (const m of text.matchAll(r.re)) {
      const start = m.index!;
      const end = start + m[0].length;
      if (overlapsProtected(start, end, spans)) continue;
      out.push({
        text: m[0],
        start,
        end,
        suggestions: r.fix(m),
        ...(r.kind ? { kind: r.kind } : {}),
      });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}
