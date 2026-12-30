import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import {
  Checkbox,
  Chip,
  Icon,
  IconButton,
  Menu,
  PlainButton,
  cx,
  stickySurface,
  stickySurfaceVars,
  type MenuItem,
} from "@vnote/shared/design";
import { isTagOnlyLine, parseInlineTokens, parseStickyLines } from "../domain/markdown";
import type { StickyColor, StickyColorStyle, StickyGroup, StickyNote } from "../domain/types";
import { StickyColorPopover } from "./StickyColorPicker";

export type StickyCardActions = {
  onUpdate: (id: string, patch: { title?: string; body?: string; color?: StickyColor; colorStyle?: StickyColorStyle }) => void;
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
  onAssignGroup?: (noteId: string, groupId: string | null) => void;
  onOpenPageLink?: (title: string) => void;
  onTagClick?: (tag: string) => void;
};

/**
 * Tarjeta de sticky note: superficie adaptada con contraste AA («Lleno» o «Con panel»),
 * selección opcional en lienzo, asignación a grupos, checklists interactivos y barra de acciones.
 */
export function StickyCard({
  note,
  actions,
  groups,
  selected = false,
  selectionActive = false,
  onToggleSelect,
  className = "",
  dragHandleProps,
}: {
  note: StickyNote;
  actions: StickyCardActions;
  groups?: readonly StickyGroup[];
  selected?: boolean;
  selectionActive?: boolean;
  onToggleSelect?: (id: string, additive: boolean) => void;
  className?: string;
  dragHandleProps?: Record<string, unknown>;
}) {
  const { t } = useTranslation();
  const trashed = note.trashedAt !== null;
  const surface = stickySurface(note.color, note.colorStyle);
  const isPanel = note.colorStyle === "panel";

  const groupItems: MenuItem[] =
    !trashed && groups && actions.onAssignGroup
      ? [
          ...(note.groupId !== null
            ? [
                {
                  label: t("stickies.actions.removeFromGroup"),
                  icon: "close" as const,
                  onSelect: () => actions.onAssignGroup?.(note.id, null),
                },
              ]
            : []),
          ...groups
            .filter((g) => g.id !== note.groupId)
            .map((g) => ({
              label: `${t("stickies.actions.addToGroup")}: ${g.title || t("stickies.canvas.groupTitle")}`,
              icon: "folder" as const,
              onSelect: () => actions.onAssignGroup?.(note.id, g.id),
            })),
        ]
      : [];

  const menuItems: MenuItem[] = trashed
    ? [
        { label: t("stickies.actions.restore"), icon: "restore", onSelect: () => actions.onRestore(note.id) },
        { label: t("stickies.actions.deleteForever"), icon: "delete", danger: true, onSelect: () => actions.onDeleteForever(note.id) },
      ]
    : [
        ...groupItems,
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
          <code key={i} className="rounded-[var(--radius-base)] bg-[var(--c-card)] px-1 font-[family-name:var(--font-mono)] text-[length:var(--text-ui-small-size)] text-[var(--c-text)]">
            {tok.text}
          </code>
        );
      }
      if (tok.kind === "link") {
        return (
          <PlainButton
            key={i}
            className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--c-card)] px-1.5 py-0.5 text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text)] underline hover:bg-[var(--c-raised)]"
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
        return (
          <span key={i} style={{ color: surface.mutedColor }}>
            #{tok.tag}
          </span>
        );
      }
      return <span key={i}>{tok.text}</span>;
    });

  const lines = parseStickyLines(note.body).filter((line) => !(line.kind === "text" && isTagOnlyLine(line.text)));
  const hasFooterMeta = note.tags.length > 0 || Boolean(note.reminderAt);

  const innerContent = (
    <div
      style={isPanel ? { background: surface.panelBg, color: surface.textColor } : undefined}
      className={cx(
        "flex flex-1 flex-col gap-2",
        isPanel && "rounded-[var(--radius-md)] p-3 shadow-[var(--elevation-1)]",
      )}
    >
      {/* Cabecera: botón de selección opcional, asa de arrastre en Lienzo, contenido clicable y botón de Fijar */}
      <div className="flex items-start gap-1.5">
        {onToggleSelect && !trashed && (
          <PlainButton
            aria-label={t("stickies.canvas.selectNote")}
            aria-pressed={selected}
            onClick={(e) => {
              e.stopPropagation();
              onToggleSelect(note.id, true);
            }}
            className={cx(
              "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-opacity duration-[var(--motion-fast)] motion-reduce:transition-none",
              selected
                ? "border-[var(--c-text)] bg-[var(--c-text)] text-[var(--c-card)] opacity-100"
                : cx(
                    "border-[var(--c-border-control)] bg-[var(--c-card)] text-[var(--c-text)]",
                    selectionActive ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
                  ),
            )}
          >
            {selected && <Icon name="check" size={14} />}
          </PlainButton>
        )}

        {dragHandleProps && (
          <span
            {...dragHandleProps}
            aria-label={t("stickies.title")}
            style={{ color: surface.mutedColor }}
            className="vn-grab mt-0.5 inline-flex items-center"
          >
            <Icon name="drag" size={14} />
          </span>
        )}

        <div
          role="button"
          tabIndex={0}
          aria-label={note.title.trim() || t("stickies.untitled")}
          onClick={(e) => {
            if (onToggleSelect && (e.shiftKey || e.ctrlKey || e.metaKey)) {
              e.stopPropagation();
              onToggleSelect(note.id, true);
              return;
            }
            if (!trashed) actions.onExpand(note);
          }}
          onKeyDown={(e) => {
            if (!trashed && (e.key === "Enter" || e.key === " ")) {
              e.preventDefault();
              actions.onExpand(note);
            }
          }}
          className="flex min-w-0 flex-1 cursor-pointer flex-col gap-1.5 text-left text-[length:var(--text-ui-size)]"
        >
          {note.title.trim() && <h3 className="font-semibold leading-snug">{note.title}</h3>}
          {lines.length === 0 && !note.title.trim() ? (
            <p style={{ color: surface.mutedColor }}>{t("stickies.bodyPlaceholder")}</p>
          ) : (
            <div className="flex flex-col gap-1">
              {lines.map((line) => {
                if (line.kind === "check") {
                  return (
                    <div key={line.lineIndex} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={line.checked}
                        label={
                          <span style={line.checked ? { color: surface.mutedColor } : undefined} className={line.checked ? "line-through" : ""}>
                            {renderInline(line.text)}
                          </span>
                        }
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
                return (
                  <p key={line.lineIndex} className="min-h-4 whitespace-pre-wrap">
                    {renderInline(line.text)}
                  </p>
                );
              })}
            </div>
          )}
        </div>

        {!trashed && (
          <div
            className={cx(
              "shrink-0 transition-opacity duration-[var(--motion-fast)] motion-reduce:transition-none",
              note.pinned ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
            )}
          >
            <IconButton
              icon="favorite"
              label={note.pinned ? t("stickies.actions.unpin") : t("stickies.actions.pin")}
              aria-pressed={note.pinned}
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

      {/* Barra de acciones discreta al pie */}
      <footer
        className="flex items-center justify-end gap-0.5 pt-1 opacity-0 transition-opacity duration-[var(--motion-fast)] motion-reduce:transition-none group-hover:opacity-100 group-focus-within:opacity-100"
        onClick={(e) => e.stopPropagation()}
      >
        {!trashed && (
          <>
            <StickyColorPopover
              variant="icon"
              value={note.color}
              onChange={(c) => actions.onUpdate(note.id, { color: c })}
              colorStyle={note.colorStyle}
              onColorStyleChange={(cs) => actions.onUpdate(note.id, { colorStyle: cs })}
            />
            <IconButton icon="edit" label={t("stickies.actions.expand")} onClick={() => actions.onExpand(note)} />
          </>
        )}
        <Menu label={t("stickies.actions.more")} items={menuItems} />
      </footer>
    </div>
  );

  return (
    <article
      data-testid={`sticky-card-${note.id}`}
      data-sticky-color={note.color}
      data-sticky-style={note.colorStyle}
      style={{
        ...(stickySurfaceVars(surface) as CSSProperties),
        background: surface.background,
        color: surface.textColor,
        borderColor: surface.borderColor,
      }}
      className={cx(
        "group relative flex flex-col rounded-[var(--radius-lg)] border shadow-[var(--elevation-1)] transition-all duration-[var(--motion-base)] motion-reduce:transition-none hover:shadow-[var(--elevation-2)]",
        isPanel ? "p-2" : "p-3.5",
        selected && "vn-selected",
        className,
      )}
    >
      {innerContent}
    </article>
  );
}
