const SIDE = 60;
const END = /[.!?…]+(?=\s|$)|\n/u;
// Los objetos sin texto (menciones, fórmulas…) ocupan un U+FFFC en el bloque.
const clean = (s: string) => s.replace(/￼/gu, "").replace(/\s+/gu, " ");

/** Texto de la misma frase a cada lado de un hallazgo, recortado en límite de palabra; `undefined` si el hallazgo es la frase entera. */
export function sentenceContext(text: string, start: number, end: number): { before: string; after: string } | undefined {
  const head = text.slice(0, start);
  const cut = [...head.matchAll(/[.!?…]+\s|\n/gu)].at(-1);
  let before = clean(cut ? head.slice(cut.index + cut[0].length) : head).trimStart();
  const tail = text.slice(end);
  const stop = END.exec(tail);
  let after = clean(stop ? tail.slice(0, stop.index + stop[0].length) : tail).trimEnd();
  if (!/[\p{L}\p{N}]/u.test(before + after)) return undefined;
  if (before.length > SIDE) {
    const kept = before.slice(-SIDE), space = kept.indexOf(" ");
    before = `…${space >= 0 && before.at(-SIDE - 1) !== " " ? kept.slice(space + 1) : kept.trimStart()}`;
  }
  if (after.length > SIDE) {
    const kept = after.slice(0, SIDE), space = kept.lastIndexOf(" ");
    after = `${space > 0 && after[SIDE] !== " " ? kept.slice(0, space) : kept.trimEnd()}…`;
  }
  return { before, after };
}
