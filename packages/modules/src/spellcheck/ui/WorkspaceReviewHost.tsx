import { useEffect, useState } from "react";
import { Button, Card, Chip, SidePanel } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import { SPELL_WORKSPACE_EVENT, type SpellSession } from "../application/spellSession";
import { reviewPages, type PageReview, type PageText } from "../application/reviewWorkspace";
import type { SpellKind } from "../application/checkText";

export interface WorkspaceReviewHostProps {
  /** Texto de todas las páginas activas del espacio. */
  source: () => Promise<PageText[]>;
  session: SpellSession;
  onOpenPage: (pageId: string) => void;
}

/** Panel lateral: revisa todo el espacio y lista las páginas con errores. Se abre con `SPELL_WORKSPACE_EVENT`. */
export function WorkspaceReviewHost({ source, session, onOpenPage }: WorkspaceReviewHostProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<PageReview[] | null>(null);

  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(SPELL_WORKSPACE_EVENT, on);
    return () => window.removeEventListener(SPELL_WORKSPACE_EVENT, on);
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setRows(null);
    void source().then((pages) => reviewPages(pages, (text) => session.analyze(text))).then((r) => { if (!cancelled) setRows(r); });
    return () => { cancelled = true; };
  }, [open, source, session]);

  return (
    <SidePanel open={open} onClose={() => setOpen(false)} title={t("spell.workspace.title")} closeLabel={t("spell.panel.close")}>
      <section aria-label={t("spell.workspace.title")} className="flex flex-col gap-2">
        {rows === null && <p className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("spell.workspace.loading")}</p>}
        {rows?.length === 0 && <p>{t("spell.workspace.empty")}</p>}
        {rows && rows.length > 0 && <p className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("spell.workspace.summary", { count: rows.length })}</p>}
        {rows?.map((r) => (
          <Card key={r.pageId} className="flex flex-col gap-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <strong className="min-w-0 truncate">{r.title || t("spell.workspace.untitled")}</strong>
              <Button size="sm" onClick={() => { onOpenPage(r.pageId); setOpen(false); }}>{t("spell.workspace.open")}</Button>
            </div>
            <div className="flex flex-wrap gap-1">
              {(Object.entries(r.byKind) as [SpellKind, number][]).map(([k, n]) => <Chip key={k} tone="neutral">{t(`spell.kind.${k}`)}: {n}</Chip>)}
            </div>
          </Card>
        ))}
      </section>
    </SidePanel>
  );
}
