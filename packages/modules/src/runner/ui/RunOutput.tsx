import { useEffect, useRef, useState } from "react";
import { Button, Input } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import type { RunResult } from "./types";

/** Salida de una ejecución: texto, valor de la última expresión, error, entrada interactiva y duración. No se guarda en el documento. */
export function RunOutput({
  result,
  onClear,
  onSubmitInput,
  onSendEof,
}: {
  result: RunResult;
  onClear: () => void;
  onSubmitInput?: ((line: string) => void) | undefined;
  onSendEof?: (() => void) | undefined;
}) {
  const { t } = useTranslation();
  const [line, setLine] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const interactive = Boolean(result.needsInput && !result.error && onSubmitInput);

  useEffect(() => {
    if (interactive) {
      setLine("");
      inputRef.current?.focus();
    }
  }, [interactive, result]);

  // Los avisos propios (tiempo, detenido, salida larga) se traducen; el resto es el mensaje del intérprete tal cual.
  const message = result.timedOut && result.limitMs !== undefined ? t("editor.run.timedOut", { seconds: Math.round(result.limitMs / 1000) })
    : result.cancelled ? t("editor.run.cancelled")
    : result.truncated ? t("editor.run.tooLong")
    : interactive ? undefined
    : result.needsInput ? t("editor.run.needsInput")
    : result.errorKey ? t(`editor.run.errors.${result.errorKey}`, { detail: result.error ?? "" })
    : result.exitCode !== undefined && result.exitCode !== 0 && !result.ok ? t("editor.run.exitCode", { code: result.exitCode })
    : result.error;
  return (
    <div contentEditable={false} data-run-output className="border-t border-[var(--c-border)] bg-[var(--c-raised)] px-3 py-2 text-[length:var(--text-ui-small-size)]">
      {result.html !== undefined && <iframe title={t("editor.run.preview")} sandbox="" srcDoc={result.html} data-run-preview className="h-64 w-full rounded-[var(--radius-base)] border border-[var(--c-border)] [color-scheme:light] bg-[var(--c-card)]" />}
      {result.stdout !== "" && <pre className="m-0 whitespace-pre-wrap font-[family-name:var(--font-mono)]">{result.stdout}</pre>}
      {result.stderr !== "" && <pre className="m-0 whitespace-pre-wrap font-[family-name:var(--font-mono)] text-[var(--c-warning)]">{result.stderr}</pre>}
      {result.value !== undefined && <p className="m-0 font-[family-name:var(--font-mono)]">{t("editor.run.value")} {result.value}</p>}
      {interactive && onSubmitInput && (
        <form
          data-run-interactive-input
          className="mt-1.5 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const next = line;
            setLine("");
            onSubmitInput(next);
          }}
        >
          <span role="status" className="sr-only">{t("editor.run.waitingInput")}</span>
          <Input
            ref={inputRef}
            aria-label={result.inputPrompt || t("editor.run.stdinLabel")}
            placeholder={t("editor.run.inputPlaceholder")}
            value={line}
            onChange={(e) => setLine(e.target.value)}
            className="min-w-40 flex-1 font-[family-name:var(--font-mono)] text-[length:var(--text-ui-small-size)]"
          />
          <Button type="submit" variant="primary" size="sm">{t("editor.run.sendInput")}</Button>
          {onSendEof && <Button type="button" variant="ghost" size="sm" onClick={onSendEof}>{t("editor.run.sendEof")}</Button>}
        </form>
      )}
      {message && <p role="alert" className="m-0 font-[family-name:var(--font-mono)] text-[var(--c-danger)]">{message}</p>}
      {/* Pegado abajo: con una salida larga en un panel con desplazamiento, «Limpiar» sigue a la vista. */}
      <div className="sticky bottom-0 -mb-2 mt-1 bg-[var(--c-raised)] pb-2 flex items-center justify-between text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
        <span>{t("editor.run.took", { ms: result.ms })}</span>
        <Button variant="ghost" size="sm" className="underline" onClick={onClear}>{t("editor.run.clear")}</Button>
      </div>
    </div>
  );
}
