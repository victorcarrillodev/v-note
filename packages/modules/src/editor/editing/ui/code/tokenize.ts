import { highlightTree, tagHighlighter, tags as t } from "@lezer/highlight";
import { TreeFragment, type Tree } from "@lezer/common";
import { findLanguage, type CodeLanguage, type CodeParser, type RegexRules } from "./languages";

/** Tramo coloreado: `cls` es una clase `tok-*` (ver `code.css`). */
export interface Token { readonly from: number; readonly to: number; readonly cls: string }

/** Más fino que `classHighlighter`: distingue funciones, propiedades, constantes y etiquetas (una sola clase `tok-*` por tramo). */
const highlighter = tagHighlighter([
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword, t.modifier, t.self], class: "tok-keyword" },
  { tag: [t.string, t.docString, t.special(t.string), t.regexp, t.escape, t.attributeValue], class: "tok-string" },
  { tag: [t.number, t.integer, t.float], class: "tok-number" },
  { tag: [t.bool, t.null, t.atom, t.constant(t.variableName), t.standard(t.variableName), t.constant(t.name)], class: "tok-const" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.function(t.definition(t.variableName)), t.function(t.definition(t.propertyName)), t.macroName], class: "tok-function" },
  { tag: [t.propertyName, t.definition(t.propertyName)], class: "tok-property" },
  { tag: [t.typeName, t.className, t.namespace, t.standard(t.typeName)], class: "tok-typeName" },
  { tag: [t.variableName, t.definition(t.variableName), t.local(t.variableName), t.special(t.variableName), t.name], class: "tok-variableName" },
  { tag: t.tagName, class: "tok-tag" },
  { tag: t.attributeName, class: "tok-attr" },
  { tag: [t.operator, t.angleBracket, t.compareOperator, t.logicOperator, t.arithmeticOperator, t.definitionOperator, t.updateOperator, t.derefOperator], class: "tok-operator" },
  { tag: [t.punctuation, t.separator, t.bracket, t.paren, t.brace, t.squareBracket], class: "tok-punctuation" },
  { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], class: "tok-comment" },
  { tag: [t.meta, t.annotation, t.processingInstruction, t.link, t.url, t.labelName], class: "tok-meta" },
  { tag: t.heading, class: "tok-heading" },
  { tag: t.strong, class: "tok-strong" },
  { tag: t.emphasis, class: "tok-emphasis" },
  { tag: t.inserted, class: "tok-string" },
  { tag: t.deleted, class: "tok-invalid" },
  { tag: t.invalid, class: "tok-invalid" },
]);

const parsers = new Map<string, CodeParser>();
const pending = new Map<string, Promise<void>>();

/** ¿La gramática del lenguaje ya está cargada (o no necesita carga)? */
export function isReady(lang: CodeLanguage | undefined): boolean {
  return !lang || !lang.load || parsers.has(lang.value);
}

/** Carga la gramática del lenguaje una sola vez; falla en silencio (el bloque queda sin colores). */
export function ensureLanguage(name: string): Promise<void> {
  const lang = findLanguage(name);
  if (!lang?.load || parsers.has(lang.value)) return Promise.resolve();
  let p = pending.get(lang.value);
  if (!p) {
    p = lang.load().then((parser) => { parsers.set(lang.value, parser); }, () => {}).finally(() => { pending.delete(lang.value); });
    pending.set(lang.value, p);
  }
  return p;
}

/** Colorea con reglas regulares los lenguajes sin gramática Lezer (bash, SQL). */
function regexTokens(text: string, rules: RegexRules): Token[] {
  const list: Array<{ re: RegExp; cls: string }> = [
    { re: rules.comment, cls: "tok-comment" },
    { re: rules.string, cls: "tok-string" },
    ...(rules.extra ?? []),
    { re: rules.number, cls: "tok-number" },
    { re: rules.keyword, cls: "tok-keyword" },
  ];
  const out: Token[] = [];
  let i = 0;
  while (i < text.length) {
    let hit = false;
    for (const { re, cls } of list) {
      re.lastIndex = i;
      const m = re.exec(text);
      if (m && m.index === i && m[0].length > 0) {
        out.push({ from: i, to: i + m[0].length, cls });
        i += m[0].length;
        hit = true;
        break;
      }
    }
    if (!hit) i++;
  }
  return out;
}

/** Último análisis de cada lenguaje: al escribir, el texto casi no cambia y se reaprovecha lo que queda igual. */
const parsed = new Map<CodeParser, { text: string; tree: Tree }>();

function parse(parser: CodeParser, text: string): Tree {
  const last = parsed.get(parser);
  let fragments: readonly TreeFragment[] | undefined;
  if (last) {
    const max = Math.min(text.length, last.text.length);
    let from = 0;
    while (from < max && text[from] === last.text[from]) from++;
    let tail = 0;
    while (tail < max - from && text[text.length - 1 - tail] === last.text[last.text.length - 1 - tail]) tail++;
    fragments = TreeFragment.applyChanges(TreeFragment.addTree(last.tree), [{ fromA: from, toA: last.text.length - tail, fromB: from, toB: text.length - tail }]);
  }
  const tree = parser.parse(text, fragments);
  parsed.set(parser, { text, tree });
  return tree;
}

/** Tramos con color del texto. Si la gramática aún no está cargada devuelve `[]` (llamar antes a `ensureLanguage`). */
export function tokenize(text: string, languageName: string): Token[] {
  const lang = findLanguage(languageName);
  if (!lang || text.length === 0) return [];
  if (lang.regex) return regexTokens(text, lang.regex);
  const parser = parsers.get(lang.value);
  if (!parser) return [];
  const tokens: Token[] = [];
  try {
    highlightTree(parse(parser, text), highlighter, (from, to, cls) => { tokens.push({ from, to, cls: cls.split(/\s+/).filter((c) => c.startsWith("tok-"))[0] ?? cls }); });
  } catch {
    return [];
  }
  return tokens;
}
