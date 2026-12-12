import type { Language } from "./languages";

export type PageChoice = "global" | "es" | "en" | "both";

export function choiceOf(langs: readonly Language[] | undefined): PageChoice {
  if (!langs?.length) return "global";
  const es = langs.some((l) => l.startsWith("es-"));
  const en = langs.some((l) => l.startsWith("en-"));
  return es && en ? "both" : es ? "es" : "en";
}

/** Idiomas de la página para una elección simple, usando la variante regional que ya eligió el usuario en lo global. */
export function langsForChoice(choice: PageChoice, global: readonly Language[]): Language[] | undefined {
  if (choice === "global") return undefined;
  const es = global.find((l) => l.startsWith("es-")) ?? "es-MX";
  const en = global.find((l) => l.startsWith("en-")) ?? "en-US";
  return choice === "es" ? [es] : choice === "en" ? [en] : [es, en];
}
