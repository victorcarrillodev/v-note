// Reglas UML del lienzo: formas, compartimentos de una clase y tipos de relación. TypeScript puro.
import type { Shape } from "./anchors";
import type { EdgeStyle } from "./style";

export const UML_SHAPES = ["class", "actor", "usecase", "state", "initial", "final", "bar"] as const satisfies readonly Shape[];
export const isUmlShape = (s: Shape): boolean => (UML_SHAPES as readonly Shape[]).includes(s);
/** Formas que son solo un símbolo: no muestran texto. */
export const isSymbolShape = (s: Shape): boolean => s === "initial" || s === "final" || s === "bar";

export const CLASS_LINE = 18;
export const CLASS_PAD = 4;
/** Holgura para el contorno: sin ella se recorta el último compartimento. */
const CLASS_BORDER = 4;

export type ClassParts = { header: string[]; attributes: string[]; methods: string[] };

const STEREOTYPE = /^(«.*»|<<.*>>)$/;
const SEPARATOR = /^-{2,}$/;

/**
 * Compartimentos de una clase escrita como texto: estereotipos y nombre arriba; después atributos y métodos.
 * Con líneas «--» mandan ellas; sin ellas, es método lo que lleva paréntesis.
 */
export function parseClass(text: string): ClassParts {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  let i = 0;
  while (i < lines.length && STEREOTYPE.test(lines[i]!)) i++;
  if (i < lines.length && !SEPARATOR.test(lines[i]!)) i++;
  const header = lines.slice(0, i);
  let rest = lines.slice(i);
  if (!rest.some((l) => SEPARATOR.test(l))) return { header, attributes: rest.filter((l) => !l.includes("(")), methods: rest.filter((l) => l.includes("(")) };
  if (SEPARATOR.test(rest[0]!)) rest = rest.slice(1);
  const cut = rest.findIndex((l) => SEPARATOR.test(l));
  const attributes = cut < 0 ? rest : rest.slice(0, cut);
  const methods = cut < 0 ? [] : rest.slice(cut + 1).filter((l) => !SEPARATOR.test(l));
  return { header, attributes, methods };
}

/** Alto de un compartimento con `n` líneas (vacío ocupa una). */
export const compartmentHeight = (n: number): number => Math.max(1, n) * CLASS_LINE + 2 * CLASS_PAD;

export function classHeight(text: string): number {
  const p = parseClass(text);
  return compartmentHeight(p.header.length) + compartmentHeight(p.attributes.length) + compartmentHeight(p.methods.length) + CLASS_BORDER;
}

type Relation = Pick<EdgeStyle, "startCap" | "endCap" | "dash"> & { label?: string };

/** Relaciones UML. El rombo va en el origen (el todo); la punta, en el destino (el padre, la interfaz o lo usado). */
export const UML_RELATIONS = {
  association: { startCap: "none", endCap: "none", dash: "solid" },
  directed: { startCap: "none", endCap: "open", dash: "solid" },
  inheritance: { startCap: "none", endCap: "triangle", dash: "solid" },
  realization: { startCap: "none", endCap: "triangle", dash: "dashed" },
  dependency: { startCap: "none", endCap: "open", dash: "dashed" },
  aggregation: { startCap: "diamondOpen", endCap: "none", dash: "solid" },
  composition: { startCap: "diamond", endCap: "none", dash: "solid" },
  include: { startCap: "none", endCap: "open", dash: "dashed", label: "«include»" },
  extend: { startCap: "none", endCap: "open", dash: "dashed", label: "«extend»" },
  erOneToOne: { startCap: "crowOne", endCap: "crowOne", dash: "solid" },
  erOneToMany: { startCap: "crowOne", endCap: "crowMany", dash: "solid" },
  erZeroToMany: { startCap: "crowOne", endCap: "crowZeroMany", dash: "solid" },
  erZeroToOne: { startCap: "crowOne", endCap: "crowZeroOne", dash: "solid" },
} satisfies Record<string, Relation>;
export type UmlRelation = keyof typeof UML_RELATIONS;

export const UML_STEREOTYPES = ["«interface»", "«abstract»", "«enum»"] as const;

/** Extrae el estereotipo de una clase si existe (`<<interface>>`, `«abstract»`, etc.). */
export function stereotypeOfClass(text: string): string | null {
  const first = parseClass(text).header[0];
  if (!first || !STEREOTYPE.test(first)) return null;
  return first.replace(/^<<|>>$/g, "").replace(/^«|»$/g, "").trim().toLowerCase();
}

export const autoLabels: readonly string[] = ["«include»", "«extend»"];

/** Relación que representa un conector, o null si su estilo no corresponde a ninguna. */
export function relationOf(edge: { label: string; style: EdgeStyle }): UmlRelation | null {
  const match = (Object.entries(UML_RELATIONS) as [UmlRelation, Relation][]).filter(([, r]) =>
    r.startCap === edge.style.startCap && r.endCap === edge.style.endCap && r.dash === edge.style.dash && (r.label ? r.label === edge.label : !autoLabels.includes(edge.label)));
  return match[0]?.[0] ?? null;
}
