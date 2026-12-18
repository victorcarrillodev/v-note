import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Card, Chip, Icon, MUTED, cx } from "@vnote/shared/design";

const PHASE_MS = 1800;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/**
 * Vista previa animada en bucle suave para la pantalla inicial de bienvenida.
 * Muestra cómo una nota cobra vida al escribir `/`, abrir el menú de bloques y organizar ideas.
 */
export function WelcomePreview() {
  const { t } = useTranslation();
  const [phase, setPhase] = useState<number>(() => (prefersReducedMotion() ? 3 : 0));

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = window.setInterval(() => setPhase((p) => (p + 1) % 4), PHASE_MS);
    return () => window.clearInterval(id);
  }, []);

  const showMenu = phase === 1;
  const showTasks = phase >= 2;
  const showCards = phase >= 3;

  return (
    <div className="flex w-full flex-col gap-3" aria-hidden="true">
      <Card className="overflow-hidden border border-[var(--c-border)] bg-[var(--c-card)] shadow-[var(--elevation-2)]">
        {/* Barra superior simulada del cuaderno */}
        <div className="flex items-center justify-between border-b border-[var(--c-border)] bg-[var(--c-sidebar)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-[var(--radius-base)] bg-[var(--c-raised)] text-[var(--c-accent)]">
              <Icon name="note" size={14} />
            </span>
            <span className="text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text)]">
              {t("welcome.previewNoteTitle")}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {[0, 1, 2, 3].map((dot) => (
              <span
                key={dot}
                className={cx(
                  "h-1.5 w-1.5 rounded-full transition-colors duration-[var(--motion-base)]",
                  phase === dot ? "bg-[var(--c-accent)]" : "bg-[var(--c-border)]",
                )}
              />
            ))}
          </div>
        </div>

        {/* Lienzo simulado de la nota */}
        <div className="flex min-h-64 flex-col gap-3 p-5 text-left">
          <div className="text-[length:var(--text-h3-size)] font-bold text-[var(--c-text)]">
            {t("welcome.previewNoteTitle")}
          </div>

          {/* Línea de escritura con `/` */}
          <div className="flex items-center gap-2 rounded-[var(--radius-base)] bg-[var(--c-raised)] px-3 py-2 text-[length:var(--text-ui-size)] text-[var(--c-text)] transition-all duration-[var(--motion-slow)]">
            <Icon name="edit" size={14} className="text-[var(--c-accent)]" />
            <span className="font-mono text-[length:var(--text-ui-small-size)]">
              {phase === 0 ? "/" : t("welcome.previewTyping")}
            </span>
            <span className="inline-block h-4 w-0.5 animate-pulse bg-[var(--c-accent)]" />
          </div>

          {/* Fase 1: menú de bloques `/` */}
          {showMenu && (
            <div className="flex flex-col gap-1 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-2 shadow-[var(--elevation-2)] transition-all duration-[var(--motion-base)]">
              <span className="px-2 py-0.5 text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text-muted)]">
                {t("welcome.previewMenuTitle")}
              </span>
              <div className="flex items-center gap-2 rounded-[var(--radius-base)] bg-[var(--c-raised)] px-2 py-1.5 text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-accent)]">
                <Icon name="taskDone" size={14} />
                <span>{t("welcome.previewMenuList")}</span>
              </div>
              <div className="flex items-center gap-2 px-2 py-1.5 text-[length:var(--text-ui-small-size)] text-[var(--c-text)]">
                <Icon name="reflow" size={14} className="text-[var(--c-text-muted)]" />
                <span>{t("welcome.previewMenuDiagram")}</span>
              </div>
              <div className="flex items-center gap-2 px-2 py-1.5 text-[length:var(--text-ui-small-size)] text-[var(--c-text)]">
                <Icon name="flashcard" size={14} className="text-[var(--c-text-muted)]" />
                <span>{t("welcome.previewMenuCard")}</span>
              </div>
            </div>
          )}

          {/* Fase 2 y 3: lista de tareas + tarjeta visual */}
          {showTasks && (
            <div className="flex flex-col gap-2 transition-all duration-[var(--motion-slow)]">
              <div className="flex items-center gap-2 text-[length:var(--text-ui-size)] text-[var(--c-text)]">
                <Icon name="taskDone" size={16} className="text-[var(--c-success)]" />
                <span className={showCards ? "line-through text-[var(--c-text-muted)]" : ""}>{t("welcome.previewTask1")}</span>
              </div>
              <div className="flex items-center gap-2 text-[length:var(--text-ui-size)] text-[var(--c-text)]">
                <Icon name="task" size={16} className="text-[var(--c-text-muted)]" />
                <span>{t("welcome.previewTask2")}</span>
              </div>
            </div>
          )}

          {showCards && (
            <div className="mt-1 grid grid-cols-2 gap-2.5 transition-all duration-[var(--motion-slow)]">
              <div className="rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)] p-3">
                <div className="mb-1 flex items-center gap-1.5">
                  <Icon name="tip" size={14} className="text-[var(--c-accent)]" />
                  <span className="text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text)]">
                    {t("welcome.previewCardTitle")}
                  </span>
                </div>
                <p className={MUTED}>{t("welcome.previewCardBody")}</p>
              </div>
              <div className="flex flex-col justify-between rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)] p-3">
                <div className="flex items-center gap-1.5">
                  <Icon name="graph" size={14} className="text-[var(--c-accent)]" />
                  <span className="text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text)]">
                    {t("welcome.previewMenuDiagram")}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  <Chip tone="info">{t("welcome.previewMenuCard")}</Chip>
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>

      <p className="text-center text-[length:var(--text-ui-size)] font-medium text-[var(--c-text-muted)]">
        {t("welcome.promise")}
      </p>
    </div>
  );
}
