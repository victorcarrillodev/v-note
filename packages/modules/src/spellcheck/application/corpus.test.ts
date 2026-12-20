import { describe, it, expect } from "vitest";
import { CLEAN_CORPUS, ERROR_CORPUS } from "../domain/corpusFixtures";
import { evaluateCorpus } from "./corpusEvaluator";
import { FakeEngine } from "./testSupport/fakes";

// Motor permisivo que deja pasar palabras de diccionario y deja actuar a las reglas, omisión y vocabulario técnico.
const ruleOnlyEngine = () => {
  const e = new FakeEngine(
    {},
    {
      "es-MX:cassa": ["casa"],
      "es-MX:tambien": ["también"],
      "es-MX:aqui": ["aquí"],
      "es-MX:probelma": ["problema"],
      "es-MX:otrografia": ["ortografía"],
      "es-MX:gramtica": ["gramática"],
      "es-MX:informacion": ["información"],
      "es-MX:configuracion": ["configuración"],
      "es-MX:aplicacion": ["aplicación"],
      "es-MX:codigo": ["código"],
      "es-MX:pagina": ["página"],
      "es-MX:funcion": ["función"],
      "es-MX:metodo": ["método"],
      "es-MX:bilingue": ["bilingüe"],
      "es-MX:Despues": ["Después"],
      "es-MX:Ademas": ["Además"],
      "es-MX:facil": ["fácil"],
      "es-MX:ultimo": ["último"],
      "es-MX:arbol": ["árbol"],
      "es-MX:indice": ["índice"],
      "es-MX:conclusion": ["conclusión"],
      "es-MX:decision": ["decisión"],
      "es-MX:version": ["versión"],
      "es-MX:extension": ["extensión"],
      "es-MX:dimension": ["dimensión"],
      "es-MX:revision": ["revisión"],
      "es-MX:precision": ["precisión"],
      "es-MX:division": ["división"],
      "es-MX:opinion": ["opinión"],
      "en-US:teh": ["the"],
      "en-US:recieve": ["receive"],
      "en-US:definately": ["definitely"],
    },
  );
  return e;
};

describe("corpus de calidad (reglas locales y omisión técnica)", () => {
  it("contiene al menos 65 frases limpias y 85 con errores", () => {
    expect(CLEAN_CORPUS.length).toBeGreaterThanOrEqual(65);
    expect(ERROR_CORPUS.length).toBeGreaterThanOrEqual(85);
  });

  it("produce 0 falsos positivos en todo el corpus limpio", async () => {
    const metrics = await evaluateCorpus(ruleOnlyEngine(), CLEAN_CORPUS, []);
    expect(metrics.falsePositiveDetails).toEqual([]);
  });

  it("detecta todos los casos gramaticales, de omisión y puntuación sin necesitar diccionario", async () => {
    const grammarOnly = ERROR_CORPUS.filter((c) =>
      c.expected.some((e) => e.includes(" ") || e.includes("?") || e.includes(".") || ["escribido", "rompido", "abrido", "ponido", "Hubieron", "Sólo", "alot"].includes(e)),
    );
    const metrics = await evaluateCorpus(ruleOnlyEngine(), [], grammarOnly);
    expect(metrics.misses).toEqual([]);
    expect(metrics.badSuggestions).toEqual([]);
  });
});
