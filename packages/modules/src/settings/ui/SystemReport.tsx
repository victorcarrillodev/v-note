import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Dialog, InlineAlert } from "@vnote/shared/design";
import { useToasts } from "@vnote/shared/feedback";
import { formatReport } from "../domain/systemReport";
import type { SystemInfoPort } from "../ports/systemInfo";

/** RF-10/RF-11: muestra el diagnóstico del equipo y lo copia como texto plano. Se lee cada vez que se abre. */
export function SystemReport({ open, onOpenChange, port }: { open: boolean; onOpenChange: (o: boolean) => void; port: SystemInfoPort }) {
  const { t } = useTranslation();
  const toasts = useToasts();
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    setText(null);
    setFailed(false);
    setCopyFailed(false);
    port.read().then(
      (info) => { if (alive) setText(formatReport(info)); },
      () => { if (alive) setFailed(true); },
    );
    return () => { alive = false; };
  }, [open, port]);

  const copy = async () => {
    if (!text) return;
    setCopyFailed(false);
    try {
      await navigator.clipboard.writeText(text);
      toasts.add({ key: "system-report-copied", tone: "success", message: t("systemReport.copied") });
    } catch {
      setCopyFailed(true);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("systemReport.title")}
      description={t("systemReport.hint")}
      footer={<Button variant="primary" disabled={!text} onClick={() => void copy()}>{t("systemReport.copy")}</Button>}
    >
      {failed && <InlineAlert tone="error">{t("systemReport.failed")}</InlineAlert>}
      {copyFailed && <InlineAlert tone="error">{t("systemReport.copyFailed")}</InlineAlert>}
      {!failed && !text && <p role="status" className="text-[length:var(--text-ui-size)] text-[var(--c-text-muted)]">{t("systemReport.loading")}</p>}
      {text && <pre className="overflow-x-auto whitespace-pre-wrap rounded-[var(--radius-md)] bg-[var(--c-raised)] p-3 font-mono text-[length:var(--text-ui-small-size)] text-[var(--c-text)]">{text}</pre>}
    </Dialog>
  );
}
