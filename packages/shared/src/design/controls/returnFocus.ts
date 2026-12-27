let returning = false;

/** Verdadero mientras el foco vuelve solo: el tooltip no se abre, porque se quedaría el siguiente Escape. */
export const isReturningFocus = () => returning;

/** Regla única al cerrar un panel: el foco vuelve a `to` solo si estaba dentro de `panel` o se perdió; si la persona ya está en otro sitio, no se le quita. */
export function returnFocus(to: HTMLElement | null, panel: Element | null) {
  const active = document.activeElement;
  if (active && active !== document.body && !panel?.contains(active)) return;
  returning = true;
  // Sin desplazar: enfocar un editor largo llevaría la página al principio.
  try { to?.focus({ preventScroll: true }); } finally { returning = false; }
}

/** A dónde devuelve el foco cada panel lateral o cajón: lo hereda el panel que se abre desde dentro de él. */
export const returnTargets = new WeakMap<Element, () => HTMLElement | null>();

/** Quién abre un panel, leído al abrirlo: `from` es el panel que lo contiene (si hay) y `to()` a dónde volver, aunque ese panel ya no exista. */
export function rememberOpener() {
  const el = document.activeElement as HTMLElement | null;
  const from = el?.closest("[data-side-panel], [data-drawer]") ?? null;
  const inherited = (from && returnTargets.get(from)?.()) ?? null;
  return { from, to: () => (el?.isConnected && !el.closest("[inert]") ? el : inherited) };
}
