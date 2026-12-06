import { parseCustomAccent, type CustomAccent } from "@vnote/modules/content";

/** Los nueve nombres de color de la paleta de bloques (los mismos del resaltado); el tema decide el valor (RF-2.6). */
export const TAG_COLORS = ["gray", "brown", "red", "orange", "yellow", "green", "blue", "purple", "pink"] as const;
/** Color de una etiqueta: un nombre de la paleta de bloques o uno de las paletas de acento («#rrggbb» o «#rrggbb~#rrggbb»). */
export type TagColor = (typeof TAG_COLORS)[number] | CustomAccent;
/** Devuelve el color normalizado, o `undefined` si no es válido. */
export function normalizeTagColor(v: unknown): TagColor | undefined {
  return (TAG_COLORS as readonly unknown[]).includes(v) ? (v as TagColor) : parseCustomAccent(v);
}
export const isTagColor = (v: unknown): v is TagColor => normalizeTagColor(v) !== undefined;
export type Tag = { id: string; name: string; color: TagColor; createdAt: number };
export type TagWithUses = Tag & { uses: number };
