import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@vnote/shared/design";
import { runnableLanguage, useRunner, type RunPhase, type RunResult } from "@vnote/modules/runner/ui";
import { findLanguage } from "./languages";

/** Ejecución de código de un bloque o de la vista completa. La salida vive solo en pantalla, no en el documento. */
export function useCodeRun(language: string) {
  const { t } = useTranslation();
  const runner = useRunner();
  const runnable = runnableLanguage(language, runner);
  const [phase, setPhase] = useState<RunPhase | "idle">("idle");
  const [output, setOutput] = useState<RunResult | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []); // al desmontar, su ejecución no sigue ocupando la cola

  // «Ejecutar» y «Detener» se sustituyen dentro de `group`: el foco pasa de uno a otro si estaba ahí o en su menú.
  const group = useRef<HTMLSpanElement>(null);
  const moveFocus = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const idle = phase === "idle";
  useEffect(() => {
    if (!moveFocus.current) return;
    timer.current = setTimeout(() => {
      moveFocus.current = false;
      group.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    });
  }, [idle]);
  const swapFocus = (fromMenu = false) => {
    if (!fromMenu && !moveFocus.current && !group.current?.contains(document.activeElement)) return;
    // Un movimiento pendiente se repite tras el siguiente cambio: si el código termina en milisegundos, enfocaría un «Detener» a punto de desaparecer.
    clearTimeout(timer.current);
    moveFocus.current = true;
  };

  const run = async (code: string, fromMenu = false) => {
    if (!runner || !runnable) return;
    if (code.trim() === "") { setOutput({ ok: false, stdout: "", stderr: "", ms: 0, error: t("editor.run.empty") }); return; }
    const mine = new AbortController();
    abort.current = mine;
    swapFocus(fromMenu);
    setOutput(null);
    setPhase("running");
    let result: RunResult;
    try {
      result = await runner.run(runnable, code, { onPhase: setPhase, signal: mine.signal });
    } catch (e) {
      result = { ok: false, stdout: "", stderr: "", ms: 0, errorKey: "start", error: e instanceof Error ? e.message : String(e) };
    }
    if (abort.current === mine) abort.current = null;
    swapFocus();
    setPhase("idle");
    setOutput(result);
  };

  return { canRun: Boolean(runner && runnable), runnable, phase, idle, output, group, run, stop: () => abort.current?.abort(), clear: () => setOutput(null) };
}

/** Lo que ocupa el lugar de «Ejecutar» mientras corre. */
export function RunProgress({ runner }: { runner: ReturnType<typeof useCodeRun> }) {
  const { t } = useTranslation();
  return (
    <>
      <span role="status" className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
        {runner.phase === "loading" ? t("editor.run.loading", { language: findLanguage(runner.runnable)?.label ?? runner.runnable }) : t("editor.run.running")}
      </span>
      <Button variant="ghost" size="sm" onClick={runner.stop}>{t("editor.run.stop")}</Button>
    </>
  );
}
