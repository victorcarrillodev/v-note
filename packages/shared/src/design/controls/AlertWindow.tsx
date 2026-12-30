import { useEffect, useId, type ReactNode } from "react";
import { cx } from "../cx";

/** Ventana de alerta independiente (por ejemplo, una ventana nativa de recordatorio): título, detalle, aviso opcional, acciones y cierre con Escape. */
export function AlertWindow({
  title,
  description,
  alert,
  actions,
  onClose,
  headingAs = "h1",
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  alert?: ReactNode;
  actions: ReactNode;
  onClose?: () => void;
  headingAs?: "h1" | "p";
  className?: string;
}) {
  const titleId = useId();
  const descId = useId();
  useEffect(() => {
    if (!onClose) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  const Heading = headingAs;
  return (
    <div
      role="alertdialog"
      aria-labelledby={titleId}
      {...(description ? { "aria-describedby": descId } : {})}
      className={cx("flex h-screen flex-col justify-between gap-2 bg-[var(--c-canvas)] p-3 text-[var(--c-text)]", className)}
    >
      <div>
        <Heading id={titleId} className="font-semibold">{title}</Heading>
        {description && <p id={descId} className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{description}</p>}
      </div>
      {alert}
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
  );
}
