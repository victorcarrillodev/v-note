import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, PlainButton } from "@vnote/shared/design";
import { useToasts } from "@vnote/shared/feedback";
import type { DiagramFlashcardPort } from "../ports/diagramPorts";

/** Etiqueta del diagrama que se tapa en repaso; `rect` en píxeles relativos a la capa. */
export type StudyLabel = { id: string; text: string; rect: { x: number; y: number; w: number; h: number } };

/** Estado del Modo Repaso (spec 017, RF-31): qué etiquetas están reveladas. Vive en memoria: no toca el documento. */
export function useDiagramStudyMode(ids: readonly string[]) {
  const [active, setActive] = useState(false);
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
  const total = ids.length;
  const shown = ids.filter((id) => revealed.has(id)).length;
  const toggle = useCallback(() => { setActive((a) => !a); setRevealed(new Set()); }, []);
  const reveal = useCallback((id: string) => setRevealed((r) => new Set(r).add(id)), []);
  const revealAll = useCallback(() => setRevealed(new Set(ids)), [ids]);
  const hideAll = useCallback(() => setRevealed(new Set()), []);
  return useMemo(() => ({ active, toggle, revealed, reveal, revealAll, hideAll, shown, total }), [active, toggle, revealed, reveal, revealAll, hideAll, shown, total]);
}
export type DiagramStudyMode = ReturnType<typeof useDiagramStudyMode>;

type OverlayProps = { labels: StudyLabel[]; study: DiagramStudyMode; title?: string | undefined; flashcards?: DiagramFlashcardPort | undefined };

/** Tapas del Modo Repaso: un botón sobre cada etiqueta sin revelar; va dentro del lienzo (posición relativa). */
export function StudyCovers({ labels, study }: Pick<OverlayProps, "labels" | "study">) {
  const { t } = useTranslation();
  if (!study.active) return null;
  return (
    <div data-study-overlay className="pointer-events-none absolute inset-0">
      {labels.filter((l) => !study.revealed.has(l.id)).map((l) => (
        <PlainButton key={l.id} data-occlusion={l.id} aria-label={t("diagrams.study.hiddenHint")} onClick={() => study.reveal(l.id)}
          style={{ left: l.rect.x, top: l.rect.y, width: l.rect.w, height: l.rect.h }}
          className="pointer-events-auto absolute rounded-[var(--radius-md)] bg-[var(--c-raised)] shadow-[var(--elevation-1)] hover:bg-[var(--c-border)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--c-accent)]" />
      ))}
    </div>
  );
}

/** Barra del Modo Repaso: progreso, revelar/ocultar todo, crear tarjeta y salir. */
export function StudyToolbar({ labels, study, title, flashcards }: OverlayProps) {
  const { t } = useTranslation();
  const toasts = useToasts();
  if (!study.active) return null;
  const createCard = async () => {
    await flashcards?.createCard({ front: title?.trim() || t("diagrams.study.button"), back: labels.map((l) => l.text).filter(Boolean).join("\n") });
    toasts.add({ key: "diagram-card-created", tone: "success", message: t("diagrams.study.cardCreated") });
  };
  return (
    <div role="toolbar" aria-label={t("diagrams.study.button")} className="flex flex-wrap items-center gap-2 text-[length:var(--text-ui-small-size)]">
      <span role="status" className="text-[var(--c-text-muted)]">{t("diagrams.study.progress", { shown: study.shown, total: study.total })}</span>
      <Button size="sm" variant="ghost" onClick={study.revealAll} disabled={study.shown === study.total}>{t("diagrams.study.revealAll")}</Button>
      <Button size="sm" variant="ghost" onClick={study.hideAll} disabled={study.shown === 0}>{t("diagrams.study.hideAll")}</Button>
      {flashcards && <Button size="sm" variant="ghost" onClick={() => void createCard()} disabled={labels.length === 0}>{t("diagrams.study.createCard")}</Button>}
      <Button size="sm" onClick={study.toggle}>{t("diagrams.study.exit")}</Button>
    </div>
  );
}

/** Capa completa del Modo Repaso (tapas + barra), para editores sin `DiagramShell`. */
export function StudyOcclusionOverlay(p: OverlayProps) {
  return <><StudyCovers labels={p.labels} study={p.study} /><StudyToolbar {...p} /></>;
}
