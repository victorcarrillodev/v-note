import { coreText } from "@vnote/shared/i18n";
import { useEffect, useState } from "react";
import { Button, InlineAlert, TextField } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import type { WorkspaceController } from "../../session/ui/controller";
import { Dropdown } from "@vnote/shared/design";

/** Acciones sobre una nota de la Bandeja de entrada: moverla a otra página o convertirla en tarjeta (RF-13). */
export function InboxTriage({ controller, pageId }: { controller: WorkspaceController; pageId: string }) {
  const { t } = useTranslation();
  const [isNote, setIsNote] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ id: string; title: string }[]>([]);
  const [boards, setBoards] = useState<{ id: string; name: string }[]>([]);
  const [board, setBoard] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setMessage(null); setError(null);
    void controller.isInboxNote(pageId).then(async (v) => {
      if (cancelled) return;
      setIsNote(v);
      if (v) { const b = await controller.listDatabases(); if (!cancelled) { setBoards(b); setBoard(b[0]?.id ?? ""); } }
    });
    return () => { cancelled = true; };
  }, [controller, pageId]);
  useEffect(() => {
    if (!isNote || query.trim() === "") { setFound([]); return; }
    let cancelled = false;
    void controller.findPages(query).then((r) => { if (!cancelled) setFound(r.filter((p) => p.id !== pageId)); });
    return () => { cancelled = true; };
  }, [controller, isNote, query, pageId]);

  if (!isNote) return message ? <InlineAlert tone="success">{message}</InlineAlert> : null;
  const done = () => { setIsNote(false); setMessage(t("capture.moved")); };
  const move = async (parent: string | null) => { const r = await controller.moveInboxNote(pageId, parent); if (r.ok) done(); else setError(coreText(r.error.message)); };
  const toCard = async () => { const r = await controller.inboxToCard(pageId, board); if (r.ok) done(); else setError(coreText(r.error.message)); };
  return (
    <div role="region" aria-label={t("capture.triage")} className="mb-3 flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--c-border)] p-2 text-[length:var(--text-ui-small-size)]">
      <strong>{t("capture.triage")}</strong>
      {error && <InlineAlert tone="error">{error}</InlineAlert>}
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-56"><TextField label={t("capture.moveTo")} ariaLabel={t("capture.moveSearch")} value={query} onChange={setQuery} /></div>
        <Button size="sm" onClick={() => void move(null)}>{t("capture.moveRoot")}</Button>
      </div>
      {found.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {found.map((p) => <li key={p.id}><Button size="sm" aria-label={t("capture.moveInto", { title: p.title.trim() || t("app.untitled") })} onClick={() => void move(p.id)}>{p.title.trim() || t("app.untitled")}</Button></li>)}
        </ul>
      )}
      {boards.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label>{t("capture.pickBoard")}{" "}
            <Dropdown value={board} onChange={(e) => setBoard(e.target.value)}>{boards.map((b) => <option key={b.id} value={b.id}>{b.name.trim() || t("app.untitled")}</option>)}</Dropdown>
          </label>
          <Button size="sm" onClick={() => void toCard()}>{t("capture.doToCard")}</Button>
        </div>
      )}
    </div>
  );
}
