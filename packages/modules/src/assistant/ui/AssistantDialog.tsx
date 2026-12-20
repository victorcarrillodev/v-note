import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Result } from "@vnote/shared";
import { Button, Dialog, InlineAlert } from "@vnote/shared/design";
import { useToasts } from "@vnote/shared/feedback";

export type AssistantTask<T> = (signal: AbortSignal) => Promise<Result<T>>;

/** Ejecuta una acción del asistente al abrirse y muestra el resultado; cerrar cancela la petición. */
export function AssistantDialog<T>({ title, task, onClose, copyText, actions, children }: {
  title: string; task: AssistantTask<T> | null; onClose: () => void;
  /** Texto que copia «Copiar»; sin él no hay botón. */
  copyText?: (value: T) => string;
  actions?: (value: T) => ReactNode;
  children: (value: T) => ReactNode;
}) {
  const { t } = useTranslation();
  const toasts = useToasts();
  const [state, setState] = useState<{ value: T } | { error: string } | null>(null);
  useEffect(() => {
    if (!task) return;
    const ctrl = new AbortController();
    setState(null);
    void task(ctrl.signal).then((r) => {
      if (ctrl.signal.aborted) return;
      if (r.ok) setState({ value: r.value });
      else if (r.error.code !== "CANCELLED") setState({ error: t(`assistant.errors.${String(r.error.details?.reason ?? "http")}`) });
    });
    return () => ctrl.abort();
  }, [task, t]);
  const value = state && "value" in state ? state.value : null;
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); toasts.add({ key: "assistant-copied", tone: "success", message: t("assistant.copied") }); }
    catch { setState({ error: t("assistant.copyFailed") }); }
  };
  return (
    <Dialog open={task !== null} onOpenChange={(o) => { if (!o) onClose(); }} title={title}
      footer={value !== null && (
        <div className="flex flex-wrap justify-end gap-2">
          {actions?.(value)}
          {copyText && <Button variant="primary" onClick={() => void copy(copyText(value))}>{t("assistant.copy")}</Button>}
        </div>
      )}>
      {state === null && <p role="status" className="text-[length:var(--text-ui-size)] text-[var(--c-text-muted)]">{t("assistant.working")}</p>}
      {state && "error" in state && <InlineAlert tone="error">{state.error}</InlineAlert>}
      {value !== null && children(value)}
    </Dialog>
  );
}
