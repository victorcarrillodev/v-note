// Parser puro de tablas Entidad-Relación (Spec 017, T-007).
// Formato por líneas:
//   usuarios
//   PK id: uuid
//   FK rol_id: int
//   UK email: text
//   nombre: varchar

export type EntityKeyBadge = "PK" | "FK" | "UK";
export interface EntityField {
  key?: EntityKeyBadge;
  name: string;
  type?: string;
}
export interface ParsedEntity {
  name: string;
  fields: EntityField[];
}

export const ENTITY_HEADER_H = 30;
export const ENTITY_ROW_H = 22;
export const ENTITY_PAD = 8;

const KEY_RE = /^(PK|FK|UK)\s+(.+)$/i;

/** Interpreta el texto de una figura `entity` en nombre de tabla y columnas estructuradas. */
export function parseEntity(text: string): ParsedEntity {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (lines.length === 0) return { name: "", fields: [] };
  const [rawName, ...rest] = lines;
  const fields: EntityField[] = rest.map((line) => {
    let key: EntityKeyBadge | undefined;
    let body = line;
    const km = KEY_RE.exec(line);
    if (km) {
      key = km[1]!.toUpperCase() as EntityKeyBadge;
      body = km[2]!.trim();
    }
    const colon = body.indexOf(":");
    if (colon >= 0) {
      const name = body.slice(0, colon).trim();
      const type = body.slice(colon + 1).trim();
      return {
        ...(key ? { key } : {}),
        name: name || body,
        ...(type ? { type } : {}),
      };
    }
    return { ...(key ? { key } : {}), name: body };
  });
  return { name: rawName!, fields };
}

/** Alto recomendado de una tabla ER según su cantidad de campos. */
export function entityHeight(text: string): number {
  const { fields } = parseEntity(text);
  return ENTITY_HEADER_H + Math.max(1, fields.length) * ENTITY_ROW_H + ENTITY_PAD;
}
