import type { ReactNode } from "react";
import * as C from "@radix-ui/react-context-menu";
import type { MenuItem } from "./Menu";
import { MENU_SEPARATOR, menuRow } from "./menuRow";

export type ContextMenuItem = MenuItem | "separator";

/**
 * Menú de clic derecho (o tecla Menú / Mayús+F10) sobre `children`. Mismo aspecto y teclado que `Menu`.
 * Sin ítems no envuelve nada: el clic derecho queda al navegador.
 */
export function ContextMenu({ items, children }: { items: readonly ContextMenuItem[]; children: ReactNode }) {
  if (items.length === 0) return <>{children}</>;
  return (
    <C.Root>
      <C.Trigger asChild>{children}</C.Trigger>
      <C.Portal>
        <C.Content data-pop className="z-[var(--z-menu)] min-w-52 max-w-[var(--size-popover-max)] rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-1 text-[length:var(--text-ui-size)] shadow-[var(--elevation-3)]">
          {items.map((it, i) => (it === "separator" ? <C.Separator key={`sep-${i}`} className={MENU_SEPARATOR} /> : <C.Item key={`${i}-${it.label}`} {...menuRow(it)} />))}
        </C.Content>
      </C.Portal>
    </C.Root>
  );
}
