// Autocorrección opcional al escribir: solo palabras que NO existen en español, así que el cambio nunca es ambiguo.
const MAP: Record<string, string> = {
  tambien: "también", aqui: "aquí", asi: "así", ademas: "además", despues: "después", pais: "país", dia: "día",
  habia: "había", aver: "a ver", porfavor: "por favor", mexico: "México", ojala: "ojalá",
};

/** Corrección de una palabra recién escrita, respetando mayúsculas; undefined si no hay. */
export function autoCorrectWord(word: string): string | undefined {
  const fix = MAP[word.toLowerCase()];
  if (!fix) return undefined;
  if (word === word.toUpperCase() && word.length > 1) return fix.toUpperCase();
  return word[0] === word[0]!.toUpperCase() ? fix[0]!.toUpperCase() + fix.slice(1) : fix;
}
