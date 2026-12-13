import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../cx";

/** Fila de acciones al pie de una tarjeta o bloque: el selector va a la izquierda y `end` (botones) a la derecha. */
export function ActionBar({ children, end, className, ...rest }: { children?: ReactNode; end?: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cx("flex flex-wrap items-center gap-2 border-t border-[var(--c-border)] bg-[var(--c-raised)] px-3 py-2", className)}>
      {children}
      {end && <div className="ml-auto flex flex-wrap items-center gap-2">{end}</div>}
    </div>
  );
}
