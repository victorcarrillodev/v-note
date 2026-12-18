import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Checkbox, ChoiceMenu, Dialog } from "@vnote/shared/design";
import type { LinkablePage } from "./StickyPageLinkPicker";

/**
 * Diálogo para convertir una sticky note en página nueva (raíz) o subpágina de una página existente,
 * conservando todo su contenido y checklists, con opción de archivar la sticky note original.
 */
export function StickyConvertDialog({
  open,
  pages,
  onClose,
  onConfirm,
}: {
  open: boolean;
  pages: readonly LinkablePage[];
  onClose: () => void;
  onConfirm: (opts: { parentId: string | null; archiveOriginal: boolean }) => void;
}) {
  const { t } = useTranslation();
  const [parentId, setParentId] = useState<string>("");
  const [archiveOriginal, setArchiveOriginal] = useState(true);

  if (!open) return null;

  const options = [
    { value: "", label: t("stickies.convert.root") },
    ...pages.map((p) => ({
      value: p.id,
      label: t("stickies.convert.subpageOf", { title: p.title || t("stickies.untitled") }),
    })),
  ];

  return (
    <Dialog
      open
      onOpenChange={(o) => { if (!o) onClose(); }}
      title={t("stickies.convert.title")}
      size="s"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>{t("stickies.quick.cancel")}</Button>
          <Button
            variant="primary"
            onClick={() => {
              onConfirm({ parentId: parentId || null, archiveOriginal });
              onClose();
            }}
          >
            {t("stickies.convert.confirm")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text-muted)]">
            {t("stickies.convert.destination")}
          </span>
          <ChoiceMenu
            label={t("stickies.convert.destination")}
            value={parentId}
            onChange={setParentId}
            options={options}
          />
        </div>
        <Checkbox
          checked={archiveOriginal}
          onChange={setArchiveOriginal}
          label={t("stickies.convert.archiveOriginal")}
        />
      </div>
    </Dialog>
  );
}
