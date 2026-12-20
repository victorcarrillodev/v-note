// Exportar a Anki (spec 015, RF-24): CSV con frente, reverso y etiquetas. Lógica pura.

export type AnkiRow = { front: string; back: string; tags: readonly string[] };

/** Campo CSV: entre comillas si lleva comas, comillas o saltos de línea; las comillas se duplican (RFC 4180). */
function field(v: string): string {
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** En Anki las etiquetas se separan con espacios: los espacios internos pasan a «_». */
const tag = (t: string) => t.trim().replace(/\s+/g, "_");

/**
 * CSV que Anki importa sin configurar nada: la cabecera `#…` (Anki 2.1.55+) indica separador, texto sin HTML y la columna de etiquetas.
 * Los saltos de línea se conservan dentro de campos entrecomillados.
 */
export function ankiCsv(rows: readonly AnkiRow[]): string {
  const head = ["#separator:comma", "#html:false", "#tags column:3"];
  const body = rows.map((r) => [field(r.front), field(r.back), field(r.tags.map(tag).filter(Boolean).join(" "))].join(","));
  return [...head, ...body].join("\n") + "\n";
}
