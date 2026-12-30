import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Tooltip } from "@vnote/shared/design";
import type { LinkTarget } from "@vnote/modules/content";
import { useLinks } from "./LinkContext";

/** Mención de una página dentro del texto (RF-6). Muestra el título vigente; si el destino está en la papelera o ya no existe, lo indica. */
export function MentionView({ pageId, title }: { pageId: string; title: string }) {
  const { t } = useTranslation();
  const api = useLinks();
  const [target, setTarget] = useState<LinkTarget | null>(null);
  const load = useCallback(() => { void api?.resolve(pageId).then(setTarget); }, [api, pageId]);
  useEffect(load, [load]);

  const state = target?.state ?? "ok";
  const name = (target && target.state !== "missing" ? target.title : title).trim() || t("app.untitled");
  const base = "rounded-[var(--radius-base)] px-1";
  const inline = "!h-auto !px-1 !py-0 !font-normal underline";
  if (state === "ok") {
    return (
      <span contentEditable={false} data-mention={pageId} data-state="ok">
        <Button variant="ghost" className={`${inline} !bg-[var(--chip-info-bg)] !text-[var(--chip-info-fg)]`} onClick={() => api?.open(pageId)}>{`@${name}`}</Button>
      </span>
    );
  }
  if (state === "trashed") {
    return (
      <span contentEditable={false} data-mention={pageId} data-state="trashed" className={`${base} bg-[var(--chip-warning-bg)] text-[var(--chip-warning-fg)]`}>
        <span>{`@${name} `}</span><span>{t("links.inTrash")}</span>{" "}
        <Button variant="ghost" className={inline} onClick={() => void api?.restore(pageId).then(load)}>{t("links.restore")}</Button>
      </span>
    );
  }
  return (
    <Tooltip label={t("links.broken")}>
      <span contentEditable={false} data-mention={pageId} data-state="missing" className={`${base} bg-[var(--chip-error-bg)] text-[var(--c-danger)] line-through`}>
        {`@${name}`}<span className="sr-only">{` ${t("links.broken")}`}</span>
      </span>
    </Tooltip>
  );
}
