import { useTranslation } from "react-i18next";
import { type Page, type PageNode } from "@vnote/modules/content";
import { Tooltip } from "@vnote/shared/design";
import { relativeParts } from "@vnote/modules/settings/ui";
import { cx } from "@vnote/shared/design";

/** Acciones de la página: discretas (texto atenuado) hasta pasar el puntero, como en un editor de notas. */

// Piezas sin estado del encabezado de página (spec 013, T-010: movido sin cambios desde PageHeader.tsx).
export const ACTION = "gap-1.5 !text-[var(--c-text-muted)] hover:!text-[var(--c-text)] [@media(pointer:coarse)]:h-11";
export const MENU_ITEM = "w-full justify-start gap-2 [@media(pointer:coarse)]:h-11";
/** Botón translúcido sobre la portada: visible al pasar el puntero o con foco dentro de la cabecera; siempre en pantallas táctiles (RF-1.7). */
export const COVER_BTN = "inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-md)] bg-[var(--c-scrim)] px-2.5 text-[length:var(--text-ui-small-size)] text-[var(--c-on-media)] opacity-0 backdrop-blur-sm transition-opacity duration-[var(--motion-fast)] hover:backdrop-brightness-50 focus-visible:opacity-100 group-hover/header:opacity-100 group-focus-within/header:opacity-100 data-[state=open]:opacity-100 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:opacity-100";
/** Texto blanco con sombra suave sobre la imagen oscurecida (RF-1.7, DP-16). */
export const ON_COVER = "text-[var(--c-on-media)] [text-shadow:var(--text-shadow-on-media)]";
export const DEFAULT_ROUNDED_RADIUS = 16;
export const IMAGE_TYPES = /^image\/(png|jpeg|webp)$/;

/** Busca una página en el árbol y devuelve su ruta de ancestros (iterativo). */
export function locate(tree: readonly PageNode[], id: string): { page: Page; ancestors: Page[] } | null {
  const stack: { node: PageNode; ancestors: Page[] }[] = tree.map((node) => ({ node, ancestors: [] }));
  while (stack.length) {
    const { node, ancestors } = stack.pop()!;
    if (node.page.id === id) return { page: node.page, ancestors };
    for (const c of node.children) stack.push({ node: c, ancestors: [...ancestors, node.page] });
  }
  return null;
}

export const grow = (el: HTMLTextAreaElement) => { el.style.height = "auto"; el.style.height = `${el.scrollHeight}px`; };

/**
 * Aire sobre el contenido cuando el título va encima de la portada. Si etiquetas, título y descripción ya superan el alto mínimo,
 * esto mantiene distintas las opciones bajo, medio y alto.
 */
export const CARD_TOP_SPACE = { low: "pt-4", medium: "pt-20", high: "pt-40" } as const;

/** Fecha de actualización relativa («hoy», «ayer», «hace 3 días») con la fecha exacta al pasar el puntero o enfocarla (RF-1.5). */
export function UpdatedLabel({ at, now, onCover }: { at: number; now: number; onCover: boolean }) {
  const { t, i18n } = useTranslation();
  const p = relativeParts(Math.max(0, now - at));
  const days = Math.floor(Math.max(0, now - at) / 86_400_000);
  const when = p.key !== "days" ? t("pageHeader.today") : days <= 1 ? t("pageHeader.yesterday") : t("pageHeader.daysAgo", { count: days });
  const exact = t("pageHeader.updatedExact", { date: new Date(at).toLocaleString(i18n.language, { dateStyle: "long", timeStyle: "short" }) });
  return (
    <Tooltip label={exact}>
      <time dateTime={new Date(at).toISOString()} tabIndex={0} className={cx("rounded-[var(--radius-xs)] text-[length:var(--text-ui-small-size)]", onCover ? ON_COVER : "text-[var(--c-text-muted)]")}>{t("pageHeader.updated", { when })}</time>
    </Tooltip>
  );
}
