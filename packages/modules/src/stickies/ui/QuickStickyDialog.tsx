import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AreaInput, Button, ChoiceMenu, Dialog, IconButton, Input } from "@vnote/shared/design";
import { appendChecklistLine } from "../domain/markdown";
import type { StickyBoard, StickyColor } from "../domain/types";
import type { StickyService } from "../application/stickyService";
import { StickyColorPicker } from "./StickyColorPicker";

/** Diálogo de captura rápida global (Ctrl+Shift+N) para crear una sticky note sin salir de la página actual. */
export function QuickStickyDialog({
  open,
  onOpenChange,
  service,
  defaultBoardId,
  initialLinkedPage,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  service: StickyService;
  defaultBoardId?: string | null;
  initialLinkedPage?: string | null;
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
    setBody(initialLinkedPage ? `[[${initialLinkedPage}]]\n` : "");
    setColor("yellow");
    void (async () => {
      let list = await service.listBoards();
      if (list.length === 0) list = [await service.ensureDefaultBoard(t("stickies.defaultBoard"))];
      setBoards(list);
      const preferred = list.find((b) => b.id === defaultBoardId) ?? list[0]!;
      setBoardId(preferred.id);
    })();
  }, [open, service, defaultBoardId, initialLinkedPage, t]);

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
        <div
          style={{ backgroundColor: `var(--block-${color}-bg)` }}
          className="flex flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--c-border)] p-4"
        >
          <Input
            bare
            aria-label={t("stickies.titlePlaceholder")}
            placeholder={t("stickies.titlePlaceholder")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full bg-transparent text-[length:var(--text-ui-size)] font-semibold text-[var(--c-text)] outline-none"
          />
          <AreaInput
            bare
            autoFocus
            rows={4}
            aria-label={t("stickies.bodyPlaceholder")}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t("stickies.bodyPlaceholder")}
            className="w-full resize-none bg-transparent text-[length:var(--text-ui-size)] text-[var(--c-text)] outline-none"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--c-border)] pt-2">
            <StickyColorPicker value={color} onChange={setColor} />
            <IconButton
              icon="taskDone"
              label={t("stickies.composer.addChecklist")}
              onClick={() => setBody((b) => appendChecklistLine(b))}
            />
          </div>
        </div>
      </div>
    </Dialog>
  );
}
