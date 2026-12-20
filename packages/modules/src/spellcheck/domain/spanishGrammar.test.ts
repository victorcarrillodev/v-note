import { describe, it, expect } from "vitest";
import { analyzeSpanishGrammar as run } from "./spanishGrammar";

const fix = (t: string) => run(t).map((f) => f.suggestions[0]);

describe("analyzeSpanishGrammar", () => {
  it("dequeísmo y queísmo", () => {
    expect(fix("Creo de que sí")).toEqual(["Creo que"]);
    expect(fix("Me alegro que vengas")).toEqual(["Me alegro de que"]);
  });

  it("haber impersonal, redundancias y locuciones", () => {
    expect(fix("habían muchas")).toEqual(["había muchas"]);
    expect(fix("hubieron problemas")).toEqual(["hubo"]);
    expect(fix("han habido fallos")).toEqual(["ha habido"]);
    expect(fix("más mejor")).toEqual(["mejor"]);
    expect(fix("subir arriba")).toEqual(["subir"]);
    expect(fix("en base a esto")).toEqual(["con base en"]);
    expect(fix("ambos dos")).toEqual(["ambos"]);
    expect(run("subir arriba")[0]?.kind).toBe("doubt");
  });

  it("concordancia de género/número y sujeto-verbo", () => {
    expect(fix("la servidores")).toEqual(["los servidores"]);
    expect(fix("el aplicación")).toEqual(["la aplicación"]);
    expect(fix("la problema")).toEqual(["el problema"]);
    expect(fix("este agua")).toEqual(["esta agua"]);
    expect(fix("los datos se guarda")).toEqual(["los datos se guardan"]);
    expect(fix("yo es")).toEqual(["yo soy"]);
  });

  it("tildes diacríticas y dudas por contexto", () => {
    expect(fix("tu tienes")).toEqual(["tú tienes"]);
    expect(fix("tú código")).toEqual(["tu código"]);
    expect(fix("para el.")).toEqual(["para él"]);
    expect(fix("no se qué hacer")).toEqual(["no sé"]);
    expect(fix("es mas rápido")).toEqual(["más rápido"]);
    expect(fix("creo que si.")).toEqual(["creo que sí"]);
    expect(run("no se porque")[0]?.kind).toBe("doubt");
  });

  it("homófonos, participios irregulares, laísmo y puntuación", () => {
    expect(fix("ahí que revisar")).toEqual(["hay que revisar"]);
    expect(fix("por hay")).toEqual(["por ahí"]);
    expect(fix("de echo,")).toEqual(["de hecho"]);
    expect(fix("ha echo")).toEqual(["ha hecho"]);
    expect(fix("valla a fallar")).toEqual(["vaya a fallar"]);
    expect(fix("ojalá halla")).toEqual(["ojalá haya"]);
    expect(fix("el porque")).toEqual(["el porqué"]);
    expect(fix("escribido")).toEqual(["escrito"]);
    expect(fix("rompido")).toEqual(["roto"]);
    expect(fix("la dije")).toEqual(["le dije"]);
    expect(fix("hola....")).toEqual(["..."]);
  });

  it("tildes eliminadas por la RAE", () => {
    expect(fix("Sólo uno")).toEqual(["Solo"]);
  });

  it("texto correcto y fragmentos protegidos no se marcan", () => {
    expect(run("Creo que había muchas razones, de hecho.")).toEqual([]);
    expect(run("Usa `la problema` y `haber si` en el test.")).toEqual([]);
  });
});
