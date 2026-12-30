import * as D from "@radix-ui/react-dropdown-menu";
import { IconButton } from "./IconButton";
import type { IconName } from "../iconMap";
import { MENU_SEPARATOR, menuRow } from "./menuRow";

export type MenuItem = {
  label: string; onSelect: () => void; danger?: boolean; icon?: IconName; disabled?: boolean;
  /** Dato secundario a la derecha (atajo, lenguaje); forma parte del nombre accesible. */
  hint?: string;
  /** Con valor, la fila es una opción de elección única: marca si es la actual. */
  checked?: boolean;
};

/** Menú de acciones con teclado completo (flechas, Inicio, Fin, búsqueda por letra, Escape devuelve el foco). */
export function Menu({ label, items, icon = "more", triggerClassName }: { label: string; items: readonly (MenuItem | "separator")[]; icon?: IconName; triggerClassName?: string }) {
  return (
    <D.Root modal={false}>
      <D.Trigger asChild><IconButton icon={icon} label={label} onMouseDown={(e) => e.stopPropagation()} {...(triggerClassName ? { className: triggerClassName } : {})} /></D.Trigger>
      <D.Portal>
        {/* Sobre los paneles, como `ChoiceMenu`: con `--z-menu` quedaría detrás de un `SidePanel` o `Drawer`. */}
        <D.Content data-pop sideOffset={4} align="end"
          // No modal (como `ChoiceMenu` y `GalleryBlock`): evita bloquear scroll/puntero del editor en Windows y que `focusout` remonte bloques.
          onFocusOutside={(e) => e.preventDefault()}
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          // Si la acción ya llevó el foco a otro lugar (un campo para renombrar), no se devuelve al botón.
          onCloseAutoFocus={(e) => { if (document.activeElement && document.activeElement !== document.body) e.preventDefault(); }}
          className="z-[calc(var(--z-dialog)+10)] max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-44 max-w-[var(--size-popover-max)] overflow-y-auto rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-1 text-[length:var(--text-ui-size)] shadow-[var(--elevation-3)]">
          {/* La clave lleva la posición: dos filas pueden tener el mismo texto (un archivo llamado como una opción fija). */}
          {items.map((it, i) => (it === "separator" ? <D.Separator key={`sep-${i}`} className={MENU_SEPARATOR} /> : <D.Item key={`${i}-${it.label}`} {...menuRow(it)} />))}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
