import { coreText } from "@vnote/shared/i18n";
import { useCallback, useEffect, useRef, useState } from "react";
import { AreaInput, Button } from "@vnote/shared/design";
import { ClipperHelp } from "./ClipperHelp";
import { useTranslation } from "react-i18next";
import { type Clock } from "@vnote/shared";
import { type Workspace, type WorkspaceManager } from "@vnote/modules/workspaces";
import { QuickCapture, resolveCaptureTarget } from "@vnote/modules/capture";

const SAVE_DELAY_MS = 250;
type State =
  | { phase: "loading" }
  | { phase: "empty" }
  | { phase: "choose"; workspaces: Workspace[] }
  | { phase: "ready"; workspace: Workspace };

/** Ventana mínima de captura rápida (RF-13): escribe, guarda el borrador sin parar y confirma en la Bandeja del espacio predeterminado. */
export function QuickCaptureView({ manager, clock, onSaved, onClose, embedded = false }: { manager: WorkspaceManager; clock: Clock; onSaved?: (workspaceId: string) => void; onClose?: () => void; /** Dentro de un `Dialog` que ya pone el título y el margen. */ embedded?: boolean }) {
  const { t } = useTranslation();
  const [state, setState] = useState<State>({ phase: "loading" });
  const [text, setText] = useState("");
  const [recovered, setRecovered] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cap = useRef<QuickCapture | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pending = useRef<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  const load = useCallback(async () => {
    const target = await resolveCaptureTarget(manager);
    if (target.status === "empty") { setState({ phase: "empty" }); return; }
    if (target.status === "choose") { setState({ phase: "choose", workspaces: target.workspaces }); return; }
    const opened = await manager.open(target.workspace.id);
    if (!opened.ok) { setError(opened.error.message); setState({ phase: "empty" }); return; }
    cap.current = new QuickCapture(opened.value.store, clock, t("capture.inboxTitle"));
    const draft = await cap.current.getDraft();
    setText(draft ?? ""); setRecovered(draft !== null);
    setState({ phase: "ready", workspace: target.workspace });
  }, [manager, clock, t]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (state.phase === "ready") area.current?.focus(); }, [state.phase]);

  /** Escribe de inmediato lo pendiente (al cerrar, confirmar o salir de la página). */
  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (pending.current !== null && cap.current) { const v = pending.current; pending.current = null; await cap.current.saveDraft(v); }
  }, []);
  useEffect(() => {
    const onHide = () => void flush();
    window.addEventListener("pagehide", onHide);
    return () => { window.removeEventListener("pagehide", onHide); void flush(); };
  }, [flush]);

  const onChange = (value: string) => {
    setText(value); setMessage(null); setRecovered(false);
    pending.current = value;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
  };

  const confirm = async () => {
    if (!cap.current || text.trim() === "" || state.phase !== "ready") return;
    clearTimeout(timer.current); pending.current = null;
    const r = await cap.current.confirm(text);
    if (!r.ok) { setError(coreText(r.error.message)); return; }
    setError(null); setText(""); setRecovered(false);
    setMessage(t("capture.saved", { space: state.workspace.name }));
    onSaved?.(state.workspace.id);
  };
  const cancel = async () => { await flush(); onClose?.(); };
  const discard = async () => { clearTimeout(timer.current); pending.current = null; await cap.current?.discardDraft(); setText(""); setRecovered(false); setMessage(null); area.current?.focus(); };

  const pad = embedded ? "" : "p-6";
  const heading = (cls = "") => !embedded && <h1 className={`text-[length:var(--text-dialog-title-size)] font-semibold ${cls}`}>{t("capture.title")}</h1>;
  if (state.phase === "loading") return <p role="status" className="p-6 text-[var(--c-text-muted)]">{t("app.loading")}</p>;
  if (state.phase === "empty") return <p role="status" className="p-6">{error ?? t("capture.noWorkspaces")}</p>;
  if (state.phase === "choose") {
    return (
      <section aria-label={t("capture.title")} className={`flex flex-col gap-3 ${pad}`}>
        {heading()}
        <p className="text-[var(--c-text-muted)]">{t("capture.chooseWorkspace")}</p>
        <ul className="flex flex-col gap-2">
          {state.workspaces.map((w) => (
            <li key={w.id}><Button className="w-full justify-start" aria-label={t("capture.useWorkspace", { name: w.name })} onClick={() => void manager.setCaptureDefault(w.id).then(() => load())}>{w.name}</Button></li>
          ))}
        </ul>
      </section>
    );
  }
  return (
    <section aria-label={t("capture.title")} className={`flex flex-col gap-3 ${pad}`}>
      <div>
        {heading()}
        <p className={`${embedded ? "" : "mt-1 "}text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]`}>{t("capture.destination", { space: state.workspace.name })}</p>
      </div>
      {recovered && <p role="status" className="rounded-[var(--radius-md)] bg-[var(--chip-warning-bg)] px-3 py-2 text-[length:var(--text-ui-small-size)] text-[var(--chip-warning-fg)]">{t("capture.recovered")}</p>}
      {message && <p role="status" className="rounded-[var(--radius-md)] bg-[var(--chip-success-bg)] px-3 py-2 text-[length:var(--text-ui-small-size)] text-[var(--chip-success-fg)]">{message}</p>}
      {error && <p role="alert" className="text-[length:var(--text-ui-small-size)] text-[var(--c-danger)]">{error}</p>}
      <AreaInput
        ref={area} aria-label={t("capture.noteLabel")} value={text} rows={6} className="p-3 text-[length:var(--text-reading-size)] leading-[var(--text-reading-line)]"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void confirm(); }
          else if (e.key === "Escape") { e.preventDefault(); void cancel(); }
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={() => void confirm()} disabled={text.trim() === ""}>{t("capture.save")}</Button>
        <Button onClick={() => void cancel()}>{t("capture.cancel")}</Button>
        {(recovered || text !== "") && <Button variant="ghost" onClick={() => void discard()}>{t("capture.discard")}</Button>}
        <p className="ml-auto text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{t("capture.hint")}</p>
      </div>
      <ClipperHelp />
    </section>
  );
}
