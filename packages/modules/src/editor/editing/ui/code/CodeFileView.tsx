/** Vista de archivo completo (spec 018 §4, RF-45 a RF-60): la capa React sobre `fileEditor.ts`. La página no cambia hasta cerrar. */
import { useEffect, useId, useLayoutEffect, useReducer, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { TextSelection, type Command, type EditorState } from "prosemirror-state";
import { Button, Chip, FullScreenDialog, Icon, IconButton, InlineAlert, Menu, Popover, Tabs, detectPlatform, type MenuItem } from "@vnote/shared/design";
import { codeFileOf, currentCodeFile, groupCodeFiles, sameCodeFile, type Block, type CodeFile, type CodeFileChange } from "@vnote/modules/content";
import { RunOutput } from "@vnote/modules/runner/ui";
import { comboFromEvent } from "@vnote/modules/settings";
import { formatCombo } from "@vnote/modules/settings/ui";
import type { LooseEditor } from "../looseEditor";
import { applyCodeFiles } from "./applyCodeFiles";
import { CodeFindBar, type CodeBar, type CodeSearch } from "./CodeFindBar";
import { CodeLanguageField } from "./CodeLanguageField";
import { CodeViewSettingsPanel } from "./CodeViewSettingsPanel";
import { RunProgress, StdinField, useCodeRun } from "./codeRun";
import { useCodeViewSettings } from "./codeViewSettings";
import { downloadText } from "./downloadText";
import { createFileEditor, fileFragments, fileStatus, fileText, selectedText, type FileEditor } from "./fileEditor";
import * as commands from "./fileCommands";
import { baseOf, placeOf } from "./fileModel";
import { fileKey, type FileNotice } from "./fileState";
import { FileNameField } from "./FileNameField";
import { FragmentBar, type FragmentActions } from "./FragmentBar";
import { languageOfFile } from "./languages";

/** Un archivo por pestaña. `name` es el nombre que le puso la persona, si lo cambió; `state` guarda texto, cursor, historial y la versión de la página de la que parten los cambios. */
interface OpenFile { readonly key: string; readonly name: string | null; readonly state: EditorState }
const openedOf = (f: OpenFile): CodeFile => baseOf(f.state.doc).opened!;
/** Al deshacer un «Recargar» que trajo otro nombre, vuelve el anterior. */
const fileName = (f: OpenFile): string => f.name ?? openedOf(f).name;

const ICON_SM = "!h-7 !w-7 shrink-0";
const MESSAGE_MS = 6000;
/** La misma pausa con la que la página guarda lo suyo (`DocSession`). */
const DRAFT_MS = 300;
/** Distancia al borde desde la que arrastrar desplaza el código. */
const EDGE_PX = 32;

/** Pestañas que ofrece la página: el bloque de origen, si es independiente, y todos los archivos con nombre. */
function pageFiles(editor: LooseEditor, blockId: string): CodeFile[] {
  const blocks = editor.document as Block[];
  const own = codeFileOf(blocks, blockId);
  return [...(own && !own.name ? [own] : []), ...groupCodeFiles(blocks).values()];
}
const isChanged = (f: OpenFile): boolean => openedOf(f).parts.length === 0 || fileName(f) !== openedOf(f).name || fileStatus(f.state).changed;
/** Tras el cierre del menú o el cambio de pantalla en curso: si no, el menú recupera el foco. */
const later = (action: () => void) => { setTimeout(action); };

/**
 * `editor` es `null` mientras la página se vuelve a cargar (sincronización): la vista sigue abierta con lo escrito.
 * Los cambios se aplican al cerrar y también si la vista se desmonta sin cerrarse (cambiar de página). Hasta entonces `onDraft` los recibe
 * para guardarlos como borrador, y `null` cuando ya no hacen falta: se aplicaron o la vista volvió a quedar sin cambios.
 */
export function CodeFileView({ editor, blockId, settingsOpen, readOnly, onDraft, onClose }: { editor: LooseEditor | null; blockId: string; settingsOpen: boolean; readOnly: boolean; onDraft?: (changes: readonly CodeFileChange[] | null) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const helpId = useId();
  const [settings] = useCodeViewSettings();
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  // Fuera del estado de React: el motor escribe aquí en cada transacción y al desmontar hay que leer lo último.
  const session = useRef<{ files: readonly OpenFile[]; active: string }>({ files: [], active: "" });
  const api = useRef<FileEditor | null>(null);
  const page = useRef<LooseEditor | null>(editor);
  page.current = editor;
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const [separators, setSeparators] = useState<ReadonlyMap<string, HTMLElement>>(new Map());
  const [naming, setNaming] = useState<"new" | "rename" | null>(null);
  const [bar, setBar] = useState<CodeBar | null>(null);
  const [search, setSearch] = useState<CodeSearch>({ query: "", matchCase: false });
  const [showSettings, setShowSettings] = useState(false);
  const [message, setMessage] = useState("");
  const [seen, setSeen] = useState<readonly CodeFile[]>(() => (editor ? pageFiles(editor, blockId) : []));
  const [external, setExternal] = useState(false);
  const [closing, setClosing] = useState(false);
  const zones = { bar: useRef<HTMLDivElement>(null), output: useRef<HTMLDivElement>(null), status: useRef<HTMLDivElement>(null) };
  const findInput = useRef<HTMLInputElement>(null);
  const created = useRef(0);
  const applied = useRef(false);
  const locked = useRef(readOnly);
  locked.current = readOnly;
  /** Borrador guardado en esta vista, para no repetirlo; `null` si no hay ninguno. */
  const draft = useRef<string | null>(null);
  const draftTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const { files, active } = session.current;
  const file = files.find((f) => f.key === active);
  const status = file && fileStatus(file.state);
  const nameOf = (f: OpenFile | undefined) => (f && fileName(f)) || t("editor.codeFile.standalone");
  const name = nameOf(file);
  /** Vacío si es un bloque independiente. */
  const ownName = file ? fileName(file) : "";
  const runner = useCodeRun(status?.language ?? "");

  const changes = (): CodeFileChange[] => session.current.files.map((f) => ({ opened: openedOf(f), fragments: fileFragments(f.state), name: fileName(f), language: fileStatus(f.state).language }));
  /** Guarda el borrador si cambió desde la última vez; sin cambios en la vista, lo borra. */
  const storeDraft = () => {
    clearTimeout(draftTimer.current);
    if (applied.current) return;
    const list = session.current.files.some(isChanged) ? changes() : null;
    const next = list && JSON.stringify(list);
    if (next === draft.current) return;
    draft.current = next;
    onDraft?.(list);
  };
  const update = (next: Partial<typeof session.current>) => {
    session.current = { ...session.current, ...next };
    clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(storeDraft, DRAFT_MS);
    redraw();
  };
  const patchActive = (patch: Partial<OpenFile>) => update({ files: session.current.files.map((f) => (f.key === session.current.active ? { ...f, ...patch } : f)) });
  const fragmentsOf = (f: CodeFile) => f.parts.map(({ id, text }) => ({ id, text, hidden: page.current?.getBlock(id)?.props.hidden === true }));
  const openFile = (engine: FileEditor, opened: CodeFile): OpenFile => ({ key: `file-${++created.current}`, name: null, state: engine.create(fragmentsOf(opened), opened.language, opened) });
  const focusEditor = () => later(() => api.current?.view.focus());
  const act = (command: Command) => { api.current?.run(command); focusEditor(); };

  const notify = (notice: FileNotice) => {
    const total = "total" in notice ? notice.total : 0;
    setMessage(
      notice.type === "split" ? t("editor.codeView.splitDone", { total })
      : notice.type === "join" ? t("editor.codeView.joinDone", { total })
      : notice.type === "move" ? t("editor.codeView.moveDone", { n: notice.from + 1, to: notice.to + 1, total })
      : notice.type === "replace" ? t("editor.codeView.replaced", { count: notice.count })
      : t(notice.type === "boundary" ? "editor.codeView.boundary" : "editor.codeView.noComment"),
    );
  };
  useEffect(() => { const timer = setTimeout(() => setMessage(""), MESSAGE_MS); return () => clearTimeout(timer); }, [message]);
  const { output } = runner;
  useEffect(() => {
    if (output?.ok) setMessage(t("editor.run.finished", { ms: output.ms }));
    else if (output) zones.output.current?.scrollTo?.(0, zones.output.current.scrollHeight); // el error va al final: con una salida larga no se vería
  }, [output, t]); // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (!host) return;
    const engine = createFileEditor(host, {
      indent: settings.indent, boundaries: settings.boundaries, readOnly, label: "", describedBy: helpId,
      labels: {
        completions: t("editor.codeSuggestions"),
        fold: (line) => t("editor.codeView.foldLine", { line }),
        unfold: (line) => t("editor.codeView.unfoldLine", { line }),
        folded: (count) => `⋯ ${t("editor.codeFile.lines", { count })}`,
      },
      onChange: (state) => patchActive({ state }),
      onNotice: notify,
      onSeparator: (key, el) => setSeparators((all) => { const next = new Map(all); if (el) next.set(key, el); else next.delete(key); return next; }),
    });
    api.current = engine;
    const list = seen.map((f) => openFile(engine, f));
    const first = list.find((f) => openedOf(f).parts.some((p) => p.id === blockId)) ?? list[0];
    if (!first) { onClose(); return; }
    session.current = { files: list, active: first.key };
    engine.show(first.state);
    engine.view.focus();
    // El cursor, en el fragmento desde el que se abrió.
    const { doc, tr } = engine.view.state;
    const at = placeOf(doc, Math.max(0, openedOf(first).parts.findIndex((p) => p.id === blockId))).start;
    engine.view.dispatch(tr.setSelection(TextSelection.create(doc, at)).scrollIntoView());
    return () => { engine.destroy(); api.current = null; };
  }, [host]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api.current?.configure({ indent: settings.indent, boundaries: settings.boundaries, readOnly, label: t("editor.codeView.editor", { name }) });
  }, [host, settings.indent, settings.boundaries, readOnly, name, t]);
  // Desplegados ya con la vista en su sitio: abiertos desde el primer dibujo, el foco inicial de la vista los cerraría.
  useEffect(() => { if (settingsOpen) later(() => setShowSettings(true)); }, [settingsOpen]);

  // ——— Aplicar y cerrar (RF-53) ———
  const apply = () => {
    storeDraft(); // si no se puede aplicar ahora, queda para cuando la página se abra o se desbloquee
    if (applied.current || !page.current || locked.current) return;
    applyCodeFiles(page.current, changes());
    if (draft.current !== null) onDraft?.(null);
    draft.current = null;
  };
  // De diseño y no pasivo: debe correr antes de que se desmonte el editor de la página.
  useLayoutEffect(() => () => apply(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const close = () => {
    if (!page.current) { setClosing(true); return; } // la página se está recargando: se cierra en cuanto vuelva
    apply();
    applied.current = true;
    onClose();
  };
  useEffect(() => { if (closing && editor) close(); }, [closing, editor]); // eslint-disable-line react-hooks/exhaustive-deps
  // Al recargar o cerrar la ventana no se aplica a la página: ese guardado es largo y se corta a medias. El borrador es una sola escritura.
  useEffect(() => {
    window.addEventListener("pagehide", storeDraft);
    return () => window.removeEventListener("pagehide", storeDraft);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ——— Cambios externos (RF-60): nada de la vista toca la página, así que toda diferencia viene de fuera ———
  useEffect(() => {
    if (!editor) return;
    const check = () => {
      const now = pageFiles(editor, blockId);
      setExternal(now.length !== seen.length || now.some((f, i) => !sameCodeFile(f, seen[i])));
    };
    check();
    return editor.onChange(check);
  }, [editor, blockId, seen]);

  const reload = () => {
    const engine = api.current;
    if (!editor || !engine) return;
    const next: OpenFile[] = [];
    const all = session.current.files.map(openedOf);
    for (const f of session.current.files) {
      const now = currentCodeFile(editor.document as Block[], openedOf(f), all);
      // Ya no está en la página: solo se conserva lo que la persona escribió.
      if (now.parts.length === 0 || next.some((o) => openedOf(o).name === now.name)) { if (isChanged(f)) next.push(f); continue; }
      let { state } = f;
      commands.reloadFile(fragmentsOf(now), now.language, now)(state, (tr) => { state = state.apply(tr); });
      next.push({ key: f.key, name: fileName(f) === openedOf(f).name ? null : f.name, state });
    }
    const now = pageFiles(editor, blockId);
    const open = new Set(next.flatMap((f) => openedOf(f).parts.map((p) => p.id)));
    next.push(...now.filter((f) => !open.has(f.parts[0]!.id)).map((f) => openFile(engine, f)));
    if (next.length === 0) { onClose(); return; }
    const shown = next.find((f) => f.key === session.current.active) ?? next[0]!;
    update({ files: next, active: shown.key });
    engine.show(shown.state);
    setSeen(now);
    focusEditor();
  };

  // ——— Pestañas y nombres (RF-50, RF-59) ———
  const activate = (key: string) => {
    const next = session.current.files.find((f) => f.key === key);
    if (!next || key === session.current.active) return;
    if (bar) api.current?.run(commands.searchFile("")); // sin resalte al volver a ella con la búsqueda cerrada
    update({ active: key });
    api.current?.show(next.state);
  };
  const named = (value: string | null, refocus: boolean) => {
    const engine = api.current;
    const adding = naming === "new";
    if (value && adding && engine) {
      const added = openFile(engine, { name: value, language: languageOfFile(value) ?? "text", parts: [] });
      update({ files: [...session.current.files, added] });
      activate(added.key);
    } else if (value && !adding) patchActive({ name: value });
    setNaming(null);
    if (!refocus) return;
    if (value && adding) focusEditor();
    else later(() => zones.bar.current?.querySelector<HTMLElement>(adding ? "[data-code-new]" : "[role=tab][aria-selected=true]")?.focus());
  };

  // ——— Buscar, reemplazar e ir a línea (RF-50) ———
  const searching = bar === "find" || bar === "replace";
  const runSearch = (command: Command) => {
    api.current?.run(command);
    // El editor solo desplaza hasta el cursor cuando tiene el foco, y aquí lo tiene la barra.
    host?.querySelector(".vn-match-current")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };
  useEffect(() => { if (searching) runSearch(commands.searchFile(search.query, search.matchCase)); }, [searching, search, active]); // eslint-disable-line react-hooks/exhaustive-deps
  const openBar = (next: CodeBar) => {
    const selected = file ? selectedText(file.state) : "";
    if (next === "line") { if (searching) api.current?.run(commands.searchFile("")); }
    else if (selected && !selected.includes("\n")) setSearch({ ...search, query: selected });
    setBar(next);
    later(() => { findInput.current?.focus(); findInput.current?.select(); });
  };
  const closeBar = () => {
    if (searching) api.current?.run(commands.searchFile(""));
    setBar(null);
    focusEditor();
  };

  // ——— Fragmentos (RF-49) ———
  const dragOf = () => (api.current ? fileKey.getState(api.current.view.state)?.drag ?? null : null);
  const fragmentActions: FragmentActions = {
    act,
    nudge: (index, key, delta) => {
      api.current?.run(commands.moveFragmentBy(delta, index));
      later(() => host?.querySelector<HTMLElement>(`[data-fragment-handle="${key}"]`)?.focus()); // el separador se vuelve a crear al moverlo
    },
    dragTo: (from, y) => {
      if (!host) return;
      const { top, bottom } = host.getBoundingClientRect();
      if (y < top + EDGE_PX) host.scrollBy(0, -EDGE_PX);
      else if (y > bottom - EDGE_PX) host.scrollBy(0, EDGE_PX);
      const blocks = [...host.querySelectorAll("pre[data-fragment]")];
      const over = blocks.findIndex((el) => el.getBoundingClientRect().bottom >= y);
      api.current?.run(commands.showDrag({ from, to: over < 0 ? blocks.length - 1 : over }));
    },
    drop: (commit) => {
      const drag = dragOf();
      if (!drag) return;
      api.current?.run(commands.showDrag(null));
      if (commit) act(commands.moveFragmentTo(drag.from, drag.to));
    },
    dragging: () => dragOf() !== null,
  };

  // ——— Teclado ———
  /** Esc llega aquí antes que a nadie: cierra solo lo de más arriba (los menús y emergentes ya se cerraron por su cuenta). */
  const onEscape = (e: globalThis.KeyboardEvent) => {
    if (e.isComposing) e.preventDefault();
    else if (api.current?.closeCompletions()) e.preventDefault();
    else if (naming) e.preventDefault(); // `FileNameField` lo atiende: cancela y devuelve el foco
    else if (dragOf()) { e.preventDefault(); api.current?.run(commands.showDrag(null)); }
    else if (bar) { e.preventDefault(); closeBar(); }
  };
  /** F6 recorre barra, editor, salida y estado: Tab escribe sangría y no saca del editor. */
  const moveZone = (delta: 1 | -1) => {
    const all = [zones.bar.current, host, zones.output.current, zones.status.current].filter((z) => z !== null);
    const from = all.findIndex((z) => z.contains(document.activeElement));
    const to = all[(Math.max(from, 0) + delta + all.length) % all.length]!;
    if (to === host) api.current?.view.focus();
    else if (to === zones.output.current) to.focus();
    else to.querySelector<HTMLElement>("[role=tab][aria-selected=true], button:not(:disabled)")?.focus();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing || !e.currentTarget.contains(e.target as Node)) return; // los emergentes también burbujean hasta aquí
    const combo = comboFromEvent(e.nativeEvent);
    const next = combo === "Mod+F" ? "find" : combo === "Mod+H" ? (readOnly ? "find" : "replace") : combo === "Mod+G" ? "line" : null;
    if (next) openBar(next);
    else if (combo === "F6") moveZone(1);
    else if (combo === "Shift+F6") moveZone(-1);
    else return;
    e.preventDefault();
  };

  const keys = (combo: string) => formatCombo(combo, detectPlatform(), t);
  const last = status ? status.fragment === status.fragments.length - 1 : true;
  const moreItems: (MenuItem | "separator")[] = [
    ...(readOnly || !status ? [] : [
      { label: t("editor.codeView.split"), hint: keys("Mod+Shift+Enter"), onSelect: () => act(commands.splitFragmentAtCursor) },
      { label: t("editor.codeView.joinPrevious"), hint: keys("Mod+Shift+Backspace"), disabled: status.fragment === 0, onSelect: () => act(commands.joinPrevious()) },
      { label: t("editor.codeView.moveUp"), hint: keys("Alt+Shift+ArrowUp"), disabled: status.fragment === 0, onSelect: () => act(commands.moveFragmentBy(-1)) },
      { label: t("editor.codeView.moveDown"), hint: keys("Alt+Shift+ArrowDown"), disabled: last, onSelect: () => act(commands.moveFragmentBy(1)) },
      "separator" as const,
      { label: t("editor.codeView.comment"), hint: keys("Mod+/"), onSelect: () => { if (!api.current?.run(commands.toggleComment)) notify({ type: "noComment" }); focusEditor(); } },
    ]),
    { label: t("editor.codeView.fold"), hint: keys("Mod+Alt+P"), onSelect: () => act(commands.toggleFold) },
    { label: t("editor.codeView.goToLine"), hint: keys("Mod+G"), onSelect: () => openBar("line") },
    ...(runner.canRun && !readOnly && runner.runnable !== "python" ? [{ label: t(runner.showStdin ? "editor.run.hideStdin" : "editor.run.showStdin"), onSelect: () => runner.setShowStdin((v) => !v) }] : []),
    ...(readOnly && !ownName ? [] : ["separator" as const]),
    ...(readOnly ? [] : [{ label: t("editor.codeFile.rename"), hint: "F2", onSelect: () => setNaming("rename") }]),
    ...(file && ownName ? [{ label: t("editor.codeFile.download"), onSelect: () => downloadText(ownName, fileText(file.state)) }] : []),
  ];

  /** Al cerrar: el botón que abre la vista en el bloque de origen (el menú que la abrió ya no existe) o, si el bloque se unió, el editor. */
  const returnFocusTo = (): HTMLElement | null => {
    if (!applied.current) return null; // se cambió de página: su editor ya no existe
    const dom: HTMLElement | undefined = page.current?.prosemirrorView?.dom;
    const block = dom?.querySelector(`[data-id="${blockId}"]`);
    return block?.querySelector<HTMLElement>("[data-code-open]") ?? block?.querySelector<HTMLElement>("[data-code-bar] button") ?? dom ?? null;
  };

  return (
    <FullScreenDialog open onOpenChange={(open) => { if (!open) close(); }} title={t("editor.codeView.title", { name })} onEscapeKeyDown={onEscape} returnFocusTo={returnFocusTo}>
      <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
        <div ref={zones.bar} className="shrink-0">
          <div className={`flex min-h-11 items-center gap-1 border-b border-[var(--c-border)] px-2 ${naming ? "flex-wrap" : ""}`}>
            <div className="-mb-px min-w-0 self-end">
              <Tabs label={t("editor.codeView.tabs")} value={active} onChange={activate} {...(readOnly ? {} : { onEdit: (key: string) => { activate(key); setNaming("rename"); } })}
                tabs={files.map((f) => ({ value: f.key, label: nameOf(f), ...(isChanged(f) ? { changed: t("editor.codeView.changed") } : {}) }))} />
            </div>
            {naming
              ? <FileNameField key={naming} value={naming === "rename" ? ownName : ""} names={files.map(fileName).filter(Boolean)} onDone={named} />
              : !readOnly && <IconButton icon="create" label={t("editor.codeView.newFile")} data-code-new="" className={`${ICON_SM} mb-0.5 self-end`} onClick={() => setNaming("new")} />}
            {readOnly && <Chip><span className="inline-flex items-center gap-1"><Icon name="lock" size={14} />{t("editor.codeView.readOnly")}</span></Chip>}
            <div role="toolbar" aria-label={t("editor.codeView.toolbar")} className="ml-auto flex shrink-0 items-center gap-1">
              {runner.canRun && file && (
                <span ref={runner.group} className="inline-flex items-center gap-1">
                  {runner.idle ? <Button variant="primary" size="sm" onClick={() => void runner.run(fileText(file.state))}>{t("editor.run.run")}</Button> : <RunProgress runner={runner} />}
                </span>
              )}
              <IconButton icon="search" label={t("editor.codeView.find")} aria-pressed={searching} className={ICON_SM} onClick={() => (searching ? closeBar() : openBar("find"))} />
              <Popover align="end" open={showSettings} onOpenChange={setShowSettings} trigger={<IconButton icon="settings" label={t("editor.codeView.settings")} className={ICON_SM} />}>
                <CodeViewSettingsPanel />
              </Popover>
              <Menu label={t("editor.codeView.more")} items={moreItems} triggerClassName={ICON_SM} />
              <span aria-hidden="true" className="mx-1 h-5 w-px bg-[var(--c-border-control)]" />
              <IconButton icon="close" label={t(readOnly ? "editor.codeView.closeReadOnly" : "editor.codeView.close")} className={ICON_SM} onClick={close} />
            </div>
          </div>
          {external && (
            <InlineAlert tone="warning" title={t("editor.codeView.externalTitle")}>
              <span className="flex flex-wrap items-center gap-2">
                {t("editor.codeView.externalBody")}
                <Button size="sm" onClick={reload}>{t("editor.codeView.reload")}</Button>
                <Button size="sm" onClick={() => { if (editor) setSeen(pageFiles(editor, blockId)); focusEditor(); }}>{t("editor.codeView.keepMine")}</Button>
              </span>
            </InlineAlert>
          )}
          {bar && status && (
            <CodeFindBar bar={bar} input={findInput} search={search} onSearch={setSearch} status={status} readOnly={readOnly} run={runSearch}
              onReplace={() => { setBar("replace"); later(() => zones.bar.current?.querySelector<HTMLElement>("[data-code-replace]")?.focus()); }}
              onLine={(line) => { setBar(null); api.current?.view.focus(); api.current?.run(commands.goToLine(line)); }}
              onClose={closeBar} />
          )}
        </div>
        <p id={helpId} className="sr-only">{t("editor.codeView.editorHelp")}</p>
        <div data-code-block="" className="min-h-0 flex-1">
          <div ref={setHost} data-code-area="" {...(settings.wrap ? { "data-wrap": "" } : {})} className="h-full overflow-auto" style={{ "--code-size": `${settings.fontSize}px`, "--code-tab": settings.indent.size } as CSSProperties} />
        </div>
        {status && [...separators].map(([key, el]) => {
          const index = status.fragments.findIndex((f) => f.key === key);
          return index < 0 ? null : createPortal(<FragmentBar index={index} total={status.fragments.length} fragmentKey={key} hidden={status.fragments[index]!.hidden} current={index === status.fragment} readOnly={readOnly} actions={fragmentActions} />, el, key);
        })}
        {runner.canRun && file && <StdinField runner={runner} onRun={() => void runner.run(fileText(file.state))} />}
        {output && (
          <div ref={zones.output} role="region" aria-label={t("editor.codeView.output")} tabIndex={0} className="max-h-[40%] shrink-0 overflow-auto">
            <RunOutput result={output} onClear={() => { runner.clear(); focusEditor(); }} onSubmitInput={runner.awaitingInput ? runner.submitInput : undefined} onSendEof={runner.awaitingInput ? runner.sendEof : undefined} />
          </div>
        )}
        <div ref={zones.status} role="group" aria-label={t("editor.codeView.status")} className="flex min-h-7 shrink-0 flex-wrap items-center gap-x-2 border-t border-[var(--c-border)] px-2 text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
          {status && (
            <>
              <CodeLanguageField language={status.language} {...(readOnly ? {} : { onChange: (language: string) => { api.current?.run(commands.setFileLanguage(language)); } })} />
              <Button variant="ghost" size="sm" className="!px-1 !text-[length:var(--text-note-size)]" onClick={() => openBar("line")}>{t("editor.codeView.position", { line: status.line, column: status.column })}</Button>
              <span>{t(settings.indent.kind === "tab" ? "editor.codeView.tabSize" : "editor.codeView.spaces", { size: settings.indent.size })}</span>
              <span>{t("editor.codeView.currentFragment", { n: status.fragment + 1, total: status.fragments.length })}</span>
            </>
          )}
          <span role="status" className="ml-auto text-[var(--c-text)]">{message}</span>
        </div>
      </div>
    </FullScreenDialog>
  );
}
