import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BrandLogo, Button, Icon, InlineAlert, MUTED, PlainButton, TextField, cx } from "@vnote/shared/design";
import { Wordmark } from "./Logo";

export interface WelcomeScreenProps {
  onCreate?: (name: string) => void;
  onRestore?: () => void;
  onStartLocal?: () => void;
  onConnectGoogleDrive?: () => void;
  onConnectGitHub?: () => void;
  onOtherOptions?: () => void;
  busy?: boolean;
  error?: string | null;
}

const CHOICE_CARD =
  "flex w-full items-center gap-4 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] px-4 py-3.5 text-left transition-colors hover:border-[var(--c-accent)] hover:bg-[var(--c-raised)] disabled:pointer-events-none disabled:opacity-50";

/**
 * Primera apertura (sin espacios de trabajo): logotipo, elección de almacenamiento
 * (Solo local, Google Drive, GitHub y otras opciones) o creación directa heredada.
 */
export function WelcomeScreen({
  onCreate,
  onRestore,
  onStartLocal,
  onConnectGoogleDrive,
  onConnectGitHub,
  onOtherOptions,
  busy = false,
  error: externalError,
}: WelcomeScreenProps) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | undefined>();
  const submit = () => {
    if (!onCreate) return;
    if (name.trim() === "") { setError(t("welcome.nameRequired")); return; }
    setError(undefined);
    onCreate(name.trim());
  };

  const hasStorageFlow = Boolean(onStartLocal || onConnectGoogleDrive || onConnectGitHub);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center justify-center gap-6 px-6 py-8 text-center min-h-[calc(100vh-var(--size-header-height))]">
      <Wordmark size={48} />
      <h1 className="text-[length:var(--text-h1-size)] font-bold leading-tight">{t("welcome.title")}</h1>
      <p className="text-[length:var(--text-reading-size)] text-[var(--c-text-muted)]">{t("welcome.tagline")}</p>

      {externalError && <InlineAlert tone="error">{externalError}</InlineAlert>}

      {hasStorageFlow ? (
        <div className="flex w-full flex-col gap-3 text-left">
          <p className={cx(MUTED, "text-center")}>{t("welcome.chooseStorage")}</p>

          {onStartLocal && (
            <PlainButton disabled={busy} className={cx(CHOICE_CARD, "border-[var(--c-accent)]")} onClick={onStartLocal}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-accent)]">
                <Icon name="folder" size={20} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold text-[var(--c-text)]">{t("welcome.localTitle")}</span>
                <span className={MUTED}>{t("welcome.localDesc")}</span>
              </span>
            </PlainButton>
          )}

          {onConnectGoogleDrive && (
            <PlainButton disabled={busy} className={CHOICE_CARD} onClick={onConnectGoogleDrive}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-text)]">
                <BrandLogo brand="google-drive" size={24} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold text-[var(--c-text)]">{t("welcome.driveTitle")}</span>
                <span className={MUTED}>{t("welcome.driveDesc")}</span>
              </span>
            </PlainButton>
          )}

          {onConnectGitHub && (
            <PlainButton disabled={busy} className={CHOICE_CARD} onClick={onConnectGitHub}>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-text)]">
                <BrandLogo brand="github" size={24} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold text-[var(--c-text)]">{t("welcome.githubTitle")}</span>
                <span className={MUTED}>{t("welcome.githubDesc")}</span>
              </span>
            </PlainButton>
          )}

          {(onOtherOptions || onRestore) && (
            <div className="flex justify-center pt-1">
              <Button variant="ghost" size="sm" disabled={busy} onClick={onOtherOptions ?? onRestore}>
                {t("welcome.otherOptions")}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <>
          <form className="flex w-full flex-col gap-3 text-left" onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <TextField label={t("workspace.namePlaceholder")} ariaLabel={t("workspace.namePlaceholder")} value={name} onChange={setName} {...(error ? { error } : {})} />
            <Button type="submit" variant="primary">{t("workspace.create")}</Button>
          </form>
          {onRestore && <Button onClick={onRestore}>{t("app.restore")}</Button>}
        </>
      )}
    </div>
  );
}
