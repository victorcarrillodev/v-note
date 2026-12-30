import { AreaInput } from "@vnote/shared/design";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Chip, Icon, cx } from "@vnote/shared/design";
import { localDay, shortDay } from "@vnote/modules/flashcards";
import { STUDY_BODY, STUDY_CARD, STUDY_HEAD, STUDY_SOURCE } from "./studyStyles";

/** Tarjeta de estudio dentro de la página: pregunta y respuesta. El repaso se hace en la vista «Repaso». */
export function FlashcardBlockView({ front, back, due, editable, onChange }: { front: string; back: string; due: string; editable: boolean; onChange: (patch: { front?: string; back?: string }) => void }) {
  const { t, i18n } = useTranslation();
  const [draft, setDraft] = useState({ front, back });
  useEffect(() => setDraft({ front, back }), [front, back]);
  const status = draft.front.trim() === "" ? t("study.card.incomplete")
    : due === "" ? t("study.card.new")
    : due <= localDay(Date.now()) ? t("study.card.today")
    : t("study.card.next", { date: shortDay(due, i18n.language) });
  const field = (key: "front" | "back") => (
    <label className="flex flex-col gap-1 text-[length:var(--text-ui-small-size)] leading-normal text-[var(--c-text-muted)]">
      {t(`study.card.${key}`)}
      <AreaInput bare
        rows={Math.max(key === "front" ? 1 : 2, draft[key].split("\n").length)} readOnly={!editable} data-study-source="" className={cx(STUDY_SOURCE, key === "front" && "font-semibold")} value={draft[key]}
        placeholder={t(`study.card.${key}Hint`)}
        onChange={(e) => { const value = e.target.value; setDraft((d) => ({ ...d, [key]: value })); onChange({ [key]: value }); }}
        onKeyDown={(e) => e.stopPropagation()}
      />
    </label>
  );
  return (
    <div className={cx(STUDY_CARD, "vn-flashcard")} contentEditable={false}>
      <div className={STUDY_HEAD}>
        <Icon name="flashcard" size={16} /><strong>{t("study.card.slash")}</strong>
        <Chip>{status}</Chip>
      </div>
      <div className={STUDY_BODY}>{field("front")}{field("back")}</div>
    </div>
  );
}
