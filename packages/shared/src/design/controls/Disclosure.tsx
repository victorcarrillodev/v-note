import type { ReactNode } from "react";
import { Icon } from "../Icon";

/** Bloque desplegable (nativo `details`: teclado y lectores de pantalla sin código extra). */
export function Disclosure({ summary, children, defaultOpen = false }: { summary: string; children: ReactNode; defaultOpen?: boolean }) {
  return (
    <details open={defaultOpen} className="group rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)]">
      <summary tabIndex={0} className="flex h-8 cursor-pointer list-none items-center gap-2 px-3 text-[length:var(--text-ui-size)] font-medium text-[var(--c-text)] hover:bg-[var(--c-raised)]">
        <span className="transition-transform group-open:rotate-90 motion-reduce:transition-none"><Icon name="expand" size={14} /></span>
        {summary}
      </summary>
      <div className="border-t border-[var(--c-border)] p-3">{children}</div>
    </details>
  );
}
