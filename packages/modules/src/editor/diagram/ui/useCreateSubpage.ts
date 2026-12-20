import type { LinkApi } from "../../editing/ui/LinkContext";

/** Acción «Crear subpágina desde nodo»: crea la página con el texto del nodo y devuelve su id para enlazarla. `undefined` si no hay con qué crearla. */
export const createSubpageFor = (links: LinkApi | null, text: string, untitled: string, onLinked: (pageId: string) => void): (() => void) | undefined =>
  links?.createSubpage ? () => { void links.createSubpage!(text.trim() || untitled).then((p) => { if (p) onLinked(p.id); }); } : undefined;
