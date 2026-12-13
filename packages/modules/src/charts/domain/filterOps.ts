export type FilterOp = { op: string; kind: "number" | "text" | "date" | "bool" };

/** Operadores que el panel ofrece por tipo de columna; los evalúa el motor de filtros de las bases (RF-4.4). */
export function filterOpsFor(type: string): FilterOp[] {
  if (type === "number") return ["eq", "neq", "gt", "gte", "lt", "lte"].map((op) => ({ op, kind: "number" as const }));
  if (type === "checkbox") return [{ op: "is", kind: "bool" }];
  if (type === "select" || type === "status") return ["is", "is_not"].map((op) => ({ op, kind: "text" as const }));
  if (type === "multi_select") return [{ op: "contains", kind: "text" }];
  if (type === "date" || type === "created_time" || type === "last_edited_time") return ["is", "before", "after"].map((op) => ({ op, kind: "date" as const }));
  if (type === "files" || type === "relation" || type === "rollup" || type === "formula") return [];
  return ["is", "contains"].map((op) => ({ op, kind: "text" as const }));
}

/** Convierte el texto del campo al valor que espera el operador; `undefined` si no es válido. */
export function filterValue(kind: FilterOp["kind"], text: string): string | number | boolean | undefined {
  if (kind === "bool") return text === "true";
  if (kind === "number") { const n = Number(text.replace(",", ".")); return text.trim() !== "" && Number.isFinite(n) ? n : undefined; }
  return text.trim() === "" ? undefined : text.trim();
}
