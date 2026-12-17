import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AreaInput, Button, Dialog, TextField } from "@vnote/shared/design";
import { normalizeTags, STICKY_COLORS, type StickyColor, type StickyNote } from "../domain/types";

/** Diálogo ampliado para editar cómodamente un post-it: título, cuerpo, color, etiquetas y recordatorio. */
export function StickyDetailDialog({
  note,
  onClose,
  onSave,
}: {
  note: StickyNote | null;
  onClose: () => void;
  onSave: (id: string, patch: { title: string; body: string; color: StickyColor; tags: string[]; reminderAt: string | null }) => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [color, setColor] = useState<StickyColor>("yellow");
  const [tagsText, setTagsText] = useState("");
  const [reminderAt, setReminderAt] = useState("");

  useEffect(() => {
    if (!note) return;
    setTitle(note.title);
    setBody(note.body);
    setColor(note.color);
    setTagsText(note.tags.join(", "));
    setReminderAt(note.reminderAt ?? "");
  }, [note]);

  if (!note) return null;

  const dirty =
    title !== note.title ||
    body !== note.body ||
    color !== note.color ||
    tagsText !== note.tags.join(", ") ||
    reminderAt !== (note.reminderAt ?? "");

  const save = () => {
    const tags = normalizeTags(tagsText.split(","));
    onSave(note.id, { title, body, color, tags, reminderAt: reminderAt.trim() || null });
    onClose();
  };

  return (
    <Dialog
      open
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={t("stickies.detail.title")}
      size="m"
      dirty={dirty}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t("stickies.quick.cancel")}</Button>
          <Button variant="primary" onClick={save}>{t("stickies.detail.save")}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <TextField label={t("stickies.titlePlaceholder")} value={title} onChange={setTitle} />
        <label className="flex flex-col gap-1">
          <span className="text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text-muted)]">{t("stickies.othersSection")}</span>
          <AreaInput rows={6} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("stickies.bodyPlaceholder")} />
        </label>
        <div className="flex flex-wrap gap-1" role="group" aria-label={t("stickies.actions.color")}>
          {STICKY_COLORS.map((c) => (
            <Button key={c} size="sm" variant={color === c ? "primary" : "secondary"} onClick={() => setColor(c)}>
              <span
                aria-hidden="true"
                style={{ backgroundColor: `var(--block-${c}-bg)`, borderColor: `var(--block-${c}-text)` }}
                className="inline-block h-3 w-3 rounded-full border"
              />
              {t(`stickies.colors.${c}`)}
            </Button>
          ))}
        </div>
        <TextField label={t("stickies.detail.tags")} value={tagsText} onChange={setTagsText} />
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <TextField label={t("stickies.detail.reminder")} type="datetime-local" value={reminderAt} onChange={setReminderAt} />
          </div>
          {reminderAt && (
            <Button size="sm" variant="ghost" onClick={() => setReminderAt("")}>{t("stickies.actions.clearReminder")}</Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
