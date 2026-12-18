import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AreaInput, Button, Dialog, Icon, IconButton, Input, MUTED, TextField } from "@vnote/shared/design";
import { appendChecklistLine, appendPageLink } from "../domain/markdown";
import { normalizeTags, type StickyColor, type StickyNote } from "../domain/types";
import { StickyColorPicker } from "./StickyColorPicker";
import { StickyMentionSuggest, StickyPageLinkPicker, type LinkablePage } from "./StickyPageLinkPicker";

/**
 * Modal limpio centrado estilo Google Keep para editar una sticky note:
 * conserva el color de la nota, permite checklist en 1 clic, vincular páginas, fijar, archivar,
 * recordatorio y se guarda automáticamente al cerrar.
 */
export function StickyDetailDialog({
  note,
  pages = [],
  onClose,
  onSave,
  onPin,
  onArchive,
  onCreateLinkedPage,
}: {
  note: StickyNote | null;
  pages?: readonly LinkablePage[];
  onClose: () => void;
  onSave: (id: string, patch: { title: string; body: string; color: StickyColor; tags: string[]; reminderAt: string | null }) => void;
  onPin?: (id: string, pinned: boolean) => void;
  onArchive?: (id: string, archived: boolean) => void;
  onCreateLinkedPage?: (title: string) => Promise<string | null> | void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [color, setColor] = useState<StickyColor>("yellow");
  const [tagsText, setTagsText] = useState("");
  const [reminderAt, setReminderAt] = useState("");
  const [pinned, setPinned] = useState(false);

  useEffect(() => {
    if (!note) return;
    setTitle(note.title);
    setBody(note.body);
    setColor(note.color);
    setTagsText(note.tags.join(", "));
    setReminderAt(note.reminderAt ?? "");
    setPinned(note.pinned);
  }, [note]);

  if (!note) return null;

  const dirty =
    title !== note.title ||
    body !== note.body ||
    color !== note.color ||
    tagsText !== note.tags.join(", ") ||
    reminderAt !== (note.reminderAt ?? "");

  const commitAndClose = () => {
    if (dirty) {
      const tags = normalizeTags(tagsText.split(","));
      onSave(note.id, { title, body, color, tags, reminderAt: reminderAt.trim() || null });
    }
    onClose();
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => { if (!o) commitAndClose(); }}
      title={t("stickies.detail.title")}
      size="m"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <span className={MUTED}>{t("stickies.detail.autosaved")}</span>
          <Button variant="primary" onClick={commitAndClose}>{t("stickies.actions.done")}</Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {/* Superficie teñida con el color de la sticky note */}
        <div
          style={{ backgroundColor: `var(--block-${color}-bg)` }}
          className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--c-border)] p-4"
        >
          <div className="flex items-center gap-2">
            <Input
              bare
              aria-label={t("stickies.titlePlaceholder")}
              placeholder={t("stickies.titlePlaceholder")}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-transparent text-[length:var(--text-h3-size)] font-semibold text-[var(--c-text)] outline-none"
            />
            {onPin && (
              <IconButton
                icon="favorite"
                label={pinned ? t("stickies.actions.unpin") : t("stickies.actions.pin")}
                className={pinned ? "text-[var(--c-accent)]" : undefined}
                onClick={() => {
                  const next = !pinned;
                  setPinned(next);
                  onPin(note.id, next);
                }}
              />
            )}
            {onArchive && (
              <IconButton
                icon="inbox"
                label={note.archived ? t("stickies.actions.unarchive") : t("stickies.actions.archive")}
                onClick={() => {
                  commitAndClose();
                  onArchive(note.id, !note.archived);
                }}
              />
            )}
          </div>

          <AreaInput
            bare
            autoFocus
            rows={6}
            aria-label={t("stickies.bodyPlaceholder")}
            placeholder={t("stickies.bodyPlaceholder")}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            className="w-full resize-none bg-transparent text-[length:var(--text-ui-size)] text-[var(--c-text)] outline-none"
          />

          <StickyMentionSuggest body={body} pages={pages} onInsert={setBody} />

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--c-border)] pt-2.5">
            <StickyColorPicker value={color} onChange={setColor} />
            <div className="ml-auto flex items-center gap-1">
              <IconButton
                icon="taskDone"
                label={t("stickies.composer.addChecklist")}
                onClick={() => setBody((b) => appendChecklistLine(b))}
              />
              {pages.length > 0 && (
                <StickyPageLinkPicker
                  pages={pages}
                  onSelect={(pageTitle) => setBody((b) => appendPageLink(b, pageTitle))}
                  {...(onCreateLinkedPage ? { onCreatePage: onCreateLinkedPage } : {})}
                />
              )}
            </div>
          </div>
        </div>

        {/* Etiquetas y Recordatorio */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <TextField label={t("stickies.detail.tags")} value={tagsText} onChange={setTagsText} />
          <div className="flex items-end gap-1.5">
            <div className="flex-1">
              <TextField label={t("stickies.detail.reminder")} type="datetime-local" value={reminderAt} onChange={setReminderAt} />
            </div>
            {reminderAt && (
              <IconButton icon="close" label={t("stickies.actions.clearReminder")} onClick={() => setReminderAt("")} />
            )}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
