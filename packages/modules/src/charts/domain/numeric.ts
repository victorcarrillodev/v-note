import type { Cell } from "./spec";

/** Número válido o `null`: vacíos, texto y no finitos cuentan como ausentes (RF-2.5). */
export function toNumber(c: Cell | undefined): number | null {
  if (typeof c === "number") return Number.isFinite(c) ? c : null;
  if (typeof c !== "string") return null;
  const t = c.trim().replace(/%$/, "").replace(",", ".");
  if (t === "" || !/^-?\d+(\.\d+)?([eE][-+]?\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export const label = (c: Cell | undefined): string => (c === null || c === undefined ? "" : String(c));
