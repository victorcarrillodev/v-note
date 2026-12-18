// Mexicanismos de uso común que no son errores aunque el diccionario base no los traiga.
const WORDS = new Set([
  "ahorita", "chamba", "chambear", "chamaco", "chamaca", "chavo", "chava", "órale", "orale", "ándale", "andale", "neta", "chido", "chida",
  "cuate", "güero", "güera", "escuincle", "chamarra", "banqueta", "popote", "alberca", "pachanga", "tianguis", "milpa", "fregón",
  "padrísimo", "padrisimo", "mande", "cuache", "chilango", "chilanga", "fayuca", "lana", "tlapalería", "tlapaleria", "jitomate", "elote", "guajolote",
]);
export const isMexicanism = (word: string): boolean => WORDS.has(word.toLowerCase());
