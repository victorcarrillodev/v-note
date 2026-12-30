import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { SnoozeOption } from "@vnote/modules/content";
import { AlertWindow, Dropdown, Button } from "@vnote/shared/design";

/** Ventana pequeña de recordatorio (RF-11): aparece sin quitar el foco y ofrece Abrir, Hecho y Posponer. */
export function ReminderPopup({ title, when, onOpen, onDone, onSnooze, onClose }: {
  title: string; when: string;
  onOpen: () => void | Promise<void>; onDone: () => void | Promise<void>; onSnooze: (o: SnoozeOption) => void | Promise<void>; onClose: () => void;
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const act = async (f: () => void | Promise<void>) => {
    try { await f(); setFailed(false); onClose(); } catch { setFailed(true); }
  };
  return (
    <AlertWindow
      title={title || "·"}
      description={when}
      onClose={onClose}
      alert={failed ? <p role="alert" className="text-[length:var(--text-ui-small-size)] text-[var(--c-danger)]">{t("reminders.popupFailed")}</p> : undefined}
      actions={
        <>
          <Button onClick={() => void act(onOpen)}>{t("reminders.openShort")}</Button>
          <Button onClick={() => void act(onDone)}>{t("reminders.done")}</Button>
          <Dropdown aria-label={t("reminders.snoozeLabel")} value="" onChange={(e) => { if (e.target.value) void act(() => onSnooze(e.target.value as SnoozeOption)); }}>
            <option value="">{t("reminders.snoozeLabel")}</option>
            <option value="10m">{t("reminders.snooze10")}</option>
            <option value="1h">{t("reminders.snooze1h")}</option>
            <option value="tomorrow">{t("reminders.snoozeTomorrow")}</option>
          </Dropdown>
        </>
      }
    />
  );
}
