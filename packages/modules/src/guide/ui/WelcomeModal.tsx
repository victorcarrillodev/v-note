import { useState } from "react";
import { useTranslation } from "react-i18next";
import { brand } from "@vnote/shared";
import { Button, Chip, Dialog, Icon, type IconName } from "@vnote/shared/design";

export interface WelcomeModalProps {
  open: boolean;
  onClose: () => void;
  onFinish?: () => void;
}

interface StepSpec {
  icon: IconName;
  titleKey: string;
  bodyKey: string;
  tipKey: string;
}

const STEPS: StepSpec[] = [
  { icon: "folder", titleKey: "welcomeModal.step1.title", bodyKey: "welcomeModal.step1.body", tipKey: "welcomeModal.step1.tip" },
  { icon: "keyboard", titleKey: "welcomeModal.step2.title", bodyKey: "welcomeModal.step2.body", tipKey: "welcomeModal.step2.tip" },
  { icon: "flashcard", titleKey: "welcomeModal.step3.title", bodyKey: "welcomeModal.step3.body", tipKey: "welcomeModal.step3.tip" },
  { icon: "backup", titleKey: "welcomeModal.step4.title", bodyKey: "welcomeModal.step4.body", tipKey: "welcomeModal.step4.tip" },
];

/**
 * Modal de bienvenida por pasos (stepper) que se muestra en la primera apertura
 * sobre el Espacio de Bienvenida y puede reabrirse desde la paleta de comandos.
 */
export function WelcomeModal({ open, onClose, onFinish }: WelcomeModalProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const current = STEPS[step]!;
  const isLast = step === STEPS.length - 1;

  const finish = () => {
    setStep(0);
    onFinish?.();
    onClose();
  };

  const skip = () => {
    setStep(0);
    onClose();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => { if (!next) skip(); }}
      title={t("welcomeModal.title", { app: brand.name })}
      description={t("welcomeModal.subtitle", { current: step + 1, total: STEPS.length })}
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Button variant="ghost" onClick={skip}>{t("welcomeModal.skip")}</Button>
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button variant="secondary" onClick={() => setStep((s) => Math.max(0, s - 1))}>
                {t("welcomeModal.prev")}
              </Button>
            )}
            {isLast ? (
              <Button variant="primary" onClick={finish}>{t("welcomeModal.start")}</Button>
            ) : (
              <Button variant="primary" onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}>
                {t("welcomeModal.next")}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4 py-1">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-accent)]">
            <Icon name={current.icon} size={20} />
          </span>
          <div className="min-w-0">
            <Chip tone="info">{t("welcomeModal.stepBadge", { current: step + 1, total: STEPS.length })}</Chip>
            <h3 className="mt-1 text-[length:var(--text-ui-size)] font-semibold text-[var(--c-text)]">{t(current.titleKey)}</h3>
          </div>
        </div>
        <p className="text-[length:var(--text-ui-size)] leading-relaxed text-[var(--c-text)]">{t(current.bodyKey)}</p>
        <div className="rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)] px-3 py-2 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
          {t(current.tipKey)}
        </div>
      </div>
    </Dialog>
  );
}
