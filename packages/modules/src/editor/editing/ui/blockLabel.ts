/** Clave i18n del nombre de un bloque, para rotularlo en el menú del asa. */
export function blockNameKey(block: { type: string; props?: Record<string, unknown> }): string {
  if (block.type === "heading") return `editor.blockNames.heading${Number(block.props?.level) || 1}`;
  return `editor.blockNames.${block.type}`;
}
