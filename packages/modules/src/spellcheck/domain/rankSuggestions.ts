// T-015 (Spec 016): ranking propio de sugerencias (tildes, transposiciones, letras dobles,
// teclas vecinas QWERTY, equivalencias fonéticas hispanas y frecuencia léxica).

const QWERTY_NEIGHBORS: Readonly<Record<string, string>> = {
  q: "wa", w: "qeas", e: "wrds", r: "etfd", t: "rygf", y: "tuhg", u: "yijh", i: "uokj", o: "iplk", p: "ol",
  a: "qwsz", s: "awedxz", d: "serfcx", f: "drtgvc", g: "ftyhbv", h: "gyujnb", j: "huikmn", k: "jiolm", l: "kopñ",
  z: "asx", x: "zsdc", c: "xdfv", v: "cfgb", b: "vghn", n: "bhjm", m: "njk",
};

const PHONETIC_PAIRS = new Set([
  "bv", "vb", "cs", "sc", "sz", "zs", "cz", "zc", "gj", "jg", "yi", "iy",
]);

const COMMON_WORDS = new Set([
  // Español frecuente
  "casa", "hola", "mundo", "hacer", "tener", "poder", "decir", "estar", "haber", "querer", "saber",
  "ir", "ver", "dar", "pasar", "deber", "poner", "parecer", "quedar", "creer", "hablar", "llevar",
  "dejar", "seguir", "encontrar", "llamar", "venir", "pensar", "salir", "volver", "tomar", "conocer",
  "vivir", "sentir", "tratar", "mirar", "contar", "empezar", "esperar", "buscar", "existir", "entrar",
  "trabajar", "escribir", "perder", "producir", "ocurrir", "entender", "pedir", "recibir", "recordar",
  "terminar", "permitir", "aparecer", "conseguir", "comenzar", "servir", "sacar", "necesitar",
  "mantener", "resultar", "leer", "caer", "cambiar", "presentar", "crear", "abrir", "considerar",
  "tiempo", "año", "día", "vez", "hombre", "parte", "vida", "momento", "forma", "trabajo", "cosa",
  "ciudad", "hombre", "mundo", "país", "lugar", "persona", "hora", "problema", "sistema", "función",
  "código", "página", "nota", "notas", "texto", "archivo", "datos", "dato", "error", "errores",
  "cambio", "cambios", "ejemplo", "versión", "servidor", "usuario", "proyecto", "programa", "estado",
  "proceso", "método", "valor", "nombre", "correo", "cuenta", "carpeta", "espacio", "regla", "reglas",
  "idioma", "idiomas", "palabra", "palabras", "oración", "texto", "lista", "tabla", "bloque", "bloques",
  "menú", "panel", "botón", "ajuste", "ajustes", "opción", "opciones", "búsqueda", "revisión", "prueba",
  "pruebas", "también", "además", "después", "antes", "ahora", "aquí", "allí", "ahí", "así", "muy",
  "más", "menos", "pero", "porque", "cuando", "donde", "como", "sobre", "entre", "hasta", "desde",
  "contra", "según", "hacia", "mediante", "durante", "siempre", "nunca", "todo", "todos", "toda",
  "todas", "otro", "otra", "otros", "otras", "mismo", "misma", "nuevo", "nueva", "bueno", "buena",
  "mejor", "mayor", "menor", "peor", "grande", "pequeño", "claro", "simple", "rápido", "lento",
  "fácil", "difícil", "único", "último", "primero", "segundo", "tercero", "siguiente", "anterior",
  "actual", "general", "local", "global", "técnico", "técnica", "ortografía", "gramática", "decisión",
  "conclusión", "información", "configuración", "aplicación", "solución", "conexión", "sección",
  "acción", "dirección", "posición", "condición", "definición", "descripción", "operación", "ejecución",
  "instalación", "actualización", "documentación", "implementación", "verificación", "autenticación",
  "autorización", "optimización", "comunicación", "explicación", "relación", "creación", "validación",
  "migración", "integración", "evaluación", "resolución", "distribución", "atención", "expresión",
  "sesión", "razón", "selección", "excepción", "índice", "módulo", "módulos", "parámetro", "parámetros",
  "gráfico", "análisis", "mayúscula", "minúscula", "ningún", "algún", "común", "todavía", "mayoría",
  "categoría", "teoría", "tecnología", "bilingüe", "árbol", "está", "están", "será", "serán",
  // Inglés frecuente
  "the", "and", "that", "have", "for", "not", "with", "you", "this", "but", "his", "from", "they",
  "say", "her", "she", "will", "one", "all", "would", "there", "their", "what", "out", "about",
  "who", "get", "which", "when", "make", "can", "like", "time", "just", "him", "know", "take",
  "people", "into", "year", "your", "good", "some", "could", "them", "see", "other", "than", "then",
  "now", "look", "only", "come", "its", "over", "think", "also", "back", "after", "use", "two",
  "how", "our", "work", "first", "well", "way", "even", "new", "want", "because", "any", "these",
  "give", "day", "most", "need", "should", "must", "might", "between", "through", "before", "where",
  "while", "always", "never", "still", "already", "both", "each", "such", "same", "next", "last",
  "function", "return", "value", "error", "file", "user", "data", "code", "page", "block", "table",
  "server", "client", "system", "module", "config", "state", "props", "query", "index", "cache",
  "deploy", "deployment", "commit", "branch", "merge", "build", "test", "check", "update", "create",
  "delete", "remove", "search", "change", "option", "setting", "default", "invalid", "valid", "empty",
  "missing", "found", "receive", "received", "believe", "separate", "definitely", "necessary",
  "environment", "performance", "language", "library", "parameter", "process", "specific", "different",
  "consistent", "dependency", "implementation", "middleware", "kubernetes", "postgresql",
]);

const bare = (w: string) => w.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Distancia Damerau-Levenshtein estándar entre dos palabras (en minúsculas). */
export function editDistance(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      let best = Math.min(
        dp[i - 1]![j]! + 1,
        dp[i]![j - 1]! + 1,
        dp[i - 1]![j - 1]! + cost,
      );
      if (i > 1 && j > 1 && s[i - 1] === t[j - 2] && s[i - 2] === t[j - 1]) {
        best = Math.min(best, dp[i - 2]![j - 2]! + 1);
      }
      dp[i]![j] = best;
    }
  }
  return dp[m]![n]!;
}

function isSingleTransposition(a: string, b: string): boolean {
  if (a.length !== b.length || a.length < 2) return false;
  let diff = -1;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      if (diff !== -1) return false;
      if (i + 1 >= a.length || a[i] !== b[i + 1] || a[i + 1] !== b[i]) return false;
      diff = i;
      i++;
    }
  }
  return diff !== -1;
}

function isSingleRepeatedDiff(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (long.length - short.length !== 1) return false;
  for (let i = 0; i < long.length; i++) {
    const ch = long[i]!;
    if ((i > 0 && long[i - 1] === ch) || (i + 1 < long.length && long[i + 1] === ch)) {
      if (long.slice(0, i) + long.slice(i + 1) === short) return true;
    }
  }
  return false;
}

function isSplitCandidate(orig: string, cand: string): boolean {
  if (!cand.includes(" ")) return false;
  const parts = cand.split(/\s+/);
  return parts.length === 2 && parts[0]!.length >= 2 && parts[1]!.length >= 2 && parts.join("") === orig;
}

function substitutionCost(x: string, y: string): number {
  if (x === y) return 0;
  if (bare(x) === bare(y)) return 0.1;
  if (QWERTY_NEIGHBORS[x]?.includes(y)) return 0.55;
  if (PHONETIC_PAIRS.has(x + y)) return 0.6;
  return 1;
}

function weightedDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 1; i <= m; i++) dp[i]![0] = dp[i - 1]![0]! + (a[i - 1] === "h" ? 0.6 : 1);
  for (let j = 1; j <= n; j++) dp[0]![j] = dp[0]![j - 1]! + (b[j - 1] === "h" ? 0.6 : 1);

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const delCost = a[i - 1] === "h" ? 0.6 : 1;
      const insCost = b[j - 1] === "h" ? 0.6 : 1;
      const subCost = substitutionCost(a[i - 1]!, b[j - 1]!);
      let best = Math.min(
        dp[i - 1]![j]! + delCost,
        dp[i]![j - 1]! + insCost,
        dp[i - 1]![j - 1]! + subCost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, dp[i - 2]![j - 2]! + 0.5);
      }
      dp[i]![j] = best;
    }
  }
  return dp[m]![n]!;
}

function scoreCandidate(orig: string, cand: string): number {
  const o = orig.toLowerCase();
  const c = cand.toLowerCase();
  let cost: number;
  if (bare(c) === bare(o) && c !== o) cost = 0.1;
  else if (isSingleTransposition(o, c)) cost = 0.4;
  else if (isSplitCandidate(o, c)) cost = 0.45;
  else if (isSingleRepeatedDiff(o, c)) cost = 0.5;
  else cost = weightedDistance(o, c);

  if (COMMON_WORDS.has(c)) cost -= 0.25;
  return cost;
}

/** Ordena sugerencias priorizando tildes, transposiciones, letras dobles, teclado QWERTY, fonética y frecuencia. */
export function rankSuggestions(original: string, candidates: readonly string[], max = 5): string[] {
  const seen = new Set<string>();
  const unique: Array<{ value: string; index: number; score: number }> = [];

  for (let i = 0; i < candidates.length; i++) {
    const raw = candidates[i]!.trim();
    if (!raw || raw === original || seen.has(raw)) continue;
    seen.add(raw);
    unique.push({ value: raw, index: i, score: scoreCandidate(original, raw) });
  }

  unique.sort((a, b) => (a.score !== b.score ? a.score - b.score : a.index - b.index));
  return unique.slice(0, max).map((x) => x.value);
}
