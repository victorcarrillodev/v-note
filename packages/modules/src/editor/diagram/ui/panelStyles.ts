// Aspecto común de los controles dentro de los menús del lienzo (selectores, botones y etiquetas de campo).
export const FIELD_LABEL = "flex flex-col gap-1 text-[length:var(--text-note-size)] text-[var(--c-text-muted)]";
/** Ajuste de `Button size="sm"` en los paneles del lienzo: 8 px de espacio y 44 px con puntero grueso. */
export const PANEL_BUTTON = "!px-2 [@media(pointer:coarse)]:h-11";
/** Ajuste de `Button` en las fichas de la barra compacta: 8 px de espacio, marcada mientras su sección está desplegada, 44 px con puntero grueso. */
export const MENU_CHIP = "gap-1.5 !px-2 aria-expanded:bg-[var(--c-raised)] [@media(pointer:coarse)]:h-11";
/** Campo del sistema cuyo nombre queda solo para lectores de pantalla (la etiqueta visible la pone el contexto). */
export const BARE_FIELD = "[&_label]:sr-only";
