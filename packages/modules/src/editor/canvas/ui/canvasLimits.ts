// Límites comunes de los lienzos de diagrama y mapa mental (spec 013, T-010).
export const MIN_ZOOM = 0.02, MAX_ZOOM = 4;
/** Alto que el menú flotante puede ocupar aunque el lienzo sea bajo: cabe una sección abierta o el selector de color sin desplazarse. */
export const MENU_MIN_HEIGHT = 260;
export const matches = (q: string) => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(q).matches;
