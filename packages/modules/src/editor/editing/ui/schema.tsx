import { BlockNoteSchema, defaultBlockSpecs, defaultInlineContentSpecs, defaultStyleSpecs } from "@blocknote/core";
import { createReactBlockSpec, createReactInlineContentSpec } from "@blocknote/react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "@vnote/shared/design";
import type { IconName } from "@vnote/shared/design";
import { ChartBlock } from "@vnote/modules/charts/ui";
import { TaskBlockView, type TaskProps } from "./TaskBlock";
import { codeBlock } from "./CodeBlock";
import { DatabasePicker, EmbeddedDatabaseView } from "../../databases/ui/EmbeddedDatabase";
import { EquationView } from "./study/EquationBlock";
import { MermaidBlockEditor } from "./study/MermaidBlock";
import { FlashcardBlockView } from "./study/FlashcardBlock";
import { DiagramCardsProvider } from "../../diagram/ui/DiagramCards";
import { DiagramBlockView } from "../../diagram/ui/DiagramBlockView";
import { MentionView } from "./MentionView";
import { EmbedView, LinkCardView, LinkMentionView } from "./WebLinkViews";
import { InlineMathView } from "./study/InlineMath";
import { MatrixEditor, TimelineEditor, TreeEditor } from "../../diagram/ui/Organizers";
import { MatrixDiagramEditor } from "../../diagram/ui/MatrixDiagramEditor";
import { TimelineDiagramEditor } from "../../diagram/ui/TimelineDiagramEditor";
import { TreeDiagramEditor } from "../../diagram/ui/TreeDiagramEditor";
import { MindMapEditor } from "../../diagram/ui/MindMapEditor";
import { useToc } from "./TocContext";
import { GalleryView } from "./GalleryBlock";
import { Dropdown } from "@vnote/shared/design";
import { underlineStyle } from "./underlineStyle";
import { commentStyle } from "./comments/commentStyle";
import { columnBlock, columnListBlock, imageBlock } from "./layoutBlocks";
import { ShortcutInlineView } from "./ShortcutInline";

export const CALLOUT_VARIANTS = ["info", "success", "warning", "danger"] as const;
type Variant = (typeof CALLOUT_VARIANTS)[number];
const ICON: Record<Variant, IconName> = { info: "info", success: "success", warning: "warning", danger: "error" };
const TONE: Record<Variant, string> = {
  info: "border-[color-mix(in_srgb,var(--chip-info-fg)_24%,transparent)] bg-[var(--chip-info-bg)] text-[var(--chip-info-fg)]",
  success: "border-[color-mix(in_srgb,var(--chip-success-fg)_24%,transparent)] bg-[var(--chip-success-bg)] text-[var(--chip-success-fg)]",
  warning: "border-[color-mix(in_srgb,var(--chip-warning-fg)_24%,transparent)] bg-[var(--chip-warning-bg)] text-[var(--chip-warning-fg)]",
  danger: "border-[color-mix(in_srgb,var(--chip-error-fg)_24%,transparent)] bg-[var(--chip-error-bg)] text-[var(--chip-error-fg)]",
};

export function CalloutView({ variant, onVariant, content }: { variant: string; onVariant: (v: Variant) => void; content: ReactNode }) {
  const { t } = useTranslation();
  const v = (CALLOUT_VARIANTS as readonly string[]).includes(variant) ? (variant as Variant) : "info";
  return (
    <div data-callout-variant={v} className={`flex w-full items-start gap-2 rounded-[var(--radius-md)] border p-3 ${TONE[v]}`}>
      <span className="mt-0.5 shrink-0" contentEditable={false}><Icon name={ICON[v]} size={20} /></span>
      <div className="min-w-0 flex-1">
        <div contentEditable={false} className="mb-1 flex items-center gap-2 text-[length:var(--text-ui-small-size)] font-semibold">
          <Dropdown aria-label={t("editor.calloutType")} value={v} onChange={(e) => onVariant(e.target.value as Variant)} size="sm" className="font-normal">
            {CALLOUT_VARIANTS.map((o) => <option key={o} value={o}>{t(`editor.calloutVariant.${o}`)}</option>)}
          </Dropdown>
        </div>
        {content}
      </div>
    </div>
  );
}

/** Aviso destacado: texto editable con un tipo (info, éxito, advertencia, peligro). */
export const calloutBlock = createReactBlockSpec(
  { type: "callout", propSchema: { variant: { default: "info", values: [...CALLOUT_VARIANTS] } }, content: "inline" },
  {
    render: ({ block, editor, contentRef }) => (
      <CalloutView variant={block.props.variant} onVariant={(v) => editor.updateBlock(block, { props: { variant: v } })} content={<div ref={contentRef} />} />
    ),
  },
);

/** Sanea una URL escrita a mano: solo http(s). */
export function safeHttpUrl(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Tarjeta de liga web (spec 010): título, descripción e imagen editables; la URL se escribe al insertarla. */
export const linkCardBlock = createReactBlockSpec(
  { type: "linkCard", propSchema: { url: { default: "" }, title: { default: "" }, description: { default: "" }, image: { default: "" } }, content: "none" },
  { render: ({ block, editor }) => <LinkCardView block={block} editor={editor} /> },
);

/** Contenido incrustado (YouTube, Vimeo, Loom, Figma, mapas) en un iframe aislado; solo sitios de la lista permitida. */
export const embedBlock = createReactBlockSpec(
  { type: "embed", propSchema: { url: { default: "" } }, content: "none" },
  { render: ({ block, editor }) => (block.props.url ? <EmbedView block={block} editor={editor} /> : <LinkCardView block={block} editor={editor} />) },
);

/** Mención de una liga web en línea (spec 010): chip con el título del sitio. */
export const linkMentionInline = createReactInlineContentSpec(
  { type: "linkMention", propSchema: { url: { default: "" }, title: { default: "" } }, content: "none" },
  { render: ({ inlineContent, editor }) => <LinkMentionView url={inlineContent.props.url} title={inlineContent.props.title} editor={editor} /> },
);

const localNow = () => { const d = new Date(); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };

/** Tarea: casilla con fecha límite, recordatorio y repetición (RF-11). */
export const taskBlock = createReactBlockSpec(
  { type: "task", propSchema: { checked: { default: false }, due: { default: "" }, remindAt: { default: "" }, recurrence: { default: "" }, durationMin: { default: "" } }, content: "inline" },
  {
    render: ({ block, editor, contentRef }) => (
      <TaskBlockView
        props={block.props as TaskProps}
        now={localNow()}
        onChange={(patch) => editor.updateBlock(block, { props: patch })}
        content={<div ref={contentRef} />}
      />
    ),
  },
);

/** Vista de una base de datos dentro de la nota, enlazada a la base original (T-264, T-277). */
export const databaseViewBlock = createReactBlockSpec(
  { type: "databaseView", propSchema: { databaseId: { default: "" }, viewId: { default: "" } }, content: "none" },
  {
    render: ({ block, editor }) => (
      <div className="w-full rounded-[var(--radius-base)] border p-2" contentEditable={false}>
        {block.props.databaseId === "" ? (
          <DatabasePicker onPick={(id) => editor.updateBlock(block, { props: { databaseId: id } })} />
        ) : (
          <EmbeddedDatabaseView databaseId={block.props.databaseId} viewId={block.props.viewId} onViewChange={(id) => editor.updateBlock(block, { props: { viewId: id } })} />
        )}
      </div>
    ),
  },
);

/** Diagrama de flujo: lienzo con formas y conectores; el estado se guarda en el propio bloque (RF-9). */
export const diagramBlock = createReactBlockSpec(
  { type: "diagram", propSchema: { data: { default: "" } }, content: "none" },
  { render: ({ block, editor }) => <DiagramCardsProvider value={{ createCard: ({ front, back }: { front: string; back: string }) => { editor.insertBlocks([{ type: "flashcard", props: { front, back } } as never], block, "after"); } }}><DiagramBlockView value={block.props.data} editable={editor.isEditable} onChange={(data) => editor.updateBlock(block, { props: { data } })} onConvert={(type, props) => editor.updateBlock(block, { type, props: props ?? {} } as never)} /></DiagramCardsProvider> },
);

/** Gráfica: la suite de gráficas (módulo `charts`); el estado va como JSON versionado en el bloque (D-2). */
export const chartBlock = createReactBlockSpec(
  { type: "chart", propSchema: { data: { default: "" } }, content: "none" },
  { render: ({ block, editor }) => <ChartBlock blockId={block.id} value={block.props.data} readOnly={!editor.isEditable} onChange={(data) => editor.updateBlock(block, { props: { data } })} /> },
);

const organizerProps = { data: { default: "" } } as const;
/** Organizadores gráficos (RF-10): el estado de cada uno se guarda como texto JSON en el bloque. */
export const mindmapBlock = createReactBlockSpec(
  { type: "mindmap", propSchema: organizerProps, content: "none" },
  { render: ({ block, editor }) => <MindMapEditor value={block.props.data} onChange={(data) => editor.updateBlock(block, { props: { data } })} /> },
);
export const orgchartBlock = createReactBlockSpec(
  { type: "orgchart", propSchema: organizerProps, content: "none" },
  { render: ({ block, editor }) => <DiagramCardsProvider value={{ createCard: ({ front, back }: { front: string; back: string }) => { editor.insertBlocks([{ type: "flashcard", props: { front, back } } as never], block, "after"); } }}><TreeDiagramEditor defaultMode="orgchart" editable={editor.isEditable} value={block.props.data} onChange={(data) => editor.updateBlock(block, { props: { data } })} /></DiagramCardsProvider> },
);
export const timelineBlock = createReactBlockSpec(
  { type: "timeline", propSchema: organizerProps, content: "none" },
  { render: ({ block, editor }) => <DiagramCardsProvider value={{ createCard: ({ front, back }: { front: string; back: string }) => { editor.insertBlocks([{ type: "flashcard", props: { front, back } } as never], block, "after"); } }}><TimelineDiagramEditor editable={editor.isEditable} value={block.props.data} onChange={(data) => editor.updateBlock(block, { props: { data } })} /></DiagramCardsProvider> },
);
export const matrixBlock = createReactBlockSpec(
  { type: "matrix", propSchema: organizerProps, content: "none" },
  { render: ({ block, editor }) => <DiagramCardsProvider value={{ createCard: ({ front, back }: { front: string; back: string }) => { editor.insertBlocks([{ type: "flashcard", props: { front, back } } as never], block, "after"); } }}><MatrixDiagramEditor editable={editor.isEditable} value={block.props.data} onChange={(data) => editor.updateBlock(block, { props: { data } })} /></DiagramCardsProvider> },
);

/** Mención en línea de otra página (RF-6): guarda el id de destino; el título mostrado se resuelve al dibujarla. */
export const mentionInline = createReactInlineContentSpec(
  { type: "mention", propSchema: { pageId: { default: "" }, title: { default: "" } }, content: "none" },
  { render: ({ inlineContent }) => <MentionView pageId={inlineContent.props.pageId} title={inlineContent.props.title} /> },
);

/** Ecuación en línea (`$…$`): la fórmula en LaTeX, compuesta con KaTeX dentro del texto. */
export const mathInline = createReactInlineContentSpec(
  { type: "math", propSchema: { formula: { default: "" } }, content: "none" },
  { render: ({ inlineContent, updateInlineContent, editor }) => <InlineMathView formula={inlineContent.props.formula} editable={editor.isEditable} onChange={(formula) => updateInlineContent({ type: "math", props: { formula } })} /> },
);

/** Atajo de teclado en línea (`[[kbd:Ctrl+K]]` o `/atajo`): teclas físicas individuales. */
export const shortcutInline = createReactInlineContentSpec(
  { type: "shortcut", propSchema: { keys: { default: "" } }, content: "none" },
  { render: ({ inlineContent, updateInlineContent, editor }) => <ShortcutInlineView keys={inlineContent.props.keys} editable={editor.isEditable} onChange={(keys) => updateInlineContent({ type: "shortcut", props: { keys } })} /> },
);

/** Vista del bloque «Índice» (RF-7.3 a RF-7.6): la lista viva de encabezados de la página, con un enlace a cada uno. */
export function TocBlockView() {
  const { t } = useTranslation();
  const { headings, jump } = useToc();
  const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <nav aria-label={t("toc.block")} data-testid="toc-block" contentEditable={false} className="w-full rounded-[var(--radius-md)] bg-[var(--c-raised)] p-3">
      {headings.length === 0 ? (
        <p className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("toc.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {headings.map((h) => (
            <li key={h.id} style={{ paddingInlineStart: `calc(${Math.max(0, h.level - 1)} * var(--space-3))` }}>
              <a href={`#${h.id}`} onClick={(e) => { e.preventDefault(); jump(h.id, reduced ? "auto" : "smooth"); }}
                className="text-[length:var(--text-ui-size)] text-[var(--c-accent)] underline-offset-2 hover:underline">{h.text}</a>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}

/** Bloque «Índice»: sin propiedades ni contenido propio; se rehace solo con los encabezados de la página. */
export const tocBlock = createReactBlockSpec({ type: "toc", propSchema: {}, content: "none" }, { render: () => <TocBlockView /> });

/** Galería de imágenes: mosaico, columnas o carrusel. Las imágenes se guardan como adjuntos del espacio. */
export const galleryBlock = createReactBlockSpec(
  { type: "gallery", propSchema: { images: { default: "" }, layout: { default: "mosaic" }, mosaicStyle: { default: "regular" }, fit: { default: "cover" }, rowHeight: { default: "medium" } }, content: "none" },
  {
    render: ({ block, editor }) => (
      <GalleryView
        images={block.props.images}
        layout={block.props.layout}
        mosaicStyle={block.props.mosaicStyle}
        fit={block.props.fit}
        rowHeight={block.props.rowHeight}
        editable={editor.isEditable}
        resolve={(url) => (editor.resolveFileUrl ? editor.resolveFileUrl(url) : Promise.resolve(url))}
        upload={async (file) => { const r = await editor.uploadFile!(file); return typeof r === "string" ? r : r.props.url as string; }}
        onChange={(patch) => editor.updateBlock(block, { props: patch })}
      />
    ),
  },
);

/** Bloques de estudio: ecuación, diagrama por texto y tarjeta de repaso. */
export const equationBlock = createReactBlockSpec(
  { type: "equation", propSchema: { formula: { default: "" } }, content: "none" },
  { render: ({ block, editor }) => <EquationView formula={block.props.formula} editable={editor.isEditable} onChange={(formula) => editor.updateBlock(block, { props: { formula } })} /> },
);
export const mermaidBlock = createReactBlockSpec(
  { type: "mermaid", propSchema: { code: { default: "" } }, content: "none" },
  {
    render: ({ block, editor }) => (
      <MermaidBlockEditor code={block.props.code} editable={editor.isEditable} onChange={(code) => editor.updateBlock(block, { props: { code } })}
        onReplaceWithDiagram={(data) => editor.replaceBlocks([block], [{ type: "diagram", props: { data } } as never])}
        onCreateCard={({ front, back }) => editor.insertBlocks([{ type: "flashcard", props: { front, back } } as never], block, "after")} />
    ),
  },
);
export const flashcardBlock = createReactBlockSpec(
  { type: "flashcard", propSchema: { front: { default: "" }, back: { default: "" }, due: { default: "" }, interval: { default: 0 }, ease: { default: 2.5 }, reps: { default: 0 }, last: { default: "" }, lapses: { default: 0 }, reviews: { default: 0 }, days: { default: "" } }, content: "none" },
  { render: ({ block, editor }) => <FlashcardBlockView front={block.props.front} back={block.props.back} due={block.props.due} editable={editor.isEditable} onChange={(patch) => editor.updateBlock(block, { props: patch })} /> },
);

export const schema = BlockNoteSchema.create({
  inlineContentSpecs: { ...defaultInlineContentSpecs, mention: mentionInline, linkMention: linkMentionInline, math: mathInline, shortcut: shortcutInline },
  styleSpecs: { ...defaultStyleSpecs, underlineStyle, comment: commentStyle },
  blockSpecs: { ...defaultBlockSpecs, equation: equationBlock(), mermaid: mermaidBlock(), flashcard: flashcardBlock(), codeBlock: codeBlock(), callout: calloutBlock(), linkCard: linkCardBlock(), embed: embedBlock(), task: taskBlock(), databaseView: databaseViewBlock(), diagram: diagramBlock(), chart: chartBlock(), mindmap: mindmapBlock(), orgchart: orgchartBlock(), timeline: timelineBlock(), matrix: matrixBlock(), toc: tocBlock(), gallery: galleryBlock(), image: imageBlock(), column: columnBlock(), columnList: columnListBlock() },
});
