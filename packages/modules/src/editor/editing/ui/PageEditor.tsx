import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TableOfContents, type JumpBehavior } from "../../page/ui/TableOfContents";
import { extractHeadings, type Heading } from "@vnote/modules/content";
import { useActiveHeading } from "../../page/ui/useActiveHeading";
import { TocProvider } from "./TocContext";
import { buildSlashItems } from "./slashItems";
import { buildBlockTypeItems } from "./blockTypeItems";
import { BlockSideMenu } from "./BlockDragMenu";
import { Button, InlineAlert } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import { useWorkspace } from "../../session/ui/useController";
import { BasicTextStyleButton, FormattingToolbar, FormattingToolbarController, SuggestionMenuController, getFormattingToolbarItems, useCreateBlockNote } from "@blocknote/react";
import { UnderlineButton } from "./UnderlineButton";
import { ListToDiagramButton } from "./ListToDiagramButton";
import { ColorsButton } from "./ColorsButton";
import { CommentButton } from "./comments/CommentButton";
import { CommentsPanel } from "./comments/CommentsPanel";
import { UnderlineShortcut } from "./UnderlineShortcut";
import { schema } from "./schema";
import { ChartsProvider, useCharts } from "@vnote/modules/charts/ui";
import { createChartSource } from "./chartSource";
import { DatabaseEmbedProvider } from "../../databases/ui/EmbeddedDatabase";
import { BlockNoteView } from "@blocknote/mantine";
import { withCollaboration } from "@blocknote/core/yjs";
import { en as bnEn, es as bnEs } from "@blocknote/core/locales";
import { Awareness } from "y-protocols/awareness";
import { clearDiagramDefaults, countBlocks, fromYjs, loadDiagramDefaults, saveEdgeDefault, saveShapeDefault, type DocSession } from "@vnote/modules/content";
import { LargePageNotice } from "./LargePageNotice";
import { LinkProvider, type LinkApi } from "./LinkContext";
import { DiagramDefaultsProvider, type DiagramDefaultsApi } from "../../diagram/ui/DiagramDefaults";
import { Backlinks } from "./Backlinks";
import { PageAttachments } from "@vnote/modules/content/ui";
import { InboxTriage } from "./InboxTriage";
import type { AssetStore, CodeFileChange, Page, PageNode } from "@vnote/modules/content";
import { createFileHandlers } from "./fileHandlers";
import type { WorkspaceController } from "../../session/ui/controller";
import { useTheme } from "@vnote/modules/settings/ui";
import { saveStatusStore } from "@vnote/modules/settings/ui";
import { createPasteHandler } from "./pasteHandler";
import { TextSelection } from "prosemirror-state";
import { TextLinkMenu } from "./TextLinkMenu";
import { PasteAsMenu, type PasteMenuState } from "./PasteAsMenu";
import { convertRange } from "./linkOps";
import { useWeblinkServices } from "@vnote/modules/weblinks/ui";
import type { LinkForm } from "@vnote/modules/weblinks";
import "@blocknote/core/fonts/inter.css";
import "@blocknote/mantine/style.css";
import { codeExtension } from "./code/codeExtension";
import { applyCodeFiles } from "./code/applyCodeFiles";
import { CodeFileView } from "./code/CodeFileView";
import { CodeViewContext, type OpenCodeView } from "./code/CodeViewContext";
import type { LooseEditor } from "./looseEditor";
import { shortcutExtension } from "./shortcutInputRule";
import { ShortcutButton } from "./ShortcutButton";
import { spellExtension } from "./spellExtension";
import { BlockSpellProvider, type BlockSpellApi } from "./BlockSpellContext";
import { createSpellSession, onSpellSettingsChanged, type BlockSpellMode, type PageSpellInfo } from "@vnote/modules/spellcheck";
import type { StylePatch } from "@vnote/modules/content";
import { SpellMenu, SpellReviewHost, refreshSpell, useSpellcheckServices, type SpellHit } from "@vnote/modules/spellcheck/ui";
import { GENERATE_CARDS_EVENT, INSERT_CARDS_EVENT, cardsToInsert, type InsertCardsDetail } from "./study/generateCards";
import { useToasts } from "@vnote/shared/feedback";
import "./editor.css";
import { ImageWrapButtons } from "./ImageWrapButtons";
import { ImageViewButton } from "./ImageViewButton";
import { PdfLightbox } from "./PdfLightbox";
import { isPdfFile, PdfViewButton, type PdfViewerTarget } from "./PdfViewButton";
import type { MouseEvent as ReactMouseEvent } from "react";
import { Lightbox, type LightboxItem } from "@vnote/shared/design";
import "./underline.css";

function findPage(tree: readonly PageNode[], id: string): Page | null {
  const stack = [...tree];
  while (stack.length) { const n = stack.pop()!; if (n.page.id === id) return n.page; stack.push(...n.children); }
  return null;
}

/** Editor de la página ya montado, con la sesión que lo guarda. */
interface MountedEditor { readonly editor: LooseEditor; readonly session: DocSession }

/** Editor de bloques de una página. El documento vive en Yjs y se guarda solo (DocSession). */
export function PageEditor({ controller, pageId, assets }: { controller: WorkspaceController; pageId: string; assets?: AssetStore }) {
  const { t } = useTranslation();
  const [session, setSession] = useState<DocSession | null>(null);
  const [remoteRev, setRemoteRev] = useState(0);
  const sessionRef = useRef<DocSession | null>(null);
  const pendingRemoteReload = useRef(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [blocks, setBlocks] = useState(0);
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [notes, setNotes] = useState<string[]>([]);
  const snap = useWorkspace(controller);
  const page = findPage(snap.tree, pageId);
  const locked = page?.locked === true;
  const toc = page?.style.toc;
  const maxLevel = toc?.maxLevel ?? 3;
  const floating = toc?.floating !== false;
  // Un intento de editar una página bloqueada muestra un aviso breve (CL-11).
  const [lockedNotice, setLockedNotice] = useState(false);
  useEffect(() => { if (!lockedNotice) return; const id = setTimeout(() => setLockedNotice(false), 4000); return () => clearTimeout(id); }, [lockedNotice]);
  useEffect(() => { if (!locked) setLockedNotice(false); }, [locked]);
  const editAttempt = (e: { key?: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean; type: string }) => {
    if (!locked) return;
    if (e.type === "keydown") {
      const k = e.key ?? "";
      const edits = (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) || k === "Enter" || k === "Backspace" || k === "Delete" || k === "Tab" || ((e.ctrlKey || e.metaKey) && (k === "v" || k === "x"));
      if (!edits) return;
    }
    setLockedNotice(true);
  };
  const jumpTo = (id: string, behavior: JumpBehavior) => document.querySelector(`[data-id="${id}"]`)?.scrollIntoView?.({ behavior, block: "start" });
  const handlers = useMemo(
    () => (assets ? createFileHandlers(assets, {
      onWarning: (name) => setNotes((n) => [...n, t("editor.notBackedUp", { name })]),
      onError: (message) => setNotes((n) => [...n, t("editor.attachFailed", { message })]),
    }) : null),
    [assets, t],
  );

  // Las apps aportan el worker y el guardado de archivos; la fuente de datos son las bases de este espacio.
  const chartOuter = useCharts();
  const chartServices = useMemo(() => ({ ...chartOuter, source: createChartSource(controller) }), [chartOuter, controller]);
  const links = useMemo<LinkApi>(() => ({
    resolve: (id) => controller.resolveLink(id),
    open: (id) => void controller.select(id),
    restore: async (id) => { await controller.restore(id); },
    find: (query) => controller.findPages(query),
    createSubpage: (title) => controller.createSubpage(pageId, title),
  }), [controller, pageId]);

  // Estilos predeterminados de los diagramas: viven en la base de este espacio de trabajo.
  const diagramDefaults = useMemo<DiagramDefaultsApi>(() => ({
    load: () => loadDiagramDefaults(controller.store),
    saveShape: async (style) => { await saveShapeDefault(controller.store, style); },
    saveEdge: async (style, route) => { await saveEdgeDefault(controller.store, style, route); },
    reset: () => clearDiagramDefaults(controller.store),
  }), [controller]);

  // Lista de encabezados del índice (flotante y bloque): se actualiza con el mismo retardo de 800 ms y respeta los niveles elegidos (RF-7.8).
  useEffect(() => {
    if (!session) { setHeadings([]); return; }
    const frag = session.doc.getXmlFragment("doc");
    const refresh = () => setHeadings(extractHeadings(fromYjs(frag), maxLevel as 1 | 2 | 3));
    refresh();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onUpdate = () => { clearTimeout(timer); timer = setTimeout(refresh, 800); };
    session.doc.on("update", onUpdate);
    return () => { clearTimeout(timer); session.doc.off("update", onUpdate); };
  }, [session, maxLevel]);
  const activeId = useActiveHeading(headings);

  useEffect(() => {
    return controller.onRemotePageUpdated(pageId, () => {
      if (!sessionRef.current || !sessionRef.current.hasPendingChanges()) {
        pendingRemoteReload.current = false;
        setRemoteRev((r) => r + 1);
      } else {
        pendingRemoteReload.current = true;
      }
    });
  }, [controller, pageId]);

  useEffect(() => {
    let cancelled = false;
    let opened: DocSession | null = null;
    let stopCounting = () => {};
    sessionRef.current = null;
    setSession(null);
    setSaveError(null);
    void controller
      .openDocument(
        pageId,
        (m) => setSaveError(m),
        (ev) => {
          saveStatusStore.dispatch(ev);
          if (ev.type === "saved" && pendingRemoteReload.current) {
            pendingRemoteReload.current = false;
            setRemoteRev((r) => r + 1);
          }
        },
      )
      .then((s) => {
        if (cancelled) { void s.dispose(); return; }
        opened = s;
        sessionRef.current = s;
        saveStatusStore.reset();
        saveStatusStore.setRetry(() => void s.flush());
        const frag = s.doc.getXmlFragment("doc");
        setBlocks(countBlocks(frag));
        // Se recuenta con retardo para no frenar la escritura en páginas enormes.
        let timer: ReturnType<typeof setTimeout> | undefined;
        const onUpdate = () => { clearTimeout(timer); timer = setTimeout(() => { setBlocks(countBlocks(frag)); }, 800); };
        s.doc.on("update", onUpdate);
        stopCounting = () => { clearTimeout(timer); s.doc.off("update", onUpdate); };
        setSession(s);
      });
    // Al ocultar o cerrar la ventana se fuerza el guardado de lo pendiente.
    const flush = () => void opened?.flush();
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      cancelled = true;
      sessionRef.current = null;
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
      stopCounting();
      void opened?.dispose();
    };
  }, [controller, pageId, remoteRev]);

  // Vista de archivo completo (spec 018 §4). Vive aquí y no en `Editor`: una sincronización lo vuelve a montar y la vista debe seguir abierta.
  const [codeView, setCodeView] = useState<{ pageId: string; blockId: string; settings: boolean } | null>(null);
  const [codeEditor, setCodeEditor] = useState<MountedEditor | null>(null);
  const openCodeView = useCallback<OpenCodeView>((blockId, options) => setCodeView({ pageId, blockId, settings: options?.settings === true }), [pageId]);
  /** El borrador guardado es de la vista que está abierta: ella lo aplicará. */
  const draftInView = useRef(false);
  const closeCodeView = () => { draftInView.current = false; setCodeView(null); };
  useEffect(() => closeCodeView, [pageId]); // eslint-disable-line react-hooks/exhaustive-deps
  const onCodeDraft = (changes: readonly CodeFileChange[] | null) => {
    draftInView.current = changes !== null;
    void (changes ? controller.saveCodeDraft(pageId, changes) : controller.clearCodeDraft(pageId));
  };
  // Borrador que quedó de antes (recarga, cierre inesperado o página bloqueada): se aplica en cuanto la página se puede editar.
  const editable = page?.locked === false;
  useEffect(() => {
    if (!codeEditor || !editable) return;
    let live = true;
    void controller.codeDraft(pageId).then((changes) => {
      // Al cambiar de página, `codeEditor` puede ser por un momento el de la anterior.
      if (!live || !changes || draftInView.current || codeEditor.session !== sessionRef.current) return;
      applyCodeFiles(codeEditor.editor, changes);
      void controller.clearCodeDraft(pageId);
    });
    return () => { live = false; };
  }, [controller, pageId, codeEditor, editable]);

  return (
    <>
    {/* Antes que el editor de la página: al cambiar de página se desmonta primero y aún puede aplicarle los cambios. */}
    {codeView?.pageId === pageId && <CodeFileView editor={codeEditor?.editor ?? null} blockId={codeView.blockId} settingsOpen={codeView.settings} readOnly={locked} onDraft={onCodeDraft} onClose={closeCodeView} />}
    <div className="relative mt-4" onKeyDownCapture={editAttempt} onPasteCapture={editAttempt} onDropCapture={editAttempt}>
      {floating && <TableOfContents headings={headings} activeId={activeId} onJump={jumpTo} />}
      {saveError && (
        <InlineAlert tone="error">
          {t("editor.saveFailed", { message: saveError })}
        </InlineAlert>
      )}
      {lockedNotice && <p role="status" data-testid="locked-notice" className="mb-2 rounded border border-[var(--c-border)] bg-[var(--c-raised)] p-2 text-[length:var(--text-ui-small-size)]">{t("pageHeader.lockedNotice")}</p>}
      <InboxTriage controller={controller} pageId={pageId} />
      <LargePageNotice blocks={blocks} />
      {notes.map((n, i) => (
        <p key={i} role="status" className="mb-2 rounded-[var(--radius-md)] border border-[var(--c-warning)] bg-[var(--chip-warning-bg)] p-2 text-[length:var(--text-ui-small-size)] text-[var(--chip-warning-fg)]">
          {n} <Button variant="ghost" size="sm" onClick={() => setNotes((all) => all.filter((_, j) => j !== i))}>{t("editor.dismiss")}</Button>
        </p>
      ))}
      {session ? <ChartsProvider value={chartServices}><DatabaseEmbedProvider value={{ list: () => controller.listDatabases(), open: (id) => controller.openDatabaseById(id), openRow: (id) => void controller.select(id) }}><LinkProvider value={links}><DiagramDefaultsProvider value={diagramDefaults}><TocProvider value={{ headings, jump: jumpTo }}><CodeViewContext value={openCodeView}><Editor key={`${pageId}:${remoteRev}`} onEditor={setCodeEditor} session={session} pageId={pageId} pageStyle={page?.style} onPatchStyle={(patch) => void controller.patchPageStyle(pageId, patch)} locked={locked} handlers={handlers} assets={assets ?? null} findPages={(q) => controller.findPages(q)} /></CodeViewContext></TocProvider></DiagramDefaultsProvider></LinkProvider></DatabaseEmbedProvider></ChartsProvider> : <p role="status" className="opacity-70">{t("app.loading")}</p>}
      {session && assets ? <PageAttachments session={session} assets={assets} store={controller.store} /> : null}
      {session ? <Backlinks controller={controller} pageId={pageId} /> : null}
    </div>
    </>
  );
}

/** A partir de cuántos bloques de primer nivel una página se considera larga (DP-14 del plan 006). */
export const LONG_PAGE_BLOCKS = 500;

/** Cuenta los bloques de primer nivel sin construir el documento completo (esto se llama en cada cambio). */
function isLongPage(editor: { prosemirrorState?: { doc: { firstChild: { childCount: number } | null } } }): boolean {
  return (editor.prosemirrorState?.doc.firstChild?.childCount ?? 0) >= LONG_PAGE_BLOCKS;
}

function Editor({ onEditor, session, pageId, pageStyle, onPatchStyle, locked, handlers, assets, findPages }: { /** Avisa del editor vigente; `null` al desmontarse. */ onEditor: (mounted: MountedEditor | null) => void; session: DocSession; pageId: string; pageStyle: Page["style"] | undefined; onPatchStyle: (patch: StylePatch) => void; locked: boolean; handlers: ReturnType<typeof createFileHandlers> | null; assets: AssetStore | null; findPages: (query: string) => Promise<{ id: string; title: string }[]> }) {
  const { i18n, t } = useTranslation();
  const { resolved } = useTheme();
  const collaboration = useMemo(
    () => ({ fragment: session.doc.getXmlFragment("doc"), provider: { awareness: new Awareness(session.doc) }, user: { name: "yo", color: "var(--c-accent)" } }),
    [session],
  );
  const collabOptions = useMemo(() => withCollaboration({ collaboration }), [collaboration]);
  // Corrector ortográfico: solo si la app aporta el servicio. La sesión lee la página y los ajustes en cada revisión.
  const spellServices = useSpellcheckServices();
  const spellOverride = pageStyle?.spellLangs;
  const spellSpanishOnly = pageStyle?.spellSpanishOnly;
  const spellNoCloud = pageStyle?.spellNoCloud;
  const spellIgnoredWords = pageStyle?.spellIgnoredWords;
  const spellBlocks = pageStyle?.spellBlocks;
  const spellInfo = useRef<PageSpellInfo>({ pageId });
  spellInfo.current = {
    pageId,
    override: spellOverride,
    spanishOnly: spellSpanishOnly,
    noCloud: spellNoCloud,
    ignoredWords: spellIgnoredWords,
    blockOverrides: spellBlocks,
    onIgnoreInPage: (word) => {
      const next = [...new Set([...(spellIgnoredWords ?? []), word])].sort();
      onPatchStyle({ spellIgnoredWords: next });
    },
  };
  const speller = useMemo(() => (spellServices ? createSpellSession(spellServices, () => spellInfo.current) : null), [spellServices]);
  const blockSpellApi = useMemo<BlockSpellApi | null>(() => {
    if (!speller) return null;
    return {
      getMode: (blockId) => spellBlocks?.[blockId],
      setMode: (blockId, mode: BlockSpellMode | undefined) => {
        onPatchStyle({ spellBlocks: { [blockId]: mode } });
      },
    };
  }, [speller, spellBlocks, onPatchStyle]);
  const [spellMenu, setSpellMenu] = useState<{ hit: SpellHit; suggestions: string[] } | null>(null);
  // «Pegar como…» (spec 010): el manejador del editor se crea una vez, así que llama al vigente por una referencia.
  const weblinks = useWeblinkServices();
  const [pasteMenu, setPasteMenu] = useState<PasteMenuState | null>(null);
  const pasteRef = useRef<(ctx: never) => boolean | undefined>(() => undefined);
  const editor = useCreateBlockNote(
    { ...collabOptions, animations: false, extensions: [...(collabOptions.extensions ?? []), codeExtension(t("editor.codeSuggestions")), shortcutExtension(), ...(speller ? [spellExtension(speller, (hit) => { if (hit.suggestions && hit.suggestions.length > 0) { setSpellMenu({ hit, suggestions: hit.suggestions }); return; } void speller.suggest(hit.text).then((suggestions) => setSpellMenu({ hit, suggestions })); })] : [])], schema, domAttributes: { editor: { "aria-label": t("editor.label") } }, pasteHandler: (ctx) => pasteRef.current(ctx as never), ...(handlers ? { uploadFile: handlers.uploadFile, resolveFileUrl: handlers.resolveFileUrl } : {}), dictionary: i18n.language.startsWith("es") ? bnEs : bnEn },
    [session, i18n.language],
  );
  useEffect(() => { onEditor({ editor, session }); return () => onEditor(null); }, [editor, session, onEditor]);
  pasteRef.current = createPasteHandler((url) => {
    const view = editor.prosemirrorView;
    if (!view || locked || !view.state.selection.empty) return false;
    const block = editor.getTextCursorPosition().block;
    if (!Array.isArray(block.content) || block.type === "codeBlock") return false; // solo donde hay texto en línea
    editor.insertInlineContent([{ type: "link", href: url, content: url }] as never);
    const to = view.state.selection.from, at = view.coordsAtPos(to);
    setPasteMenu({ from: to - url.length, to, url, x: at.left, y: at.bottom });
    return true;
  }) as (ctx: never) => boolean | undefined;
  const pickPasteForm = (form: LinkForm) => {
    const m = pasteMenu, view = editor.prosemirrorView;
    setPasteMenu(null);
    if (!m || !view || view.state.doc.textBetween(m.from, m.to) !== m.url) return; // el texto ya cambió: no se toca
    if (form === "text") { // liga normal: deja el texto seleccionado para escribir encima el nombre que se quiera
      view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, m.from, m.to)));
      view.focus();
      return;
    }
    convertRange(editor, m.from, m.to, form, { url: m.url, title: "" }, weblinks);
  };
  const respell = useCallback(() => { const v = editor.prosemirrorView; if (v) refreshSpell(v); }, [editor]);
  // Cambiar los ajustes o el idioma de la página vuelve a revisar el texto ya escrito.
  useEffect(() => onSpellSettingsChanged(respell), [respell]);
  const overrideKey = `${spellOverride?.join(",") ?? ""}|${spellSpanishOnly ? 1 : 0}|${spellNoCloud ? 1 : 0}|${spellIgnoredWords?.join(",") ?? ""}|${JSON.stringify(spellBlocks ?? {})}`;
  useEffect(() => { respell(); }, [respell, overrideKey]);
  const spellAct = (run: () => void | Promise<void>) => async () => { await run(); respell(); };
  /** Menú de menciones (`@` o `[[`): páginas que coinciden con lo escrito. */
  const mentionItems = async (query: string) => {
    const found = await findPages(query);
    if (found.length === 0) return [{ title: t("links.noResults"), onItemClick: () => {} }];
    return found.map((p) => ({
      title: p.title.trim() || t("app.untitled"),
      onItemClick: () => editor.insertInlineContent([{ type: "mention", props: { pageId: p.id, title: p.title } }, " "]),
    }));
  };
  // Generar tarjetas (atajo, menú «/» o paleta): de la selección, o de toda la página si no hay selección. No repite preguntas que ya existen.
  const toasts = useToasts();
  const generateCards = useCallback(() => {
    const selected = editor.getSelection()?.blocks;
    const scope = selected && selected.length > 0 ? selected : editor.document;
    const cards = cardsToInsert(scope, editor.document);
    if (cards.length === 0) { toasts.add({ key: "cards-generated", tone: "info", message: t("study.cards.none") }); return; }
    editor.insertBlocks(cards, scope[scope.length - 1]!, "after");
    toasts.add({ key: "cards-generated", tone: "success", message: t("study.cards.created", { count: cards.length }) });
  }, [editor, toasts, t]);
  useEffect(() => {
    window.addEventListener(GENERATE_CARDS_EVENT, generateCards);
    return () => window.removeEventListener(GENERATE_CARDS_EVENT, generateCards);
  }, [generateCards]);
  // Tarjetas del asistente: se agregan al final de esta página.
  useEffect(() => {
    const insert = (e: Event) => {
      const d = (e as CustomEvent<InsertCardsDetail>).detail;
      const last = editor.document[editor.document.length - 1];
      if (d?.pageId !== pageId || !last || d.cards.length === 0) return;
      editor.insertBlocks(d.cards.map((c) => ({ type: "flashcard" as const, props: { front: c.front, back: c.back } })), last, "after");
      toasts.add({ key: "cards-generated", tone: "success", message: t("study.cards.created", { count: d.cards.length }) });
    };
    window.addEventListener(INSERT_CARDS_EVENT, insert);
    return () => window.removeEventListener(INSERT_CARDS_EVENT, insert);
  }, [editor, pageId, toasts, t]);
  const items = useCallback(async (query: string) => buildSlashItems(editor, t, query), [editor, t]);
  // Visor de imagen y PDF a pantalla completa: doble clic (un clic si la página está bloqueada) o botón de la barra.
  const [viewer, setViewer] = useState<LightboxItem | null>(null);
  const [pdfViewer, setPdfViewer] = useState<PdfViewerTarget | null>(null);
  const onMediaClick = (e: ReactMouseEvent, wanted: number) => {
    if (e.detail !== wanted) return;
    const img = e.target instanceof HTMLImageElement ? e.target : null;
    const holder = img?.closest('[data-content-type="image"]');
    if (img && holder && img.src) {
      const caption = holder.querySelector(".bn-file-caption")?.textContent ?? "";
      setViewer({ src: img.src, alt: caption || img.alt || t("gallery.image"), ...(caption ? { caption } : {}) });
      return;
    }
    const fileEl = e.target instanceof Element ? e.target.closest('[data-content-type="file"]') : null;
    const id = fileEl?.closest("[data-id]")?.getAttribute("data-id");
    const block = id ? editor.getBlock(id) : undefined;
    if (block?.type === "file" && typeof block.props.url === "string" && block.props.url !== "" && isPdfFile(block.props.name as string | undefined, block.props.url)) {
      const caption = (block.props.caption as string | undefined) ?? "";
      setPdfViewer({ url: block.props.url, name: (block.props.name as string) || t("pdfView.untitled"), ...(caption ? { caption } : {}) });
    }
  };
  // Barra de formato: la de siempre, con «Convertir en» ampliado a los bloques propios y «Subrayado con estilo» en el lugar del subrayado simple (Ctrl+U sigue funcionando).
  const formattingItems = useMemo(() => [...getFormattingToolbarItems(buildBlockTypeItems(editor, t)).filter((i) => i.key !== "underlineStyleButton" && i.key !== "colorStyleButton"), <BasicTextStyleButton basicTextStyle="code" key="codeStyleButton" />, <ShortcutButton key="shortcutButton" />, <CommentButton key="commentButton" />, <ColorsButton key="colorsButton" />, <UnderlineButton key="styledUnderlineButton" />, <ListToDiagramButton key="listToDiagramButton" />, <ImageWrapButtons key="imageWrapButtons" />, <ImageViewButton key="imageViewButton" onView={(src, alt, caption) => setViewer({ src, alt, ...(caption ? { caption } : {}) })} />, <PdfViewButton key="pdfViewButton" onView={setPdfViewer} />], [editor, t]);
  const renderFormattingToolbar = useCallback(() => <FormattingToolbar>{formattingItems}</FormattingToolbar>, [formattingItems]);
  // Páginas largas (spec 006, DP-14): marca el editor para que `editor.css` omita el trabajo de los bloques de texto fuera de pantalla.
  const [long, setLong] = useState(() => isLongPage(editor));
  useEffect(() => { setLong(isLongPage(editor)); }, [editor]);
  return (
    <div onClick={(e) => { if (locked) onMediaClick(e, 1); }} onDoubleClickCapture={(e) => onMediaClick(e, 2)}>
    <BlockSpellProvider value={blockSpellApi}>
    <BlockNoteView editor={editor} theme={resolved} data-testid="editor" slashMenu={false} formattingToolbar={false} sideMenu={false} editable={!locked} onChange={() => setLong(isLongPage(editor))} {...(long ? { "data-long-page": "" } : {})}>
      <CommentsPanel doc={session.doc} />
      {!locked && <UnderlineShortcut />}
      {!locked && <BlockSideMenu />}
      {!locked && <FormattingToolbarController formattingToolbar={renderFormattingToolbar} />}
      {!locked && <SuggestionMenuController triggerCharacter="/" getItems={items} />}
      {!locked && <SuggestionMenuController triggerCharacter="@" getItems={mentionItems} />}
      {!locked && <SuggestionMenuController triggerCharacter="[[" getItems={mentionItems} />}
    </BlockNoteView>
    </BlockSpellProvider>
    {!locked && <TextLinkMenu editor={editor} services={weblinks} />}
    {pasteMenu && <PasteAsMenu state={pasteMenu} onPick={pickPasteForm} onClose={() => setPasteMenu(null)} />}
    {speller && <SpellReviewHost getView={() => editor.prosemirrorView ?? null} session={speller} />}
    {spellMenu && speller && (
      <SpellMenu word={spellMenu.hit.text} suggestions={spellMenu.suggestions} x={spellMenu.hit.x} y={spellMenu.hit.y} above={spellMenu.hit.above} {...(spellMenu.hit.kind ? { kind: spellMenu.hit.kind } : {})}
        onReplace={(w) => { const v = editor.prosemirrorView; if (v) { v.dispatch(v.state.tr.insertText(w, spellMenu.hit.from, spellMenu.hit.to)); v.focus(); } }}
        onAdd={spellAct(() => speller.add(spellMenu.hit.text))}
        {...(speller.isSpanishPrimary() ? { onMarkEnglish: spellAct(() => speller.markAsEnglish(spellMenu.hit.text, spellMenu.suggestions, spellMenu.hit.blockOffset)) } : {})}
        onIgnore={spellAct(() => speller.ignoreOnce(spellMenu.hit.text))}
        onIgnoreAll={spellAct(() => speller.ignoreInPage(spellMenu.hit.text))}
        onClose={() => { setSpellMenu(null); editor.prosemirrorView?.focus(); }} />
    )}
    <Lightbox open={viewer !== null} onOpenChange={(o) => { if (!o) setViewer(null); }} items={viewer ? [viewer] : []} index={0} />
    <PdfLightbox target={pdfViewer} assets={assets} resolveUrl={handlers?.resolveFileUrl} onClose={() => setPdfViewer(null)} />
    </div>
  );
}
