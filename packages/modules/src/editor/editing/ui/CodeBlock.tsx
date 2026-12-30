import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { defaultBlockSpecs } from "@blocknote/core";
import { createReactBlockSpec } from "@blocknote/react";
import { findLanguage, languageOfFile } from "./code/languages";
import { CodeLanguageField, useLanguageLabel } from "./code/CodeLanguageField";
import { downloadText } from "./code/downloadText";
import { RunProgress, StdinField, useCodeRun } from "./code/codeRun";
import { CodeViewContext } from "./code/CodeViewContext";
import { FileNameField } from "./code/FileNameField";
import { useCaretGuard, type CaretEditor } from "./code/useCaretGuard";
import "./code/codeTheme"; // aplica el tema guardado
import "./code/code.css";
import { Button, IconButton, Menu, SplitButton, type MenuItem } from "@vnote/shared/design";
import { groupCodeFiles, joinFile, type Block, type CodeFile } from "@vnote/modules/content";
import { RunOutput } from "@vnote/modules/runner/ui";
import { ExplainCodeButton } from "@vnote/modules/assistant/ui";


type CodeBlockProps = { language?: string; file?: string; hidden?: boolean };
type CodeBlockEditor = CaretEditor & { updateBlock: (id: string, update: { props: CodeBlockProps }) => void; document?: unknown[]; onChange?: (cb: () => void) => (() => void) | void };
type CodeBlock = { id: string; props: CodeBlockProps & { language: string } };

const ICON_SM = "!h-7 !w-7 shrink-0";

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

type HeaderItems = (MenuItem | "separator")[];

export function CodeBlockView({ block, editor, contentRef }: { block: CodeBlock; editor: CodeBlockEditor; contentRef: (node: HTMLElement | null) => void }) {
  const { t } = useTranslation();
  const openView = useContext(CodeViewContext);
  const [copied, setCopied] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [naming, setNaming] = useState<"new" | "rename" | null>(null);
  const [peek, setPeek] = useState(false); // «Mostrar» en una página bloqueada: solo en pantalla, no se guarda
  const codeRef = useRef<HTMLElement | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const fileMenu = useRef<HTMLSpanElement>(null);
  const focusNext = useRef<typeof bar | typeof fileMenu | null>(null);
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

  const editable = editor.isEditable !== false;
  const files = usePageFiles(editor);
  const fileName = (block.props.file ?? "").trim();
  const file = fileName ? files.get(fileName) : undefined;
  const part = file?.parts.find((p) => p.id === block.id);
  const label = part ? t("editor.codeFile.label", { name: fileName, n: part.index, total: part.total }) : fileName || t("editor.codeFile.standalone");
  const labelAria = part ? t("editor.codeFile.labelAria", { name: fileName, n: part.index, total: part.total }) : label;
  const hidden = block.props.hidden === true && !peek;
  useCaretGuard(editor, block.id, hidden ? "hidden" : collapsed ? "collapsed" : "visible", () => setCollapsed(false));

  // El primer fragmento define el lenguaje; los demás lo heredan.
  const inherited = file !== undefined && part !== undefined && part.index > 1;
  const effectiveLanguage = inherited ? file.language : block.props.language;
  const found = findLanguage(effectiveLanguage);
  const language = found ? found.value : effectiveLanguage || "text";
  const languageLabel = useLanguageLabel();

  const runner = useCodeRun(effectiveLanguage);
  const { canRun, output } = runner;
  const run = (whole = true, fromMenu = false) => {
    const fragment = codeRef.current?.textContent ?? "";
    // «Archivo completo»: une los fragmentos; el de este bloque se toma de la pantalla por si el documento aún no lo refleja.
    const live = groupCodeFiles((editor.document ?? []) as Block[]).get(fileName);
    const code = whole && live ? joinFile({ ...live, parts: live.parts.map((p) => (p.id === block.id ? { ...p, text: fragment } : p)) }) : fragment;
    setCollapsed(false); // colapsado no se vería la salida
    void runner.run(code, fromMenu);
  };

  /** Todos los cambios en un solo paso deshacible. */
  const update = (ids: readonly { id: string }[], props: CodeBlockProps) => {
    const apply = () => { for (const { id } of ids) editor.updateBlock(id, { props }); };
    if (editor.transact) editor.transact(apply);
    else apply();
  };
  const setFile = (name: string) => {
    // Un archivo existente impone su lenguaje; uno nuevo lo toma de su extensión.
    const adopted = files.get(name)?.language ?? languageOfFile(name);
    update([block], { file: name, ...(adopted ? { language: adopted } : {}) });
  };
  const named = (name: string | null, refocus: boolean) => {
    if (name && naming === "new") setFile(name);
    else if (name && file && name !== fileName) update(file.parts, { file: name });
    setNaming(null);
    if (refocus) focusNext.current = fileMenu;
  };
  const setHidden = (value: boolean) => {
    focusNext.current = bar;
    if (editable) update([block], { hidden: value });
    setPeek(!editable && !value);
  };
  // El control que tenía el foco se sustituye por otro: pasa al primer botón del grupo nuevo, ya pintado y con el menú cerrado.
  useEffect(() => {
    const group = focusNext.current;
    focusNext.current = null;
    if (group) setTimeout(() => group.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus());
  }, [naming, hidden]);

  const downloadItem: MenuItem = { label: t("editor.codeFile.download"), onSelect: () => { if (file) downloadText(file.name, joinFile(file)); } };
  const fileItems: HeaderItems = [
    { label: t("editor.codeFile.standalone"), checked: !fileName, onSelect: () => { if (fileName) setFile(""); } },
    "separator",
    ...[...files.values()].map((f): MenuItem => ({
      label: f.name, checked: f.name === fileName, hint: `${languageLabel(f.language)} · ${t("editor.codeFile.fragments", { count: f.parts.length })}`,
      onSelect: () => { if (f.name !== fileName) setFile(f.name); },
    })),
    ...(files.size ? ["separator" as const] : []),
    { label: t("editor.codeFile.newFile"), icon: "create", onSelect: () => setNaming("new") },
  ];
  const moreItems: HeaderItems = [
    ...(canRun && editable && runner.runnable !== "python" ? [{ label: t(runner.showStdin ? "editor.run.hideStdin" : "editor.run.showStdin"), onSelect: () => { setCollapsed(false); runner.setShowStdin((v) => !v); } }] : []),
    ...(file && editable ? [
      { label: t("editor.codeFile.rename"), onSelect: () => setNaming("rename") },
      { label: t("editor.codeFile.hide"), onSelect: () => setHidden(true) },
    ] : []),
    ...(file && !canRun ? [downloadItem] : []),
  ];
  if (openView) moreItems.push(...(moreItems.length ? ["separator" as const] : []), { label: t("editor.codeFile.settings"), onSelect: () => openView(block.id, { settings: true }) });

  const lines = part ? Array.from({ length: part.text.split("\n").length }, (_, i) => part.startLine + i) : [];
  const title = (
    <span className="min-w-0 truncate px-1 font-medium" {...(openView ? { onDoubleClick: () => openView(block.id) } : {})}>
      <span data-code-part aria-hidden="true">{hidden ? t("editor.codeFile.hiddenLabel", { label }) : label}</span>
      <span className="sr-only">{hidden ? t("editor.codeFile.hiddenLabel", { label: labelAria }) : labelAria}</span>
    </span>
  );
  return (
    <div data-code-block {...(file ? { "data-code-file": file.name } : {})} className={`w-full overflow-hidden rounded-[var(--radius-md)] border border-[var(--c-border)] ${hidden ? "border-dashed" : ""} ${file ? "border-l-4 border-l-[var(--c-accent)] [border-left-style:solid]" : ""}`}>
      {hidden ? (
        <div ref={bar} contentEditable={false} data-code-bar onMouseDown={(e) => e.stopPropagation()} className="flex min-h-8 items-center justify-between gap-2 px-2 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
          {title}
          <Button variant="ghost" size="sm" aria-label={t("editor.codeFile.showAria", { label: labelAria })} onClick={() => setHidden(false)}>{t("editor.codeFile.show")}</Button>
        </div>
      ) : (
        <div ref={bar} contentEditable={false} data-code-bar onMouseDown={(e) => e.stopPropagation()} className={`@container flex min-h-9 flex-wrap items-center gap-1 bg-[var(--c-card)] px-2 py-1 text-[length:var(--text-ui-small-size)] text-[var(--c-text)] ${collapsed ? "" : "border-b border-[var(--c-border)]"}`}>
          {/* Un solo grupo que cede ancho: un nombre largo se recorta y las acciones bajan de fila solo si el bloque es estrecho. */}
          <div className={`flex min-w-0 flex-1 basis-60 items-center gap-1 ${naming ? "flex-wrap" : ""}`}>
            <IconButton icon={collapsed ? "expand" : "collapse"} label={t(collapsed ? "editor.codeFile.expand" : "editor.codeFile.collapse")} aria-expanded={!collapsed} className={ICON_SM} onClick={() => setCollapsed(!collapsed)} />
            {naming && editable
              ? <FileNameField key={naming} value={naming === "rename" ? fileName : ""} names={[...files.keys()]} onDone={named} />
              : <span ref={fileMenu} className="inline-flex min-w-0 items-center">
                  {title}
                  {editable && <Menu label={t("editor.codeFile.menu", { name: label })} icon="collapse" items={fileItems} triggerClassName={ICON_SM} />}
                </span>}
            <CodeLanguageField
              language={effectiveLanguage} disabled={inherited}
              // El primer fragmento manda: los demás del archivo guardan el mismo lenguaje (así también se exporta).
              {...(editable ? { onChange: (value: string) => update(part?.index === 1 && file ? file.parts : [block], { language: value }) } : {})}
            />
            {collapsed && <span className="shrink-0 px-1 text-[var(--c-text-muted)] @max-xs:hidden">{t("editor.codeFile.lines", { count: (codeRef.current?.textContent ?? "").split("\n").length })}</span>}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {canRun && (
              <span ref={runner.group} className="inline-flex items-center gap-1">
                {runner.idle
                  ? file
                    ? <SplitButton label={t("editor.run.run")} onClick={() => run()} menuLabel={t("editor.codeFile.runMenu")} items={[
                        { label: t("editor.codeFile.runFragment"), onSelect: () => run(false, true) },
                        { label: t("editor.codeFile.runFile"), onSelect: () => run(true, true) },
                        downloadItem,
                      ]} />
                    : <Button size="sm" onClick={() => run()}>{t("editor.run.run")}</Button>
                  : <RunProgress runner={runner} />}
              </span>
            )}
            {openView && <IconButton icon="fullscreen" label={t("editor.codeFile.open")} data-code-open="" className={ICON_SM} onClick={() => openView(block.id)} />}
            <IconButton icon={copied ? "check" : "copy"} label={t(copied ? "editor.copied" : "editor.copyCode")} data-copy-code className={ICON_SM} onClick={() => void copy()} />
            <ExplainCodeButton getCode={() => codeRef.current?.textContent ?? ""} language={language} />
            {moreItems.length > 0 && <Menu label={t("editor.codeFile.more")} items={moreItems} triggerClassName={ICON_SM} />}
          </div>
          <span role="status" className="sr-only">{copied && t("editor.copied")}</span>
          <span role="status" className="sr-only">{output?.ok && t("editor.run.finished", { ms: output.ms })}</span>
        </div>
      )}
      {/* Se oculta sin desmontarse: el editor escribe en `data-code-content`. */}
      <div hidden={hidden || collapsed}>
        <div data-code-area className="flex">
          {file && <pre aria-hidden data-code-gutter contentEditable={false} className="m-0 select-none whitespace-pre py-3 pl-3 text-right text-[length:var(--text-ui-small-size)] leading-[var(--text-ui-small-line)] text-[var(--c-text-muted)] font-[family-name:var(--font-mono)]">{lines.map((n) => <span key={n} className="block">{n}</span>)}</pre>}
          <pre className="m-0 min-w-0 flex-1 overflow-x-auto p-3 text-[length:var(--text-ui-small-size)] leading-[var(--text-ui-small-line)]">
            <code ref={attach} data-code-content spellCheck={false} className="block whitespace-pre font-[family-name:var(--font-mono)] " />
          </pre>
        </div>
        {canRun && <StdinField runner={runner} onRun={() => run()} />}
        {output && <RunOutput result={output} onClear={runner.clear} onSubmitInput={runner.awaitingInput ? runner.submitInput : undefined} onSendEof={runner.awaitingInput ? runner.sendEof : undefined} />}
      </div>
    </div>
  );
}

const defaultCode = defaultBlockSpecs.codeBlock;

/** Bloque de código con lenguaje y copia (RF-5.6, U-163). Reemplaza al de BlockNote para añadir la cabecera. */
export const codeBlock = createReactBlockSpec(
  {
    type: "codeBlock",
    propSchema: { language: { default: "text" }, file: { default: "" }, hidden: { default: false } },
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
