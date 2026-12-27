import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Card, Chip, SidePanel } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import { SPELL_REVIEW_EVENT, SPELL_WORKSPACE_EVENT, type SpellSession } from "../application/spellSession";
import { reviewPages, type PageReview, type PageText } from "../application/reviewWorkspace";
import type { SpellKind } from "../application/checkText";

export interface WorkspaceReviewHostProps {
  /** Texto de todas las páginas activas del espacio. */
  source: () => Promise<PageText[]>;
  /** Avisa cuando cambia lo que devuelve `source`. */
  subscribe: (listener: () => void) => () => void;
  session: SpellSession;
  onOpenPage: (pageId: string) => void;
}

const RECOUNT_DELAY_MS = 500;

/** Área de la página: sigue ahí al cambiar de página, y desde ella Tab entra en la nueva. Solo es enfocable mientras tiene el foco, para que un clic en blanco no la enfoque. */
function pageArea() {
  const area = document.getElementById("contenido");
  if (!area) return null;
  area.tabIndex = -1;
  area.addEventListener("blur", () => area.removeAttribute("tabindex"), { once: true });
  return area;
}

/** Panel lateral: revisa todo el espacio y lista las páginas con errores. Se abre con `SPELL_WORKSPACE_EVENT`. */
export function WorkspaceReviewHost({ source, subscribe, session, onOpenPage }: WorkspaceReviewHostProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const leaving = useRef(false); // «Abrir» cambia de página: el editor de antes deja de existir y no se puede volver a él
  const [rows, setRows] = useState<PageReview[] | null>(null);

  useEffect(() => {
    const on = () => { leaving.current = false; setOpen(true); };
    const yieldToPage = () => setOpen(false);
    window.addEventListener(SPELL_WORKSPACE_EVENT, on);
    window.addEventListener(SPELL_REVIEW_EVENT, yieldToPage);
    return () => { window.removeEventListener(SPELL_WORKSPACE_EVENT, on); window.removeEventListener(SPELL_REVIEW_EVENT, yieldToPage); };
  }, []);

  useEffect(() => {
    if (!open) return;
    let run = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Aceptar una palabra o cambiar un texto vuelve a contar; mientras tanto se conserva la lista. Solo vale la vuelta más reciente; las demás dejan de revisar.
    const review = () => {
      const mine = ++run;
      void source().then((pages) => reviewPages(pages, async (text, page) => (mine === run ? session.analyze(text, { page }) : []))).then((r) => { if (mine === run) setRows(r); });
    };
    setRows(null);
    review();
    const stopWords = session.subscribe?.(review);
    // shortcut: cualquier aviso (también elegir página) recuenta todo el espacio; recontar solo las páginas cambiadas si se nota lento en espacios muy grandes
    const stopText = subscribe(() => { clearTimeout(timer); timer = setTimeout(review, RECOUNT_DELAY_MS); });
    return () => { run = -1; clearTimeout(timer); stopWords?.(); stopText(); };
  }, [open, source, subscribe, session]);
  const close = useCallback(() => setOpen(false), []);

  return (
    <SidePanel open={open} onClose={close} title={t("spell.workspace.title")} closeLabel={t("spell.panel.close")} restoreFocus={() => !leaving.current || (pageArea() ?? true)}>
      <section aria-label={t("spell.workspace.title")} className="flex flex-col gap-2">
        {rows === null && <p className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("spell.workspace.loading")}</p>}
        {rows?.length === 0 && <p>{t("spell.workspace.empty")}</p>}
        {rows && rows.length > 0 && <p className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("spell.workspace.summary", { count: rows.length })}</p>}
        {rows?.map((r) => (
          <Card key={r.pageId} className="flex flex-col gap-2 p-3">
            <div className="flex items-center justify-between gap-2">
              <strong className="min-w-0 truncate">{r.title || t("spell.workspace.untitled")}</strong>
              <Button size="sm" onClick={() => { leaving.current = true; onOpenPage(r.pageId); setOpen(false); }}>{t("spell.workspace.open")}</Button>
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
