import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { defaultBlockSpecs } from "@blocknote/core";
import { createReactBlockSpec } from "@blocknote/react";
import { CODE_LANGUAGES, findLanguage } from "./code/languages";
import { CODE_THEMES, useCodeTheme, type CodeThemeId } from "./code/codeTheme";
import "./code/code.css";
import { Button, Dropdown, Input, Menu } from "@vnote/shared/design";
import { groupCodeFiles, joinFile, type Block, type CodeFile } from "@vnote/modules/content";
import { RunOutput } from "@vnote/modules/runner/ui";
import { runnableLanguage, useRunner } from "@vnote/modules/runner/ui";
import type { RunPhase, RunResult } from "@vnote/modules/runner/ui";
import { ExplainCodeButton } from "@vnote/modules/assistant/ui";


type CodeBlockEditor = { updateBlock: (id: string, update: { props: { language?: string; file?: string } }) => void; document?: unknown[]; onChange?: (cb: () => void) => (() => void) | void };
type CodeBlock = { id: string; props: { language: string; file?: string } };

/** Archivos de la página (bloques con la misma prop `file`); se recalcula al editar. shortcut: recorre todo el documento en cada cambio, optimizar si hay páginas con cientos de bloques de código. */
function usePageFiles(editor: CodeBlockEditor): Map<string, CodeFile> {
  const read = () => groupCodeFiles((editor.document ?? []) as Block[]);
  const [files, setFiles] = useState(read);
  useEffect(() => {
    const off = editor.onChange?.(() => setFiles(read()));
    return () => { off?.(); };
  }, [editor]); // eslint-disable-line react-hooks/exhaustive-deps
  return files;
}

/** Copia texto al portapapeles; si la API moderna no está disponible usa la selección temporal. */
async function copyText(text: string): Promise<void> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // WebKit sin permiso de portapapeles: se intenta la alternativa.
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  try {
    document.execCommand("copy");
  } finally {
    area.remove();
  }
}

export function CodeBlockView({ block, editor, contentRef }: { block: CodeBlock; editor: CodeBlockEditor; contentRef: (node: HTMLElement | null) => void }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [theme, setTheme] = useCodeTheme();
  const codeRef = useRef<HTMLElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attach = useCallback(
    (node: HTMLElement | null) => {
      codeRef.current = node;
      contentRef(node);
    },
    [contentRef],
  );

  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const copy = async () => {
    await copyText(codeRef.current?.textContent ?? "");
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1500);
  };

  // Ejecución (JavaScript y Python): la salida vive solo en pantalla, no en el documento.
  const runner = useRunner();
  const [phase, setPhase] = useState<RunPhase | "idle">("idle");
  const [output, setOutput] = useState<RunResult | null>(null);
  const files = usePageFiles(editor);
  const fileName = (block.props.file ?? "").trim();
  const file = fileName ? files.get(fileName) : undefined;
  const part = file?.parts.find((p) => p.id === block.id);
  // El primer fragmento define el lenguaje; los demás lo heredan.
  const inherited = file !== undefined && part !== undefined && part.index > 1;
  const effectiveLanguage = inherited ? file.language : block.props.language;
  const runnable = runnableLanguage(effectiveLanguage, runner);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []); // al desmontar, su ejecución no sigue ocupando la cola
  const run = async (whole = true) => {
    const fragment = codeRef.current?.textContent ?? "";
    // «Archivo completo»: une los fragmentos; el de este bloque se toma de la pantalla por si el documento aún no lo refleja.
    const live = groupCodeFiles((editor.document ?? []) as Block[]).get(fileName);
    const code = whole && live ? joinFile({ ...live, parts: live.parts.map((p) => (p.id === block.id ? { ...p, text: fragment } : p)) }) : fragment;
    if (!runner || !runnable || code.trim() === "") return;
    const mine = new AbortController();
    abort.current = mine;
    setOutput(null);
    setPhase("running");
    let result: RunResult;
    try {
      result = await runner.run(runnable, code, { onPhase: setPhase, signal: mine.signal });
    } catch (e) {
      result = { ok: false, stdout: "", stderr: "", ms: 0, errorKey: "start", error: e instanceof Error ? e.message : String(e) };
    }
    if (abort.current === mine) abort.current = null;
    setPhase("idle");
    setOutput(result);
  };

  const found = findLanguage(effectiveLanguage);
  const known = found !== undefined;
  const language = found ? found.value : effectiveLanguage || "text";
  const setFile = (name: string) => {
    const target = name.trim() ? files.get(name.trim()) : undefined;
    editor.updateBlock(block.id, { props: { file: name, ...(target ? { language: target.language } : {}) } });
  };
  const download = () => {
    if (!file) return;
    const url = URL.createObjectURL(new Blob([joinFile(file)], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url; a.download = file.name; a.click();
    URL.revokeObjectURL(url);
  };
  const lines = part ? Array.from({ length: part.text.split("\n").length }, (_, i) => part.startLine + i) : [];
  return (
    <div data-code-block {...(file ? { "data-code-file": file.name } : {})} className={`w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--c-border)] ${file ? "border-l-4 border-l-[var(--c-accent)]" : ""}`}>
      <div contentEditable={false} data-code-bar className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--c-border)] px-3 py-1">
        <div className="flex flex-wrap items-center gap-2">
        <Dropdown
          data-code-language=""
          aria-label={t("editor.codeLanguage")}
          value={language}
          onChange={(e) => {
            // El primer fragmento manda: los demás del archivo guardan el mismo lenguaje (así también se exporta).
            for (const p of part?.index === 1 && file ? file.parts : [{ id: block.id }]) editor.updateBlock(p.id, { props: { language: e.target.value } });
          }}
          disabled={inherited}
          size="sm"
        >
          {CODE_LANGUAGES.map((l) => <option key={l.value} value={l.value}>{l.value === "text" ? t("editor.codeText") : l.label}</option>)}
          {!known && language !== "text" ? <option value={language}>{language}</option> : null}
        </Dropdown>
          <Dropdown
            data-code-theme-select=""
            aria-label={t("editor.codeTheme")}
            value={theme}
            onChange={(e) => setTheme(e.target.value as CodeThemeId)}
            size="sm"
          >
            {CODE_THEMES.map((th) => <option key={th.value} value={th.value}>{th.label}</option>)}
          </Dropdown>
          <Dropdown data-code-mode="" aria-label={t("editor.codeFile.inFile")} value={fileName ? "file" : "standalone"} size="sm"
            onChange={(e) => setFile(e.target.value === "file" ? (files.keys().next().value ?? "archivo") : "")}>
            <option value="standalone">{t("editor.codeFile.standalone")}</option>
            <option value="file">{t("editor.codeFile.inFile")}</option>
          </Dropdown>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {runner && runnable && (phase === "idle"
            ? <>
                <Button variant="primary" size="sm" data-run-code aria-label={t("editor.run.run")} onClick={() => void run()}>▶ {t("editor.run.run")}</Button>
                {file && <Menu label={t("editor.codeFile.runMenu")} icon="collapse" items={[
                  { label: t("editor.codeFile.runFile"), onSelect: () => void run(true) },
                  { label: t("editor.codeFile.runFragment"), onSelect: () => void run(false) },
                  { label: t("editor.codeFile.download"), onSelect: download, icon: "export" },
                ]} />}
              </>
            : <>
                <span role="status" className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{phase === "loading" ? t("editor.run.loading", { language: findLanguage(runnable)?.label ?? runnable }) : t("editor.run.running")}</span>
                <Button variant="ghost" size="sm" aria-label={t("editor.run.stop")} onClick={() => abort.current?.abort()}>{t("editor.run.stop")}</Button>
              </>)}
          <ExplainCodeButton getCode={() => codeRef.current?.textContent ?? ""} language={language} />
          <Button variant="ghost" size="sm" data-copy-code aria-label={t("editor.copyCode")} onClick={() => void copy()}>
            {copied ? t("editor.copied") : t("editor.copy")}
          </Button>
        </div>
      </div>
      {fileName !== "" && (
        <div contentEditable={false} data-code-filebar className="flex items-center gap-2 border-b border-[var(--c-border)] px-3 py-1">
              <Input inline list={`vn-files-${block.id}`} data-code-file-name="" aria-label={t("editor.codeFile.name")} defaultValue={fileName} key={fileName}
                onBlur={(e) => { const v = e.target.value.trim(); if (v !== fileName) setFile(v); }}
                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
              <datalist id={`vn-files-${block.id}`}>{[...files.keys()].map((n) => <option key={n} value={n} />)}</datalist>
              {part && <span data-code-part className="whitespace-nowrap text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{t("editor.codeFile.part", { n: part.index, total: part.total })}</span>}
        </div>
      )}
      <div className="flex">
      {file && <pre aria-hidden data-code-gutter contentEditable={false} className="m-0 select-none whitespace-pre py-3 pl-3 text-right text-[length:var(--text-ui-small-size)] leading-[var(--text-ui-small-line)] text-[var(--c-text-muted)] font-[family-name:var(--font-mono)]">{lines.map((n) => <span key={n} className="block">{n}</span>)}</pre>}
      <pre className="m-0 min-w-0 flex-1 overflow-x-auto p-3 text-[length:var(--text-ui-small-size)] leading-[var(--text-ui-small-line)]">
        <code ref={attach} data-code-content spellCheck={false} className="block whitespace-pre font-[family-name:var(--font-mono)] " />
      </pre>
      </div>
      {output && <RunOutput result={output} onClear={() => setOutput(null)} />}
    </div>
  );
}

const defaultCode = defaultBlockSpecs.codeBlock;

/** Bloque de código con lenguaje y copia (RF-5.6, U-163). Reemplaza al de BlockNote para añadir la cabecera. */
export const codeBlock = createReactBlockSpec(
  {
    type: "codeBlock",
    propSchema: { language: { default: "text" }, file: { default: "" } },
    content: "plain",
  },
  {
    // `meta` va aquí (en la implementación): con `code: true` el texto conserva sus saltos de línea.
    meta: defaultCode.implementation.meta!,
    parse: defaultCode.implementation.parse!,
    parseContent: defaultCode.implementation.parseContent,
    toExternalHTML: ({ block, contentRef }) => (
      <pre>
        <code ref={contentRef} className={`language-${block.props.language}`} data-language={block.props.language} />
      </pre>
    ),
    render: ({ block, editor, contentRef }) => <CodeBlockView block={block} editor={editor} contentRef={contentRef} />,
  },
  // Atajos del bloque de código de BlockNote (entre ellos Shift+Enter para salir); Enter lo atiende antes `codeExtension`.
  defaultCode.extensions,
);
