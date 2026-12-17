import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AreaInput, Button, ChoiceMenu, Dialog, TextField } from "@vnote/shared/design";
import { STICKY_COLORS, type StickyBoard, type StickyColor } from "../domain/types";
import type { StickyService } from "../application/stickyService";

/** Diálogo de captura rápida global (Ctrl+Shift+N) para crear un post-it sin salir de la página actual. */
export function QuickStickyDialog({
  open,
  onOpenChange,
  service,
  defaultBoardId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  service: StickyService;
  defaultBoardId?: string | null;
  onCreated?: (boardId: string, noteId: string) => void;
}) {
  const { t } = useTranslation();
  const [boards, setBoards] = useState<StickyBoard[]>([]);
  const [boardId, setBoardId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [color, setColor] = useState<StickyColor>("yellow");

  useEffect(() => {
    if (!open) return;
    setTitle("");
    setBody("");
    setColor("yellow");
    void (async () => {
      let list = await service.listBoards();
      if (list.length === 0) list = [await service.ensureDefaultBoard(t("stickies.defaultBoard"))];
      setBoards(list);
      const preferred = list.find((b) => b.id === defaultBoardId) ?? list[0]!;
      setBoardId(preferred.id);
    })();
  }, [open, service, defaultBoardId, t]);

  const save = async () => {
    if (!boardId) return;
    const created = await service.createNote(boardId, { title, body, color });
    onOpenChange(false);
    onCreated?.(boardId, created.id);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("stickies.quick.title")}
      size="m"
      dirty={title.trim() !== "" || body.trim() !== ""}
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>{t("stickies.quick.cancel")}</Button>
          <Button variant="primary" disabled={!boardId || (title.trim() === "" && body.trim() === "")} onClick={() => void save()}>
            {t("stickies.quick.save")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {boards.length > 1 && (
          <ChoiceMenu
            label={t("stickies.quick.board")}
            value={boardId}
            onChange={setBoardId}
            options={boards.map((b) => ({ value: b.id, label: b.name }))}
          />
        )}
        <TextField label={t("stickies.titlePlaceholder")} value={title} onChange={setTitle} />
        <label className="flex flex-col gap-1">
          <span className="text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text-muted)]">{t("stickies.othersSection")}</span>
          <AreaInput rows={4} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t("stickies.bodyPlaceholder")} />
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
      </div>
    </Dialog>
  );
}
