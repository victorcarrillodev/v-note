import type { ReactNode } from "react";
import { Icon } from "../Icon";
import type { IconName } from "../iconMap";

/** Estado vacío: ícono, título, una línea de ayuda y, si procede, la acción que lo resuelve. */
export function EmptyState({ icon = "inbox", title, description, action }: { icon?: IconName; title: string; description?: string; action?: ReactNode }) {
  return (
    <div role="status" className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <span className="text-[var(--c-text-muted)]"><Icon name={icon} size={24} /></span>
      <p className="font-semibold text-[var(--c-text)]">{title}</p>
      {description && <p className="max-w-[var(--size-popover-max)] text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{description}</p>}
      {action}
    </div>
  );
}
