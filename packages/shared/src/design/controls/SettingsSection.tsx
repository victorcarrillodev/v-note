import { useId, type ReactNode } from "react";

/** Sección de ajustes: título, descripción opcional y los controles alineados debajo. */
export function SettingsSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3 border-b border-[var(--c-border)] py-4 last:border-b-0">
      <div className="flex flex-col gap-1">
        <h3 id={id} className="text-[length:var(--text-component-size)] font-semibold text-[var(--c-text)]">{title}</h3>
        {description && <p className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{description}</p>}
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}
