import { cx } from "../cx";
import { Icon } from "../Icon";
import type { MenuItem } from "./Menu";

/** Fila común de `Menu` y `ContextMenu`: propiedades y contenido del `Item` de Radix, para que los dos menús se vean y se anuncien igual. */
export const menuRow = (it: MenuItem) => ({
  onSelect: it.onSelect,
  ...(it.disabled ? { disabled: true } : {}),
  ...(it.checked === undefined ? {} : { role: "menuitemradio", "aria-checked": it.checked }),
  className: cx("flex min-h-8 cursor-pointer items-center gap-2 rounded-[var(--radius-base)] px-2 outline-none data-[highlighted]:bg-[var(--c-raised)]", it.danger ? "text-[var(--c-danger)]" : "text-[var(--c-text)]", it.disabled && "!cursor-not-allowed opacity-50"),
  children: (
    <>
      {it.checked !== undefined && <span aria-hidden="true" className="inline-flex w-4 shrink-0 justify-center">{it.checked && <Icon name="check" size={14} />}</span>}
      {it.icon && <Icon name={it.icon} />}
      {/* Un texto largo (nombre de archivo) baja de línea: el menú no crece más de su ancho y nada se corta. */}
      <span className="min-w-0 [overflow-wrap:anywhere]">{it.label}</span>
      {/* El espacio separa etiqueta y dato en el nombre accesible; en pantalla lo pone el margen. */}
      {it.hint && <>{" "}<span className="ml-auto whitespace-nowrap pl-4 text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{it.hint}</span></>}
    </>
  ),
});

export const MENU_SEPARATOR = "my-1 h-px bg-[var(--c-border)]";
