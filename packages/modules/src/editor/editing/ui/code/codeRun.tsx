import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AreaInput, Button } from "@vnote/shared/design";
import { runnableLanguage, useRunner, type RunOptions, type RunPhase, type RunResult } from "@vnote/modules/runner/ui";
import { findLanguage } from "./languages";

const INPUT_PATTERN = /\binput\s*\(|sys\.stdin|\bcin\b|\bscanf\b|Scanner\s*\(|fmt\.Scan|\bread\s+/;
export const codeUsesInput = (code: string): boolean => INPUT_PATTERN.test(code);

type InteractiveSession = { code: string; lines: string[]; seed: number };

const splitStdinLines = (raw: string): string[] => {
  const norm = raw.replace(/\r\n?/g, "\n");
  if (norm === "") return [];
  return norm.endsWith("\n") ? norm.slice(0, -1).split("\n") : norm.split("\n");
};

/** Ejecución de código de un bloque o de la vista completa. La salida vive solo en pantalla, no en el documento. */
export function useCodeRun(language: string) {
  const { t } = useTranslation();
  const runner = useRunner();
  const runnable = runnableLanguage(language, runner);
  const [phase, setPhase] = useState<RunPhase | "idle">("idle");
  const [output, setOutput] = useState<RunResult | null>(null);
  const [stdin, setStdin] = useState("");
  const [showStdin, setShowStdin] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const session = useRef<InteractiveSession | null>(null);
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

  const execute = async (code: string, opts: RunOptions, fromMenu = false) => {
    if (!runner || !runnable) return;
    const mine = new AbortController();
    abort.current = mine;
    swapFocus(fromMenu);
    setOutput(null);
    setPhase("running");
    let result: RunResult;
    try {
      result = await runner.run(runnable, code, { ...opts, onPhase: setPhase, signal: mine.signal });
    } catch (e) {
      result = { ok: false, stdout: "", stderr: "", ms: 0, errorKey: "start", error: e instanceof Error ? e.message : String(e) };
    }
    if (abort.current === mine) abort.current = null;
    if (result.needsInput && runnable !== "python") setShowStdin(true);
    if (!result.needsInput || result.error) session.current = null;
    swapFocus();
    setPhase("idle");
    setOutput(result);
  };

  const run = async (code: string, fromMenu = false) => {
    if (!runner || !runnable) return;
    if (code.trim() === "") {
      session.current = null;
      setOutput({ ok: false, stdout: "", stderr: "", ms: 0, error: t("editor.run.empty") });
      return;
    }
    if (runnable === "python") {
      const seed = Math.floor(Math.random() * 2 ** 31);
      const initialLines = splitStdinLines(stdin);
      session.current = { code, lines: initialLines, seed };
      const initialStdin = initialLines.length > 0 ? `${initialLines.join("\n")}\n` : "";
      await execute(
        code,
        {
          interactiveInput: true,
          randomSeed: seed,
          ...(initialStdin !== "" ? { stdin: initialStdin } : {}),
        },
        fromMenu,
      );
      return;
    }
    session.current = null;
    if (codeUsesInput(code)) setShowStdin(true);
    await execute(code, stdin !== "" ? { stdin } : {}, fromMenu);
  };

  const submitInput = (line: string) => {
    const cur = session.current;
    if (!cur || runnable !== "python") return;
    const nextLines = [...cur.lines, line];
    session.current = { ...cur, lines: nextLines };
    void execute(cur.code, {
      interactiveInput: true,
      randomSeed: cur.seed,
      stdin: `${nextLines.join("\n")}\n`,
    });
  };

  const sendEof = () => {
    const cur = session.current;
    if (!cur || runnable !== "python") return;
    const accumulated = cur.lines.length > 0 ? `${cur.lines.join("\n")}\n` : "";
    session.current = null;
    void execute(cur.code, {
      interactiveInput: false,
      randomSeed: cur.seed,
      ...(accumulated !== "" ? { stdin: accumulated } : {}),
    });
  };

  const awaitingInput = Boolean(output?.needsInput && !output.error && runnable === "python" && session.current);

  return {
    canRun: Boolean(runner && runnable),
    runnable,
    phase,
    idle,
    output,
    stdin,
    setStdin,
    showStdin,
    setShowStdin,
    awaitingInput,
    submitInput,
    sendEof,
    group,
    run,
    stop: () => { session.current = null; abort.current?.abort(); },
    clear: () => { session.current = null; setOutput(null); },
  };
}

/** Entrada estándar opcional para programas que usan `input()` / `stdin` en lote. */
export function StdinField({ runner, onRun }: { runner: ReturnType<typeof useCodeRun>; onRun: () => void }) {
  const { t } = useTranslation();
  if (!runner.showStdin) return null;
  return (
    <div contentEditable={false} data-run-stdin className="border-t border-[var(--c-border)] bg-[var(--c-raised)] px-3 py-2">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[length:var(--text-note-size)] font-medium text-[var(--c-text-muted)]">{t("editor.run.stdinLabel")}</span>
        <Button variant="ghost" size="sm" onClick={() => runner.setShowStdin(false)}>{t("editor.run.hideStdin")}</Button>
      </div>
      <AreaInput
        aria-label={t("editor.run.stdinLabel")}
        placeholder={t("editor.run.stdinPlaceholder")}
        rows={2}
        value={runner.stdin}
        onChange={(e) => runner.setStdin(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.getModifierState?.("AltGraph")) { e.preventDefault(); onRun(); }
        }}
        className="font-[family-name:var(--font-mono)] text-[length:var(--text-ui-small-size)]"
      />
    </div>
  );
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
