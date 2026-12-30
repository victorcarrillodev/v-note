import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BrandLogo,
  Button,
  Chip,
  Disclosure,
  Icon,
  InlineAlert,
  MUTED,
  PlainButton,
  Segmented,
  TextField,
  cx,
} from "@vnote/shared/design";
import { useOptionalTheme } from "../theme/theme";
import { Wordmark } from "./Logo";
import { WelcomePreview } from "./WelcomePreview";

export interface WelcomeScreenProps {
  onCreate?: (name: string) => void;
  onRestore?: () => void;
  onStartLocal?: () => void;
  onConnectGoogleDrive?: () => void;
  onConnectDropbox?: () => void;
  onConnectLocalFolder?: () => void;
  onConnectGitHub?: () => void;
  onOtherOptions?: () => void;
  busy?: boolean;
  error?: string | null;
}

const CHOICE_CARD =
  "flex w-full items-center gap-4 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] px-4 py-3.5 text-left transition-colors hover:border-[var(--c-accent)] hover:bg-[var(--c-raised)] disabled:pointer-events-none disabled:opacity-50";

/**
 * Primera apertura (sin espacios de trabajo): diseño dividido con vista previa animada a la izquierda
 * y elección simple (Solo en este equipo vs Conectar con la nube) + tema e idioma a la derecha.
 */
export function WelcomeScreen({
  onCreate,
  onRestore,
  onStartLocal,
  onConnectGoogleDrive,
  onConnectDropbox,
  onConnectLocalFolder,
  onConnectGitHub,
  onOtherOptions,
  busy = false,
  error: externalError,
}: WelcomeScreenProps) {
  const { t, i18n } = useTranslation();
  const theme = useOptionalTheme();
  const [step, setStep] = useState<"main" | "cloud">("main");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | undefined>();

  const submit = () => {
    if (!onCreate) return;
    if (name.trim() === "") { setError(t("welcome.nameRequired")); return; }
    setError(undefined);
    onCreate(name.trim());
  };

  const hasStorageFlow = Boolean(onStartLocal || onConnectGoogleDrive || onConnectGitHub || onOtherOptions);
  const currentLang = i18n.language?.startsWith("en") ? "en" : "es";
  const currentTheme = theme?.resolved === "dark" ? "dark" : "light";

  const cloudDropbox = onConnectDropbox ?? onOtherOptions;
  const cloudFolder = onConnectLocalFolder ?? onOtherOptions;

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl items-center justify-center bg-[var(--c-canvas)] px-6 py-10 text-[var(--c-text)]">
      <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-2">
        {/* Columna izquierda: vista previa animada de la aplicación en acción */}
        <div className="hidden lg:block">
          <WelcomePreview />
        </div>

        {/* Columna derecha: marca, controles rápidos y elección de guardado */}
        <div className="mx-auto flex w-full max-w-md flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Wordmark size={40} />
            <div className="flex items-center gap-2">
              {theme && (
                <Segmented
                  compact
                  label={t("settings.theme")}
                  value={currentTheme}
                  onChange={(v) => { theme.setMode(v === "dark" ? "dark" : "light"); }}
                  options={[
                    { value: "light", label: t("welcome.themeLight") },
                    { value: "dark", label: t("welcome.themeDark") },
                  ]}
                />
              )}
              <Segmented
                compact
                label={t("settings.language")}
                value={currentLang}
                onChange={(v) => { void i18n.changeLanguage(v === "en" ? "en" : "es-MX"); }}
                options={[
                  { value: "es", label: t("welcome.langEs") },
                  { value: "en", label: t("welcome.langEn") },
                ]}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h1 className="text-[length:var(--text-h1-size)] font-bold leading-tight text-[var(--c-text)]">
              {t("welcome.title")}
            </h1>
            <p className="text-[length:var(--text-reading-size)] text-[var(--c-text-muted)]">
              {t("welcome.tagline")}
            </p>
          </div>

          {externalError && <InlineAlert tone="error">{externalError}</InlineAlert>}

          {hasStorageFlow ? (
            step === "main" ? (
              <div className="flex w-full flex-col gap-3">
                <p className={MUTED}>{t("welcome.chooseStorage")}</p>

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

                {(onConnectGoogleDrive || cloudDropbox || cloudFolder || onConnectGitHub) && (
                  <PlainButton disabled={busy} className={CHOICE_CARD} onClick={() => setStep("cloud")}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-accent)]">
                      <Icon name="backup" size={20} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-semibold text-[var(--c-text)]">{t("welcome.cloudTitle")}</span>
                      <span className={MUTED}>{t("welcome.cloudDesc")}</span>
                    </span>
                    <Icon name="expand" size={16} className="shrink-0 text-[var(--c-text-muted)]" />
                  </PlainButton>
                )}
              </div>
            ) : (
              <div className="flex w-full flex-col gap-3">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setStep("main")}>
                    <Icon name="undo" size={14} />
                    {t("welcome.back")}
                  </Button>
                </div>
                <p className={MUTED}>{t("welcome.cloudSubtitle")}</p>

                {onConnectGoogleDrive && (
                  <PlainButton disabled={busy} className={cx(CHOICE_CARD, "border-[var(--c-accent)]")} onClick={onConnectGoogleDrive}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-text)]">
                      <BrandLogo brand="google-drive" size={24} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--c-text)]">{t("welcome.driveTitle")}</span>
                        <Chip tone="info">{t("welcome.recommended")}</Chip>
                      </span>
                      <span className={MUTED}>{t("welcome.driveDesc")}</span>
                    </span>
                  </PlainButton>
                )}

                {cloudDropbox && (
                  <PlainButton disabled={busy} className={CHOICE_CARD} onClick={cloudDropbox}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-text)]">
                      <BrandLogo brand="dropbox" size={24} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-semibold text-[var(--c-text)]">{t("welcome.dropboxTitle")}</span>
                      <span className={MUTED}>{t("welcome.dropboxDesc")}</span>
                    </span>
                  </PlainButton>
                )}

                {cloudFolder && (
                  <PlainButton disabled={busy} className={CHOICE_CARD} onClick={cloudFolder}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-text)]">
                      <Icon name="folder" size={20} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-semibold text-[var(--c-text)]">{t("welcome.folderTitle")}</span>
                      <span className={MUTED}>{t("welcome.folderDesc")}</span>
                    </span>
                  </PlainButton>
                )}

                {onConnectGitHub && (
                  <Disclosure summary={t("welcome.advancedDev")}>
                    <PlainButton disabled={busy} className={CHOICE_CARD} onClick={onConnectGitHub}>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-text)]">
                        <BrandLogo brand="github" size={24} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="font-semibold text-[var(--c-text)]">{t("welcome.githubTitle")}</span>
                        <span className={MUTED}>{t("welcome.githubDesc")}</span>
                      </span>
                    </PlainButton>
                  </Disclosure>
                )}
              </div>
            )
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
      </div>
    </div>
  );
}
