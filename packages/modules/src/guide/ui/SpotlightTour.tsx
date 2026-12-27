import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { brand } from "@vnote/shared";
import { Button, Card, Chip, Icon, Progress, cx, type IconName } from "@vnote/shared/design";

export interface SpotlightTourProps {
  open: boolean;
  onClose: () => void;
  onFinish?: () => void;
}

interface TourStep {
  id: "workspace" | "newPage" | "slash" | "search";
  selector: string;
  icon: IconName;
  titleKey: string;
  bodyKey: string;
  tipKey: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: "workspace",
    selector: '[data-tour="workspace-switcher"]',
    icon: "folder",
    titleKey: "welcomeModal.step1.title",
    bodyKey: "welcomeModal.step1.body",
    tipKey: "welcomeModal.step1.tip",
  },
  {
    id: "newPage",
    selector: '[data-tour="new-page"]',
    icon: "create",
    titleKey: "welcomeModal.step2.title",
    bodyKey: "welcomeModal.step2.body",
    tipKey: "welcomeModal.step2.tip",
  },
  {
    id: "slash",
    selector: '[data-tour="editor-area"]',
    icon: "keyboard",
    titleKey: "welcomeModal.step3.title",
    bodyKey: "welcomeModal.step3.body",
    tipKey: "welcomeModal.step3.tip",
  },
  {
    id: "search",
    selector: '[data-tour="search-trigger"]',
    icon: "search",
    titleKey: "welcomeModal.step4.title",
    bodyKey: "welcomeModal.step4.body",
    tipKey: "welcomeModal.step4.tip",
  },
];

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function measureSelector(selector: string): TargetRect | null {
  if (typeof document === "undefined") return null;
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

/**
 * Recorrido interactivo tipo Spotlight (no bloqueante): resalta elementos reales de la interfaz
 * y avanza automáticamente cuando la persona realiza la acción indicada.
 */
export function SpotlightTour({ open, onClose, onFinish }: SpotlightTourProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const [justDone, setJustDone] = useState(false);
  const [rect, setRect] = useState<TargetRect | null>(null);

  const current = TOUR_STEPS[step]!;
  const isLast = step === TOUR_STEPS.length - 1;

  const finish = useCallback(() => {
    setStep(0);
    setJustDone(false);
    onFinish?.();
    onClose();
  }, [onClose, onFinish]);

  const skip = useCallback(() => {
    setStep(0);
    setJustDone(false);
    onClose();
  }, [onClose]);

  const completeActionAndAdvance = useCallback(() => {
    if (justDone) return;
    setJustDone(true);
    window.setTimeout(() => {
      setJustDone(false);
      if (isLast) finish();
      else setStep((s) => Math.min(TOUR_STEPS.length - 1, s + 1));
    }, 650);
  }, [finish, isLast, justDone]);

  // Medir el elemento objetivo al cambiar de paso o redimensionar la ventana.
  useEffect(() => {
    if (!open) return;
    const update = () => setRect(measureSelector(current.selector));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [open, current.selector]);

  // Detectar la acción real del paso actual para avanzar automáticamente.
  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") { skip(); return; }
      if (current.id === "slash" && e.key === "/" && !e.ctrlKey && !e.metaKey) {
        completeActionAndAdvance();
      }
      if (current.id === "search" && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        completeActionAndAdvance();
      }
    };

    const onPointerDown = (e: Event) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (current.id === "workspace" && target.closest('[data-tour="workspace-switcher"]')) {
        completeActionAndAdvance();
      } else if (current.id === "newPage" && target.closest('[data-tour="new-page"]')) {
        completeActionAndAdvance();
      } else if (current.id === "search" && target.closest('[data-tour="search-trigger"]')) {
        completeActionAndAdvance();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("click", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("click", onPointerDown, true);
    };
  }, [open, current.id, completeActionAndAdvance, skip]);

  if (!open) return null;

  const progressValue = Math.round(((step + (justDone ? 1 : 0)) / TOUR_STEPS.length) * 100);

  return (
    <>
      {/* Aro resaltador no bloqueante sobre el elemento real */}
      {rect && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed z-[var(--z-tooltip)] rounded-[var(--radius-md)] border-2 border-[var(--c-accent)] shadow-[var(--elevation-3)] transition-all duration-[var(--motion-slow)]"
          style={{
            top: Math.max(4, rect.top - 4),
            left: Math.max(4, rect.left - 4),
            width: rect.width + 8,
            height: rect.height + 8,
          }}
        />
      )}

      {/* Tarjeta flotante interactiva del recorrido */}
      <div
        role="region"
        data-right-edge
        aria-label={t("welcomeModal.title", { app: brand.name })}
        className="fixed bottom-6 right-6 z-[var(--z-dialog)] w-80 max-w-[calc(100vw-2rem)]"
      >
        <Card className="border border-[var(--c-accent)] bg-[var(--c-card)] p-4 shadow-[var(--elevation-3)]">
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  className={cx(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] transition-transform duration-[var(--motion-base)]",
                    justDone ? "scale-110 bg-[var(--c-raised)] text-[var(--c-success)]" : "bg-[var(--c-raised)] text-[var(--c-accent)]",
                  )}
                >
                  <Icon name={justDone ? "success" : current.icon} size={16} />
                </span>
                <div className="min-w-0">
                  <Chip tone={justDone ? "success" : "info"}>
                    {justDone ? t("welcomeModal.actionDone") : t("welcomeModal.stepBadge", { current: step + 1, total: TOUR_STEPS.length })}
                  </Chip>
                  <h3 className="mt-1 text-[length:var(--text-ui-size)] font-semibold text-[var(--c-text)]">
                    {t(current.titleKey)}
                  </h3>
                </div>
              </div>
            </div>

            <Progress value={progressValue} label={t("welcomeModal.subtitle", { current: step + 1, total: TOUR_STEPS.length })} />

            <p className="text-[length:var(--text-ui-small-size)] leading-relaxed text-[var(--c-text)]">
              {t(current.bodyKey)}
            </p>

            <div className="rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-raised)] px-2.5 py-2 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
              {t(current.tipKey)}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <Button variant="ghost" size="sm" onClick={skip}>
                {t("welcomeModal.skip")}
              </Button>
              <div className="flex items-center gap-1.5">
                {step > 0 && (
                  <Button variant="secondary" size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))}>
                    {t("welcomeModal.prev")}
                  </Button>
                )}
                {isLast ? (
                  <Button variant="primary" size="sm" onClick={finish}>
                    {t("welcomeModal.start")}
                  </Button>
                ) : (
                  <Button variant="primary" size="sm" onClick={() => setStep((s) => Math.min(TOUR_STEPS.length - 1, s + 1))}>
                    {t("welcomeModal.next")}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Card>
      </div>
    </>
  );
}
