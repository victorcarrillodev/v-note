import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Card,
  Checkbox,
  Chip,
  Dialog,
  Icon,
  IconButton,
  InlineAlert,
  MUTED,
  cx,
  type IconName,
} from "@vnote/shared/design";

export type GuideFeatureId = "board" | "database" | "graph" | "flashcards";

export interface GuideInteractivePanelProps {
  mode: "quickIntro" | "detailedGuide";
  onGoToPersonal?: () => void;
  onTryFeature?: (feature: GuideFeatureId) => void;
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/**
 * Demostración animada silenciosa en bucle para funciones avanzadas (Tablero, Bases, Grafo, Repaso).
 * Se adapta automáticamente al tema claro/oscuro y respeta movimiento reducido.
 */
function FeatureDemoPreview({ feature, large = false }: { feature: GuideFeatureId; large?: boolean }) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = window.setInterval(() => setTick((n) => (n + 1) % 3), 1600);
    return () => window.clearInterval(id);
  }, []);

  const heightCls = large ? "h-44 p-4" : "h-28 p-3";

  if (feature === "board") {
    return (
      <div aria-hidden="true" className={cx("grid grid-cols-3 gap-2 rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-raised)]", heightCls)}>
        {[0, 1, 2].map((col) => (
          <div key={col} className="flex flex-col gap-1.5 rounded-[var(--radius-xs)] bg-[var(--c-card)] p-1.5">
            <span className="h-1.5 w-8 rounded-full bg-[var(--c-border)]" />
            <div className={cx("h-4 rounded-[var(--radius-xs)] transition-all duration-[var(--motion-slow)]", tick === col ? "bg-[var(--c-accent)]" : "bg-[var(--c-raised)]")} />
            {col < 2 && <div className="h-3 rounded-[var(--radius-xs)] bg-[var(--c-raised)]" />}
          </div>
        ))}
      </div>
    );
  }

  if (feature === "database") {
    return (
      <div aria-hidden="true" className={cx("flex flex-col justify-between gap-1.5 rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-raised)]", heightCls)}>
        {[0, 1, 2].map((row) => (
          <div key={row} className={cx("flex items-center gap-2 rounded-[var(--radius-xs)] px-2 py-1 transition-colors duration-[var(--motion-base)]", tick === row ? "bg-[var(--c-card)]" : "bg-transparent")}>
            <span className="h-2 w-2 rounded-full bg-[var(--c-accent)]" />
            <span className="h-2 flex-1 rounded-full bg-[var(--c-border)]" />
            <span className={cx("h-2 w-8 rounded-full", tick === row ? "bg-[var(--c-success)]" : "bg-[var(--c-border)]")} />
          </div>
        ))}
      </div>
    );
  }

  if (feature === "graph") {
    return (
      <div aria-hidden="true" className={cx("relative flex items-center justify-around rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-raised)]", heightCls)}>
        {[0, 1, 2].map((node) => (
          <div key={node} className="flex flex-col items-center gap-1">
            <span className={cx("flex h-7 w-7 items-center justify-center rounded-full border transition-all duration-[var(--motion-slow)]", tick === node ? "scale-110 border-[var(--c-accent)] bg-[var(--c-card)] text-[var(--c-accent)]" : "border-[var(--c-border)] bg-[var(--c-card)] text-[var(--c-text-muted)]")}>
              <Icon name="note" size={14} />
            </span>
            <span className="h-1.5 w-8 rounded-full bg-[var(--c-border)]" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div aria-hidden="true" className={cx("flex items-center justify-center rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-raised)]", heightCls)}>
      <div className={cx("flex w-full max-w-44 flex-col items-center gap-2 rounded-[var(--radius-md)] border bg-[var(--c-card)] p-3 transition-all duration-[var(--motion-slow)]", tick === 1 ? "border-[var(--c-success)]" : "border-[var(--c-accent)]")}>
        <Icon name={tick === 1 ? "success" : "flashcard"} size={16} className={tick === 1 ? "text-[var(--c-success)]" : "text-[var(--c-accent)]"} />
        <span className="h-2 w-24 rounded-full bg-[var(--c-border)]" />
      </div>
    </div>
  );
}

const FEATURE_LIST: { id: GuideFeatureId; icon: IconName }[] = [
  { id: "board", icon: "board" },
  { id: "database", icon: "database" },
  { id: "graph", icon: "graph" },
  { id: "flashcards", icon: "flashcard" },
];

/**
 * Panel interactivo embebido en las páginas de la Guía:
 * - En «Introducción rápida»: tarjetas visuales de Espacio/Página/Bloque, retos prácticos y botón a «Mis apuntes».
 * - En «Guía completa a detalle»: tarjetas con demos animadas en bucle, ampliar, «Pruébalo aquí» y casos de uso.
 */
export function GuideInteractivePanel({ mode, onGoToPersonal, onTryFeature }: GuideInteractivePanelProps) {
  const { t } = useTranslation();
  const [done, setDone] = useState<[boolean, boolean, boolean]>([false, false, false]);
  const [expanded, setExpanded] = useState<GuideFeatureId | null>(null);

  const toggle = (idx: 0 | 1 | 2) => {
    setDone((prev) => {
      const next: [boolean, boolean, boolean] = [...prev];
      next[idx] = !next[idx];
      return next;
    });
  };

  const allDone = done[0] && done[1] && done[2];

  if (mode === "quickIntro") {
    const concepts: { icon: IconName; title: string; desc: string }[] = [
      { icon: "folder", title: t("guideInteractive.conceptSpaceTitle"), desc: t("guideInteractive.conceptSpaceDesc") },
      { icon: "note", title: t("guideInteractive.conceptPageTitle"), desc: t("guideInteractive.conceptPageDesc") },
      { icon: "create", title: t("guideInteractive.conceptBlockTitle"), desc: t("guideInteractive.conceptBlockDesc") },
    ];

    return (
      <section aria-label={t("guideInteractive.conceptsTitle")} className="mt-6 flex flex-col gap-6 border-t border-[var(--c-border)] pt-6">
        <div className="flex flex-col gap-3">
          <h2 className="text-[length:var(--text-h3-size)] font-semibold text-[var(--c-text)]">
            {t("guideInteractive.conceptsTitle")}
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {concepts.map((c) => (
              <Card key={c.title} className="border border-[var(--c-border)] bg-[var(--c-card)] p-4 transition-colors hover:border-[var(--c-accent)]">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-base)] bg-[var(--c-raised)] text-[var(--c-accent)]">
                    <Icon name={c.icon} size={16} />
                  </span>
                  <span className="font-semibold text-[var(--c-text)]">{c.title}</span>
                </div>
                <p className={MUTED}>{c.desc}</p>
              </Card>
            ))}
          </div>
        </div>

        <Card className="border border-[var(--c-border)] bg-[var(--c-card)] p-5">
          <div className="flex flex-col gap-3">
            <h2 className="text-[length:var(--text-h3-size)] font-semibold text-[var(--c-text)]">
              {t("guideInteractive.challengesTitle")}
            </h2>
            <div className="flex flex-col gap-2">
              <Checkbox checked={done[0]} onChange={() => toggle(0)} label={t("guideInteractive.challenge1")} />
              <Checkbox checked={done[1]} onChange={() => toggle(1)} label={t("guideInteractive.challenge2")} />
              <Checkbox checked={done[2]} onChange={() => toggle(2)} label={t("guideInteractive.challenge3")} />
            </div>

            {allDone && (
              <InlineAlert tone="success">
                <strong>{t("guideInteractive.celebrationTitle")}</strong> — {t("guideInteractive.celebrationBody")}
              </InlineAlert>
            )}

            {onGoToPersonal && (
              <div className="pt-2">
                <Button variant="primary" onClick={onGoToPersonal}>
                  <Icon name="folder" size={16} />
                  {t("guideInteractive.goToPersonal")}
                </Button>
              </div>
            )}
          </div>
        </Card>
      </section>
    );
  }

  return (
    <section aria-label={t("guideInteractive.showcaseTitle")} className="mt-6 flex flex-col gap-6 border-t border-[var(--c-border)] pt-6">
      <div className="flex flex-col gap-3">
        <h2 className="text-[length:var(--text-h3-size)] font-semibold text-[var(--c-text)]">
          {t("guideInteractive.showcaseTitle")}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {FEATURE_LIST.map((f) => (
            <Card key={f.id} className="flex flex-col justify-between gap-3 border border-[var(--c-border)] bg-[var(--c-card)] p-4">
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Icon name={f.icon} size={16} className="text-[var(--c-accent)]" />
                    <span className="font-semibold text-[var(--c-text)]">{t(`guideInteractive.features.${f.id}.title`)}</span>
                  </div>
                  <IconButton icon="fullscreen" label={t("guideInteractive.showcaseExpand")} onClick={() => setExpanded(f.id)} />
                </div>
                <p className={MUTED}>{t(`guideInteractive.features.${f.id}.desc`)}</p>
                <FeatureDemoPreview feature={f.id} />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <Chip tone="info">{t(`guideInteractive.features.${f.id}.useCase`)}</Chip>
                {onTryFeature && (
                  <Button size="sm" variant="secondary" onClick={() => onTryFeature(f.id)}>
                    {t("guideInteractive.showcaseTry")}
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      </div>

      {expanded && (
        <Dialog
          open
          onOpenChange={(o) => { if (!o) setExpanded(null); }}
          title={t(`guideInteractive.features.${expanded}.title`)}
          description={t(`guideInteractive.features.${expanded}.desc`)}
          footer={
            <div className="flex w-full justify-end gap-2">
              <Button variant="ghost" onClick={() => setExpanded(null)}>{t("guideInteractive.showcaseClose")}</Button>
              {onTryFeature && (
                <Button variant="primary" onClick={() => { const target = expanded; setExpanded(null); onTryFeature(target); }}>
                  {t("guideInteractive.showcaseTry")}
                </Button>
              )}
            </div>
          }
        >
          <FeatureDemoPreview feature={expanded} large />
        </Dialog>
      )}
    </section>
  );
}
