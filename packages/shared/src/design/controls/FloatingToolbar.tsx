import type { HTMLAttributes, ReactNode, Ref } from "react";
import { cx } from "../cx";

/**
 * Panel flotante anclado a un punto de la pantalla (p. ej. bajo una liga del editor). No roba el foco del editor:
 * el clic sobre sus botones no lo quita, salvo en campos de texto. Quien lo muestra decide cuándo cerrarlo (Esc, selección).
 */
export function FloatingToolbar({ x, y, label, role = "toolbar", children, className, ref, above = false, offset = 6, ...rest }: { ref?: Ref<HTMLDivElement>; above?: boolean; offset?: number; x: number; y: number; label: string; role?: "toolbar" | "menu" | "group"; children: ReactNode } & Omit<HTMLAttributes<HTMLDivElement>, "role" | "aria-label">) {
  return (
    <div {...rest} data-floating-toolbar ref={ref} role={role} aria-label={label} style={{ position: "fixed", left: x, top: above ? y : y + offset, ...(above ? { transform: "translateY(calc(-100% - 4px))" } : {}) }}
      onMouseDown={(e) => { if (!(e.target as HTMLElement).closest("input,textarea,select")) e.preventDefault(); rest.onMouseDown?.(e); }}
      className={cx("z-[var(--z-menu)] flex max-w-[var(--size-popover-max)] flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] p-2 shadow-[var(--elevation-3)]", className)}>
      {children}
    </div>
  );
}
