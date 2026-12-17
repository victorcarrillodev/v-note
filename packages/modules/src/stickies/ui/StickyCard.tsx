import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AreaInput, Button, Checkbox, Chip, Icon, IconButton, Input, Menu, Popover, type MenuItem } from "@vnote/shared/design";
import { parseInlineTokens, parseStickyLines } from "../domain/markdown";
import { STICKY_COLORS, type StickyColor, type StickyNote } from "../domain/types";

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
};

/** Tarjeta de post-it con fondo teñido por token de tema, edición inline y checklists clicables. */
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
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const cardRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!editing) {
      setTitle(note.title);
      setBody(note.body);
    }
  }, [note.title, note.body, editing]);

  const commit = () => {
    setEditing(false);
    if (title !== note.title || body !== note.body) {
      actions.onUpdate(note.id, { title, body });
    }
  };

  const trashed = note.trashedAt !== null;
  const menuItems: MenuItem[] = trashed
    ? [
        { label: t("stickies.actions.restore"), icon: "restore", onSelect: () => actions.onRestore(note.id) },
        { label: t("stickies.actions.deleteForever"), icon: "delete", danger: true, onSelect: () => actions.onDeleteForever(note.id) },
      ]
    : [
        { label: note.pinned ? t("stickies.actions.unpin") : t("stickies.actions.pin"), icon: "favorite", onSelect: () => actions.onPin(note.id, !note.pinned) },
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
      if (tok.kind === "code") return <code key={i} className="rounded bg-[var(--c-card)] px-1 font-[family-name:var(--font-mono)] text-[length:var(--text-ui-small-size)]">{tok.text}</code>;
      if (tok.kind === "link") {
        return (
          <Button
            key={i}
            variant="ghost"
            size="sm"
            className="h-auto px-1 py-0 underline"
            onClick={(e) => {
              e.stopPropagation();
              actions.onOpenPageLink?.(tok.target);
            }}
          >
            {tok.target}
          </Button>
        );
      }
      if (tok.kind === "tag") return <Chip key={i} tone="neutral">#{tok.tag}</Chip>;
      return <span key={i}>{tok.text}</span>;
    });

  const lines = parseStickyLines(note.body);

  return (
    <article
      ref={cardRef}
      data-testid={`sticky-card-${note.id}`}
      data-sticky-color={note.color}
      style={{ backgroundColor: `var(--block-${note.color}-bg)` }}
      className={`group flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--c-border)] p-3 text-[var(--c-text)] shadow-[var(--elevation-1)] transition-shadow hover:shadow-[var(--elevation-2)] ${className}`}
    >
      <header className="flex items-center gap-1">
        {dragHandleProps && (
          <span
            {...dragHandleProps}
            aria-label={t("stickies.title")}
            className="inline-flex cursor-grab items-center text-[var(--c-text-muted)] active:cursor-grabbing"
          >
            <Icon name="drag" size={14} />
          </span>
        )}
        {note.pinned && (
          <span style={{ color: `var(--block-${note.color}-text)` }} className="inline-flex items-center">
            <Icon name="favorite" size={14} />
          </span>
        )}
        <div className="ml-auto flex items-center gap-0.5">
          {!trashed && (
            <Popover trigger={<IconButton icon="palette" label={t("stickies.actions.color")} />}>
              <div className="flex flex-wrap gap-1" role="group" aria-label={t("stickies.actions.color")}>
                {STICKY_COLORS.map((c) => (
                  <Button
                    key={c}
                    size="sm"
                    variant={note.color === c ? "primary" : "secondary"}
                    aria-label={t(`stickies.colors.${c}`)}
                    onClick={() => actions.onUpdate(note.id, { color: c })}
                  >
                    <span
                      aria-hidden="true"
                      style={{ backgroundColor: `var(--block-${c}-bg)`, borderColor: `var(--block-${c}-text)` }}
                      className="inline-block h-3 w-3 rounded-full border"
                    />
                    {t(`stickies.colors.${c}`)}
                  </Button>
                ))}
              </div>
            </Popover>
          )}
          <IconButton icon="fullscreen" label={t("stickies.actions.expand")} onClick={() => actions.onExpand(note)} />
          <Menu label={t("stickies.actions.more")} items={menuItems} />
        </div>
      </header>

      {editing ? (
        <div
          className="flex flex-1 flex-col gap-2"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              commit();
            }
          }}
        >
          <Input
            bare
            aria-label={t("stickies.titlePlaceholder")}
            placeholder={t("stickies.titlePlaceholder")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-transparent font-semibold text-[length:var(--text-ui-size)] text-[var(--c-text)] outline-none"
          />
          <AreaInput
            bare
            autoFocus
            rows={4}
            aria-label={t("stickies.bodyPlaceholder")}
            placeholder={t("stickies.bodyPlaceholder")}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full flex-1 resize-none bg-transparent text-[length:var(--text-ui-size)] text-[var(--c-text)] outline-none"
          />
          <div className="flex justify-end">
            <Button size="sm" variant="primary" onClick={commit}>
              {t("stickies.actions.done")}
            </Button>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          aria-label={note.title.trim() || t("stickies.untitled")}
          onClick={() => { if (!trashed) setEditing(true); }}
          onKeyDown={(e) => { if (!trashed && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setEditing(true); } }}
          className="flex flex-1 cursor-text flex-col gap-1.5 text-left text-[length:var(--text-ui-size)] outline-none"
        >
          {note.title.trim() && <h3 className="font-semibold text-[var(--c-text)]">{note.title}</h3>}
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
      )}

      {(note.tags.length > 0 || note.reminderAt) && (
        <footer className="flex flex-wrap items-center gap-1 pt-1">
          {note.tags.map((tag) => (
            <Chip key={tag} tone="neutral">#{tag}</Chip>
          ))}
          {note.reminderAt && (
            <Chip tone="info">
              <Icon name="reminder" size={14} /> {note.reminderAt}
            </Chip>
          )}
        </footer>
      )}
    </article>
  );
}
