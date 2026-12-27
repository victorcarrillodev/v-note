// Catálogo único de correcciones seguras (autocorrección al escribir y «Corregir todo lo seguro»).
import { capitalizeSentenceStart } from "./sentenceStart";
import type { SpellKind } from "./misspelled";

// Solo palabras que NO existen en español sin tilde, ni en inglés ni como identificadores técnicos comunes.
export const SAFE_CORRECTIONS_ES: Readonly<Record<string, string>> = {
  // Originales
  tambien: "también", aqui: "aquí", asi: "así", ademas: "además", despues: "después", pais: "país", dia: "día",
  habia: "había", aver: "a ver", porfavor: "por favor", mexico: "México", ojala: "ojalá",
  // Tildes y diéresis seguras
  dias: "días", habian: "habían", habria: "habría", habrian: "habrían", podria: "podría", podrian: "podrían",
  deberia: "debería", deberian: "deberían", tendria: "tendría", tendrian: "tendrían", haria: "haría", harian: "harían",
  estaria: "estaría", estarian: "estarían", queria: "quería", querian: "querían", tenia: "tenía", tenian: "tenían",
  pagina: "página", paginas: "páginas", codigo: "código", codigos: "códigos", metodo: "método", metodos: "métodos",
  logica: "lógica", logico: "lógico", basico: "básico", basica: "básica", rapido: "rápido", rapida: "rápida",
  facil: "fácil", dificil: "difícil", ultimo: "último", ultima: "última", unico: "único", unica: "única",
  tecnico: "técnico", tecnica: "técnica", automatico: "automático", automatica: "automática", dinamico: "dinámico",
  dinamica: "dinámica", estatico: "estático", estatica: "estática", gramatica: "gramática", ortografia: "ortografía",
  informacion: "información", configuracion: "configuración", aplicacion: "aplicación", funcion: "función",
  solucion: "solución", conexion: "conexión", seccion: "sección", opcion: "opción", accion: "acción",
  direccion: "dirección", posicion: "posición", condicion: "condición", definicion: "definición",
  descripcion: "descripción", operacion: "operación", ejecucion: "ejecución", instalacion: "instalación",
  actualizacion: "actualización", documentacion: "documentación", implementacion: "implementación",
  verificacion: "verificación", autenticacion: "autenticación", autorizacion: "autorización",
  optimizacion: "optimización", comunicacion: "comunicación", explicacion: "explicación", relacion: "relación",
  creacion: "creación", validacion: "validación", migracion: "migración", integracion: "integración",
  evaluacion: "evaluación", resolucion: "resolución", distribucion: "distribución", atencion: "atención",
  intencion: "intención", expresion: "expresión", impresion: "impresión", compresion: "compresión",
  transmision: "transmisión", sesion: "sesión", ocasion: "ocasión", razon: "razón", corazon: "corazón",
  cancion: "canción", leccion: "lección", eleccion: "elección", coleccion: "colección", seleccion: "selección",
  proteccion: "protección", excepcion: "excepción", recepcion: "recepción", produccion: "producción",
  traduccion: "traducción", introduccion: "introducción", reduccion: "reducción", construccion: "construcción",
  instruccion: "instrucción", arbol: "árbol", arboles: "árboles", indice: "índice", modulos: "módulos",
  parametro: "parámetro", parametros: "parámetros", grafico: "gráfico", grafica: "gráfica", analisis: "análisis",
  sintesis: "síntesis", hipotesis: "hipótesis", parentesis: "paréntesis", enfasis: "énfasis", proposito: "propósito",
  deposito: "depósito", exito: "éxito", credito: "crédito", debito: "débito", ambito: "ámbito", capitulo: "capítulo",
  vehiculo: "vehículo", obstaculo: "obstáculo", mayuscula: "mayúscula", mayusculas: "mayúsculas",
  minuscula: "minúscula", minusculas: "minúsculas", sabado: "sábado", miercoles: "miércoles", ningun: "ningún",
  algun: "algún", segun: "según", comun: "común", todavia: "todavía", mayoria: "mayoría", categoria: "categoría",
  teoria: "teoría", tecnologia: "tecnología", metodologia: "metodología", economia: "economía", energia: "energía",
  bateria: "batería", garantia: "garantía", compania: "compañía", espana: "España", quizas: "quizás", quiza: "quizá",
  detras: "detrás", atras: "atrás", jamas: "jamás", aca: "acá", alla: "allá", ahi: "ahí", estan: "están",
  estara: "estará", estaran: "estarán", seran: "serán", tendra: "tendrá", tendran: "tendrán", podra: "podrá",
  podran: "podrán", debera: "deberá", deberan: "deberán", hara: "hará", haran: "harán", habra: "habrá",
  habran: "habrán", bilingue: "bilingüe", bilingues: "bilingües", verguenza: "vergüenza", antiguedad: "antigüedad",
  ambiguedad: "ambigüedad", ambiguedades: "ambigüedades", pinguino: "pingüino", linguistica: "lingüística",
  // Separaciones y transposiciones seguras
  osea: "o sea", derrepente: "de repente", sinembargo: "sin embargo", atraves: "a través", através: "a través",
  almenos: "al menos", apartir: "a partir", apesar: "a pesar", porqe: "porque", poruqe: "porque", qeu: "que",
  qie: "que", tamiben: "también", tambine: "también", tambíen: "también", dsepues: "después", despeus: "después",
  cuadno: "cuando", siemrpe: "siempre", siempe: "siempre", probelma: "problema", probelmas: "problemas",
  ejmplo: "ejemplo", ejmeplo: "ejemplo", fucnion: "función", trabjo: "trabajo", sitema: "sistema",
  sitemas: "sistemas", proyeto: "proyecto", proeycto: "proyecto", otrografia: "ortografía", ortogafia: "ortografía",
  gramtica: "gramática",
};

export const SAFE_CORRECTIONS_EN: Readonly<Record<string, string>> = {
  teh: "the", hte: "the", adn: "and", taht: "that", thier: "their", recieve: "receive", recieved: "received",
  recieving: "receiving", beleive: "believe", beleived: "believed", acheive: "achieve", acheived: "achieved",
  occured: "occurred", occuring: "occurring", seperate: "separate", seperated: "separated", definately: "definitely",
  definitly: "definitely", untill: "until", wich: "which", becuase: "because", beacuse: "because", freind: "friend",
  freinds: "friends", goverment: "government", enviroment: "environment", enviromental: "environmental",
  independant: "independent", maintenence: "maintenance", neccessary: "necessary", necesary: "necessary",
  occassion: "occasion", persistant: "persistent", refered: "referred", refering: "referring",
  succesful: "successful", sucessful: "successful", tommorow: "tomorrow", tomorow: "tomorrow", writting: "writing",
  begining: "beginning", commited: "committed", commiting: "committing", compatability: "compatibility",
  consistant: "consistent", dependancy: "dependency", dependancies: "dependencies", diffrent: "different",
  existance: "existence", implmentation: "implementation", langauge: "language", libraray: "library",
  paramter: "parameter", paramters: "parameters", perfomance: "performance", perfromance: "performance",
  proccess: "process", publically: "publicly", realy: "really", responsability: "responsibility",
  retrive: "retrieve", similiar: "similar", specfic: "specific", syncronize: "synchronize", throught: "through",
  wierd: "weird", dont: "don't", doesnt: "doesn't", didnt: "didn't", isnt: "isn't", arent: "aren't",
  wasnt: "wasn't", werent: "weren't", hasnt: "hasn't", havent: "haven't", hadnt: "hadn't", wouldnt: "wouldn't",
  couldnt: "couldn't", shouldnt: "shouldn't", youre: "you're", theyre: "they're", thats: "that's",
  whats: "what's", whos: "who's", heres: "here's", theres: "there's", weve: "we've", theyve: "they've",
};

const EN_STOPWORDS: ReadonlySet<string> = new Set([
  "the", "and", "that", "with", "this", "from", "have", "would", "should", "could",
  "because", "when", "where", "what", "they", "their", "you", "your", "we", "our",
  "was", "were", "are", "been", "will", "can", "not", "but", "think", "want", "need",
]);

const CODE_KEYWORD_BEFORE = /\b(?:for|let|var|const)\s+$/;
const TECH_PREFIX = /[/\\._@#$:-]$/;

function matchCase(word: string, fix: string): string {
  if (word === word.toUpperCase() && word.length > 1) return fix.toUpperCase();
  const first = /\p{L}/u.exec(word)?.[0] ?? ""; // un hallazgo puede empezar con «¿»
  return first !== first.toLowerCase() ? fix.replace(/\p{L}/u, (c) => c.toUpperCase()) : fix;
}

/** «Cambiar todas»: el reemplazo escrito para `word`, con las mayúsculas de otra aparición de la misma palabra. */
export function replacementFor(occurrence: string, word: string, replacement: string): string {
  if (occurrence === word) return replacement;
  // Si las mayúsculas del reemplazo solo copian las de `word`, no son suyas; las propias («GitHub») se conservan.
  const lower = replacement.toLowerCase();
  return matchCase(occurrence, word !== word.toLowerCase() && matchCase(word, lower) === replacement ? lower : replacement);
}

/** Corrección segura de una palabra recién escrita, respetando mayúsculas; undefined si no hay. */
export function autoCorrectWord(word: string, opts?: { englishContext?: boolean }): string | undefined {
  if (opts?.englishContext && word === "i") return "I";
  const lower = word.toLowerCase();
  const fix = SAFE_CORRECTIONS_ES[lower] ?? SAFE_CORRECTIONS_EN[lower];
  return fix ? matchCase(word, fix) : undefined;
}

/** Indica si el texto previo sugiere inglés (evitando variables tras for/let/var/const). */
export function looksLikeEnglishContext(beforeWord: string, primaryIsEnglish: boolean): boolean {
  if (CODE_KEYWORD_BEFORE.test(beforeWord)) return false;
  if (primaryIsEnglish) return true;
  const words = beforeWord.toLowerCase().match(/[a-z]+/g) ?? [];
  let hits = 0;
  for (const w of words) {
    if (EN_STOPWORDS.has(w) && ++hits >= 2) return true;
  }
  return false;
}

export interface AutoCorrectInput {
  word: string;
  beforeWord: string;
  separator: string;
  allowBlockStart: boolean;
  primaryIsEnglish?: boolean;
  isSuppressed?: (word: string) => boolean;
}

/** Resuelve corrección segura + mayúscula al inicio de oración; undefined si no debe tocarse. */
export function resolveAutoCorrect(input: AutoCorrectInput): { replacement: string; wordKey: string } | undefined {
  const wordKey = input.word.toLowerCase();
  if (input.isSuppressed?.(wordKey)) return undefined;
  if (TECH_PREFIX.test(input.beforeWord)) return undefined;

  const englishContext = looksLikeEnglishContext(input.beforeWord, input.primaryIsEnglish === true);
  const fixed = autoCorrectWord(input.word, { englishContext }) ?? input.word;
  const capitalized = capitalizeSentenceStart(fixed, input.beforeWord, input.allowBlockStart, input.separator);
  const replacement = capitalized ?? fixed;
  if (replacement === input.word) return undefined;
  return { replacement, wordKey };
}

/** Devuelve la corrección segura para un hallazgo del panel (mismo catálogo que la autocorrección). */
export function safeFixForFinding(finding: { text: string; kind?: SpellKind; isError?: boolean }): string | undefined {
  if (finding.isError === false || finding.kind === "doubt" || finding.kind === "english") return undefined;
  return autoCorrectWord(finding.text);
}
