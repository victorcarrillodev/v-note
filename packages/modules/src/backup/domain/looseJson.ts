/** Objeto JSON de un respaldo antes de validarlo campo a campo: el único `any` de la lectura de respaldos (spec 013, T-015). */
export type LooseJson = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
export const isLooseJson = (v: unknown): v is LooseJson => typeof v === "object" && v !== null && !Array.isArray(v);
