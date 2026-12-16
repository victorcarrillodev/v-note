import type { ReactNode } from "react";
import * as C from "@radix-ui/react-context-menu";
import { cx } from "../cx";
import { Icon } from "../Icon";
import type { MenuItem } from "./Menu";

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
        <C.Content data-pop className="z-[var(--z-menu)] min-w-52 rounded-md border border-[var(--c-border)] bg-[var(--c-card)] p-1 text-[length:var(--text-ui-size)] shadow-[var(--elevation-3)]">
          {items.map((it, i) =>
            it === "separator" ? (
              <C.Separator key={`sep-${i}`} className="my-1 h-px bg-[var(--c-border)]" />
            ) : (
              <C.Item key={it.label} onSelect={it.onSelect} className={cx("flex h-8 cursor-pointer items-center gap-2 rounded px-2 outline-none data-[highlighted]:bg-[var(--c-raised)]", it.danger ? "text-[var(--c-danger)]" : "text-[var(--c-text)]")}>
                {it.icon && <Icon name={it.icon} />}
                {it.label}
              </C.Item>
            ),
          )}
        </C.Content>
      </C.Portal>
    </C.Root>
  );
}
