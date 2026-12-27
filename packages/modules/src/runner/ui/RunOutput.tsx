import { Button } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import type { RunResult } from "./types";

/** Salida de una ejecución: texto, valor de la última expresión, error y duración. No se guarda en el documento. */
export function RunOutput({ result, onClear }: { result: RunResult; onClear: () => void }) {
  const { t } = useTranslation();
  // Los avisos propios (tiempo, detenido, salida larga) se traducen; el resto es el mensaje del intérprete tal cual.
  const message = result.timedOut && result.limitMs !== undefined ? t("editor.run.timedOut", { seconds: Math.round(result.limitMs / 1000) })
    : result.cancelled ? t("editor.run.cancelled")
    : result.truncated ? t("editor.run.tooLong")
    : result.errorKey ? t(`editor.run.errors.${result.errorKey}`, { detail: result.error ?? "" })
    : result.exitCode !== undefined && result.exitCode !== 0 && !result.ok ? t("editor.run.exitCode", { code: result.exitCode })
    : result.error;
  return (
    <div contentEditable={false} data-run-output className="border-t border-[var(--c-border)] bg-[var(--c-raised)] px-3 py-2 text-[length:var(--text-ui-small-size)]">
      {result.html !== undefined && <iframe title={t("editor.run.preview")} sandbox="" srcDoc={result.html} data-run-preview className="h-64 w-full rounded border border-[var(--c-border)] [color-scheme:light] bg-[var(--c-card)]" />}
      {result.stdout !== "" && <pre className="m-0 whitespace-pre-wrap font-[family-name:var(--font-mono)]">{result.stdout}</pre>}
      {result.stderr !== "" && <pre className="m-0 whitespace-pre-wrap font-[family-name:var(--font-mono)] text-[var(--c-warning)]">{result.stderr}</pre>}
      {result.value !== undefined && <p className="m-0 font-[family-name:var(--font-mono)]">{t("editor.run.value")} {result.value}</p>}
      {message && <p role="alert" className="m-0 font-[family-name:var(--font-mono)] text-[var(--c-danger)]">{message}</p>}
      {/* Pegado abajo: con una salida larga en un panel con desplazamiento, «Limpiar» sigue a la vista. */}
      <div className="sticky bottom-0 -mb-2 mt-1 bg-[var(--c-raised)] pb-2 flex items-center justify-between text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
        <span>{t("editor.run.took", { ms: result.ms })}</span>
        <Button variant="ghost" size="sm" className="underline" onClick={onClear}>{t("editor.run.clear")}</Button>
      </div>
    </div>
  );
}
