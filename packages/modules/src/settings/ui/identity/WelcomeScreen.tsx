import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BrandLogo,
  Button,
  Chip,
  Disclosure,
  Icon,
  InlineAlert,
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
  "flex w-full items-center gap-4 rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] px-5 py-4 text-left shadow-[var(--elevation-1)] transition-colors duration-[var(--motion-base)] hover:border-[var(--c-accent)] hover:bg-[var(--c-raised)] disabled:pointer-events-none disabled:opacity-50";

const CARD_TITLE = "text-[length:var(--text-h3-size)] font-semibold leading-snug text-[var(--c-text)]";
const CARD_DESC = "text-[length:var(--text-ui-size)] leading-snug text-[var(--c-text-muted)]";

/**
 * Primera apertura (sin espacios de trabajo): diseño editorial dividido a sangre completa.
 * Mitad izquierda: fondo vivo de extremo a extremo con 5 videos de 30 s en rotación aleatoria y secuencial.
 * Mitad derecha: logotipo protagonista, controles de tema/idioma y elección de guardado con tipografía amplia.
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
    <div className="grid min-h-screen w-full grid-cols-1 bg-[var(--c-canvas)] text-[var(--c-text)] lg:grid-cols-[1.08fr_0.92fr]">
      {/* Mitad izquierda a sangre completa: video HD como fondo vivo de borde a borde */}
      <WelcomePreview />

      {/* Mitad derecha: identidad protagonista, controles rápidos y flujo de bienvenida */}
      <div className="flex min-h-screen flex-col justify-between bg-[var(--c-canvas)] px-8 py-7 lg:border-l lg:border-[var(--c-border)] lg:px-14 lg:py-9">
        {/* Cabecera superior derecha: logotipo grande y controles rápidos */}
        <header className="flex flex-wrap items-center justify-between gap-4">
          <Wordmark
            size={52}
            textClassName="text-[length:var(--text-h1-size)] font-bold tracking-tight text-[var(--c-text)]"
          />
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
        </header>

        {/* Bloque central de bienvenida con tipografía editorial amplia */}
        <div className="mx-auto my-auto flex w-full max-w-lg flex-col gap-7 py-8">
          <div className="flex flex-col gap-3">
            <h1 className="text-[length:var(--text-page-title-size)] font-bold leading-[var(--text-page-title-line)] tracking-tight text-[var(--c-text)]">
              {t("welcome.title")}
            </h1>
            <p className="text-[length:var(--text-h3-size)] leading-relaxed text-[var(--c-text-muted)]">
              {t("welcome.tagline")}
            </p>
          </div>

          {externalError && <InlineAlert tone="error">{externalError}</InlineAlert>}

          {hasStorageFlow ? (
            step === "main" ? (
              <div className="flex w-full flex-col gap-3.5">
                <p className="text-[length:var(--text-reading-size)] font-medium text-[var(--c-text-muted)]">
                  {t("welcome.chooseStorage")}
                </p>

                {onStartLocal && (
                  <PlainButton disabled={busy} className={cx(CHOICE_CARD, "border-[var(--c-accent)]")} onClick={onStartLocal}>
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-accent)]">
                      <Icon name="folder" size={24} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className={CARD_TITLE}>{t("welcome.localTitle")}</span>
                      <span className={CARD_DESC}>{t("welcome.localDesc")}</span>
                    </span>
                  </PlainButton>
                )}

                {(onConnectGoogleDrive || cloudDropbox || cloudFolder || onConnectGitHub) && (
                  <PlainButton disabled={busy} className={CHOICE_CARD} onClick={() => setStep("cloud")}>
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-accent)]">
                      <Icon name="backup" size={24} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className={CARD_TITLE}>{t("welcome.cloudTitle")}</span>
                      <span className={CARD_DESC}>{t("welcome.cloudDesc")}</span>
                    </span>
                    <Icon name="expand" size={20} className="shrink-0 text-[var(--c-text-muted)]" />
                  </PlainButton>
                )}
              </div>
            ) : (
              <div className="flex w-full flex-col gap-3.5">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setStep("main")}>
                    <Icon name="undo" size={14} />
                    {t("welcome.back")}
                  </Button>
                </div>
                <p className="text-[length:var(--text-reading-size)] font-medium text-[var(--c-text-muted)]">
                  {t("welcome.cloudSubtitle")}
                </p>

                {onConnectGoogleDrive && (
                  <PlainButton disabled={busy} className={cx(CHOICE_CARD, "border-[var(--c-accent)]")} onClick={onConnectGoogleDrive}>
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-text)]">
                      <BrandLogo brand="google-drive" size={28} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-center gap-2">
                        <span className={CARD_TITLE}>{t("welcome.driveTitle")}</span>
                        <Chip tone="info">{t("welcome.recommended")}</Chip>
                      </span>
                      <span className={CARD_DESC}>{t("welcome.driveDesc")}</span>
                    </span>
                  </PlainButton>
                )}

                {cloudDropbox && (
                  <PlainButton disabled={busy} className={CHOICE_CARD} onClick={cloudDropbox}>
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-text)]">
                      <BrandLogo brand="dropbox" size={28} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className={CARD_TITLE}>{t("welcome.dropboxTitle")}</span>
                      <span className={CARD_DESC}>{t("welcome.dropboxDesc")}</span>
                    </span>
                  </PlainButton>
                )}

                {cloudFolder && (
                  <PlainButton disabled={busy} className={CHOICE_CARD} onClick={cloudFolder}>
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-text)]">
                      <Icon name="folder" size={24} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className={CARD_TITLE}>{t("welcome.folderTitle")}</span>
                      <span className={CARD_DESC}>{t("welcome.folderDesc")}</span>
                    </span>
                  </PlainButton>
                )}

                {onConnectGitHub && (
                  <Disclosure summary={t("welcome.advancedDev")}>
                    <PlainButton disabled={busy} className={CHOICE_CARD} onClick={onConnectGitHub}>
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-text)]">
                        <BrandLogo brand="github" size={28} />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className={CARD_TITLE}>{t("welcome.githubTitle")}</span>
                        <span className={CARD_DESC}>{t("welcome.githubDesc")}</span>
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

        {/* Pie discreto derecho */}
        <footer className="text-center text-[length:var(--text-ui-size)] font-medium text-[var(--c-text-muted)]">
          {t("welcome.promise")}
        </footer>
      </div>
    </div>
  );
}
