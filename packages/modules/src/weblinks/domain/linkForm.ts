/** Formas en que se muestra una liga web (spec 010 §2). */
export const LINK_FORMS = ["text", "mention", "card", "embed"] as const;
export type LinkForm = (typeof LINK_FORMS)[number];

/** Lo que se conserva de una liga al cambiar de forma: la URL y los textos editados. */
export interface LinkRef { url: string; title: string; description: string; image: string }

export const emptyLinkRef = (url: string): LinkRef => ({ url, title: "", description: "", image: "" });

export const parseLinkForm = (raw: unknown): LinkForm => (LINK_FORMS as readonly unknown[]).includes(raw) ? (raw as LinkForm) : "text";
