import { useTranslation } from "react-i18next";
import { Checkbox, Chip, Icon, IconButton, Menu, PlainButton, Popover, cx, type MenuItem } from "@vnote/shared/design";
import { isTagOnlyLine, parseInlineTokens, parseStickyLines } from "../domain/markdown";
import type { StickyColor, StickyNote } from "../domain/types";
import { StickyColorPicker } from "./StickyColorPicker";

export type StickyCardActions = {
  onUpdate: (id: string, patch: { title?: string; body?: string; color?: StickyColor }) => void;
  onToggleChecklist: (id: string, lineIndex: number) => void;
  onPin: (id: string, pinned: boolean) => void;
  onArchive: (id: string, archived: boolean) => void;
  onDuplicate: (id: string) => void;
  onCopy: (note: StickyNote) => void;
  onConvertToPage: (id: string) => void;
  onExportMarkdown: (id: string) => void;
  onTrash: (id: string) => void;
  onRestore: (id: string) => void;
  onDeleteForever: (id: string) => void;
  onExpand: (note: StickyNote) => void;
  onOpenPageLink?: (title: string) => void;
  onTagClick?: (tag: string) => void;
};

/**
 * Tarjeta de sticky note estilo Google Keep: fondo pastel suave adaptado al tema,
 * botón real de Fijar arriba a la derecha, acciones limpias al pasar el mouse/foco,
 * checklists interactivos y etiquetas/enlaces clicables sin duplicación.
 */
export function StickyCard({
  note,
  actions,
  className = "",
  dragHandleProps,
}: {
  note: StickyNote;
  actions: StickyCardActions;
  className?: string;
  dragHandleProps?: Record<string, unknown>;
}) {
  const { t } = useTranslation();
  const trashed = note.trashedAt !== null;

  const menuItems: MenuItem[] = trashed
    ? [
        { label: t("stickies.actions.restore"), icon: "restore", onSelect: () => actions.onRestore(note.id) },
        { label: t("stickies.actions.deleteForever"), icon: "delete", danger: true, onSelect: () => actions.onDeleteForever(note.id) },
      ]
    : [
        { label: note.archived ? t("stickies.actions.unarchive") : t("stickies.actions.archive"), icon: "inbox", onSelect: () => actions.onArchive(note.id, !note.archived) },
        { label: t("stickies.actions.duplicate"), icon: "duplicate", onSelect: () => actions.onDuplicate(note.id) },
        { label: t("stickies.actions.copy"), icon: "copy", onSelect: () => actions.onCopy(note) },
        { label: t("stickies.actions.convertToPage"), icon: "note", onSelect: () => actions.onConvertToPage(note.id) },
        { label: t("stickies.actions.exportMarkdown"), icon: "export", onSelect: () => actions.onExportMarkdown(note.id) },
        { label: t("stickies.actions.trash"), icon: "delete", danger: true, onSelect: () => actions.onTrash(note.id) },
      ];

  const renderInline = (text: string) =>
    parseInlineTokens(text).map((tok, i) => {
      if (tok.kind === "bold") return <strong key={i}>{tok.text}</strong>;
      if (tok.kind === "italic") return <em key={i}>{tok.text}</em>;
      if (tok.kind === "code") {
        return (
          <code key={i} className="rounded bg-[var(--c-card)] px-1 font-[family-name:var(--font-mono)] text-[length:var(--text-ui-small-size)]">
            {tok.text}
          </code>
        );
      }
      if (tok.kind === "link") {
        return (
          <PlainButton
            key={i}
            className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--c-card)] px-1.5 py-0.5 text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-accent)] underline hover:bg-[var(--c-raised)]"
            onClick={(e) => {
              e.stopPropagation();
              actions.onOpenPageLink?.(tok.target);
            }}
          >
            <Icon name="link" size={14} />
            {tok.target}
          </PlainButton>
        );
      }
      if (tok.kind === "tag") {
        return <span key={i} className="text-[var(--c-text-muted)]">#{tok.tag}</span>;
      }
      return <span key={i}>{tok.text}</span>;
    });

  const lines = parseStickyLines(note.body).filter((line) => !(line.kind === "text" && isTagOnlyLine(line.text)));
  const hasFooterMeta = note.tags.length > 0 || Boolean(note.reminderAt);

  return (
    <article
      data-testid={`sticky-card-${note.id}`}
      data-sticky-color={note.color}
      style={{ backgroundColor: `var(--block-${note.color}-bg)` }}
      className={cx(
        "group relative flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--c-border)] p-3.5 text-[var(--c-text)] shadow-[var(--elevation-1)] transition-all duration-[var(--motion-base)] hover:border-[var(--c-border-control)] hover:shadow-[var(--elevation-2)]",
        className,
      )}
    >
      {/* Cabecera limpia: solo asa real en Lienzo + botón real de Fijar arriba a la derecha */}
      <div className="flex items-start gap-1.5">
        {dragHandleProps && (
          <span
            {...dragHandleProps}
            aria-label={t("stickies.title")}
            className="mt-0.5 inline-flex cursor-grab items-center text-[var(--c-text-muted)] active:cursor-grabbing"
          >
            <Icon name="drag" size={14} />
          </span>
        )}

        <div
          role="button"
          tabIndex={0}
          aria-label={note.title.trim() || t("stickies.untitled")}
          onClick={() => { if (!trashed) actions.onExpand(note); }}
          onKeyDown={(e) => { if (!trashed && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); actions.onExpand(note); } }}
          className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1.5 text-left text-[length:var(--text-ui-size)] outline-none"
        >
          {note.title.trim() && (
            <h3 className="font-semibold leading-snug text-[var(--c-text)]">{note.title}</h3>
          )}
          {lines.length === 0 && !note.title.trim() ? (
            <p className="text-[var(--c-text-muted)]">{t("stickies.bodyPlaceholder")}</p>
          ) : (
            <div className="flex flex-col gap-1">
              {lines.map((line) => {
                if (line.kind === "check") {
                  return (
                    <div key={line.lineIndex} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={line.checked}
                        label={<span className={line.checked ? "line-through text-[var(--c-text-muted)]" : ""}>{renderInline(line.text)}</span>}
                        onChange={() => actions.onToggleChecklist(note.id, line.lineIndex)}
                      />
                    </div>
                  );
                }
                if (line.kind === "bullet") {
                  return (
                    <div key={line.lineIndex} className="flex gap-1.5 pl-1">
                      <span aria-hidden="true">•</span>
                      <span>{renderInline(line.text)}</span>
                    </div>
                  );
                }
                return <p key={line.lineIndex} className="min-h-4 whitespace-pre-wrap">{renderInline(line.text)}</p>;
              })}
            </div>
          )}
        </div>

        {!trashed && (
          <div className={cx("shrink-0 transition-opacity duration-[var(--motion-fast)]", note.pinned ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100")}>
            <IconButton
              icon="favorite"
              label={note.pinned ? t("stickies.actions.unpin") : t("stickies.actions.pin")}
              className={note.pinned ? "text-[var(--c-accent)]" : undefined}
              onClick={(e) => {
                e.stopPropagation();
                actions.onPin(note.id, !note.pinned);
              }}
            />
          </div>
        )}
      </div>

      {/* Etiquetas únicas clicables + recordatorio */}
      {hasFooterMeta && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {note.tags.map((tag) => (
            <PlainButton
              key={tag}
              aria-label={`#${tag}`}
              onClick={(e) => {
                e.stopPropagation();
                actions.onTagClick?.(tag);
              }}
              className="rounded-full"
            >
              <Chip tone="neutral">#{tag}</Chip>
            </PlainButton>
          ))}
          {note.reminderAt && (
            <Chip tone="info">
              <Icon name="reminder" size={14} /> {note.reminderAt.replace("T", " ")}
            </Chip>
          )}
        </div>
      )}

      {/* Barra de acciones discreta al pie: visible solo al pasar el mouse o enfocar */}
      <footer
        className="flex items-center justify-end gap-0.5 pt-1 opacity-0 transition-opacity duration-[var(--motion-fast)] group-hover:opacity-100 group-focus-within:opacity-100"
        onClick={(e) => e.stopPropagation()}
      >
        {!trashed && (
          <>
            <Popover trigger={<IconButton icon="palette" label={t("stickies.actions.color")} />}>
              <div className="p-1">
                <StickyColorPicker value={note.color} onChange={(c) => actions.onUpdate(note.id, { color: c })} />
              </div>
            </Popover>
            <IconButton icon="edit" label={t("stickies.actions.expand")} onClick={() => actions.onExpand(note)} />
          </>
        )}
        <Menu label={t("stickies.actions.more")} items={menuItems} />
      </footer>
    </article>
  );
}
