import { useEffect, useRef, useState, type ReactNode } from "react";
import { brand } from "@vnote/shared";
import { Chip, Icon, PlainButton, cx, themes, type PaletteId, type Theme } from "@vnote/shared/design";

function safeCopy(text: string) {
  try {
    void navigator.clipboard?.writeText(text)?.catch(() => {});
  } catch {
    /* Entorno sin portapapeles (pruebas o permisos restringidos) */
  }
}

/** Pastilla monoespaciada clicable que copia un token o expresión CSS al portapapeles. */
export function CopyPill({
  text,
  display,
  className,
}: {
  text: string;
  display?: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const handleCopy = () => {
    safeCopy(text);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1400);
  };

  return (
    <PlainButton
      onClick={handleCopy}
      aria-label={`Copiar ${text}`}
      className={cx(
        "inline-flex max-w-full items-center gap-1 rounded-[var(--radius-base)] border px-2 py-0.5 font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] font-medium transition-colors duration-[var(--motion-fast)]",
        copied
          ? "border-[var(--c-success)] bg-[var(--chip-success-bg)] text-[var(--chip-success-fg)]"
          : "border-[var(--c-border)] bg-[var(--c-raised)] text-[var(--c-text)] hover:border-[var(--c-border-control)] hover:bg-[var(--c-card)]",
        className,
      )}
    >
      <span className="truncate">{display ?? text}</span>
      <Icon name={copied ? "check" : "copy"} size={14} />
    </PlainButton>
  );
}

/** Envoltorio elevado para tablas de tokens y especificaciones estilo documentación MUI. */
export function SpecTable({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        "overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] shadow-[var(--elevation-1)]",
        className,
      )}
    >
      <table className="w-full border-collapse text-left text-[length:var(--text-ui-small-size)]">
        {children}
      </table>
    </div>
  );
}

/** Encabezado de columna estándar para SpecTable (scope="col" accesible). */
export function SpecTh({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <th
      scope="col"
      className={cx(
        "whitespace-nowrap border-b border-[var(--c-border)] bg-[var(--c-sidebar)] px-3 py-2.5 text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]",
        className,
      )}
    >
      {children}
    </th>
  );
}

/** Celda de datos estándar para SpecTable. */
export function SpecTd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <td
      className={cx(
        "px-3 py-2.5 align-middle text-[length:var(--text-ui-small-size)] text-[var(--c-text)] transition-colors duration-[var(--motion-fast)]",
        className,
      )}
    >
      {children}
    </td>
  );
}

const CALLOUT_STYLES = {
  info: {
    wrap: "border-l-[var(--c-accent)] bg-[var(--chip-info-bg)] text-[var(--chip-info-fg)]",
    icon: "info" as const,
  },
  success: {
    wrap: "border-l-[var(--c-success)] bg-[var(--chip-success-bg)] text-[var(--chip-success-fg)]",
    icon: "success" as const,
  },
  warning: {
    wrap: "border-l-[var(--c-warning)] bg-[var(--chip-warning-bg)] text-[var(--chip-warning-fg)]",
    icon: "warning" as const,
  },
  error: {
    wrap: "border-l-[var(--c-danger)] bg-[var(--chip-error-bg)] text-[var(--chip-error-fg)]",
    icon: "error" as const,
  },
};

/** Bloque de nota o advertencia estilo MUI Docs con barra lateral semántica y elevación suave. */
export function DocCallout({
  tone = "info",
  title,
  children,
  className,
}: {
  tone?: keyof typeof CALLOUT_STYLES;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const st = CALLOUT_STYLES[tone];
  return (
    <div
      className={cx(
        "flex items-start gap-3.5 rounded-[var(--radius-lg)] border border-[var(--c-border)] border-l-4 p-5 shadow-[var(--elevation-1)]",
        st.wrap,
        className,
      )}
    >
      <span className="mt-0.5 shrink-0">
        <Icon name={st.icon} size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[length:var(--text-component-size)] font-semibold tracking-tight">{title}</p>
        <div className="mt-1.5 text-[length:var(--text-ui-small-size)] leading-relaxed">{children}</div>
      </div>
    </div>
  );
}

/** Comparativa Hacer / Evitar estilo documentación Material UI. */
export function DoDontGrid({
  doTitle = "Hacer",
  doNote,
  doContent,
  dontTitle = "Evitar",
  dontNote,
  dontContent,
}: {
  doTitle?: string;
  doNote: string;
  doContent: ReactNode;
  dontTitle?: string;
  dontNote: string;
  dontContent: ReactNode;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--c-border)] border-t-2 border-t-[var(--c-success)] bg-[var(--c-card)] shadow-[var(--elevation-1)]">
        <div className="flex min-h-24 flex-1 items-center bg-[var(--c-canvas)] p-5">{doContent}</div>
        <div className="border-t border-[var(--c-border)] bg-[var(--c-card)] px-5 py-4">
          <div className="mb-1 flex items-center gap-1.5 text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-success)]">
            <Icon name="check" size={16} />
            <span>{doTitle}</span>
          </div>
          <p className="text-[length:var(--text-note-size)] leading-relaxed text-[var(--c-text-muted)]">
            {doNote}
          </p>
        </div>
      </div>

      <div className="flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--c-border)] border-t-2 border-t-[var(--c-danger)] bg-[var(--c-card)] shadow-[var(--elevation-1)]">
        <div className="flex min-h-24 flex-1 items-center bg-[var(--c-canvas)] p-5">{dontContent}</div>
        <div className="border-t border-[var(--c-border)] bg-[var(--c-card)] px-5 py-4">
          <div className="mb-1 flex items-center gap-1.5 text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-danger)]">
            <Icon name="close" size={16} />
            <span>{dontTitle}</span>
          </div>
          <p className="text-[length:var(--text-note-size)] leading-relaxed text-[var(--c-text-muted)]">
            {dontNote}
          </p>
        </div>
      </div>
    </div>
  );
}

/** Encabezado de pilar principal (A. Design Tokens, B. Style Guide, C. UI Kit) estilo portada de sección MUI Docs. */
export function PillarBanner({
  id,
  code,
  title,
  subtitle,
  summary,
  tone = "info",
  docPath,
  links,
}: {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  summary: string;
  tone?: "info" | "success" | "warning" | "neutral";
  docPath?: string;
  links?: readonly { id: string; label: string }[];
}) {
  return (
    <div
      id={id}
      data-pillar={code}
      className="mb-12 scroll-mt-28 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--c-border)] border-l-4 border-l-[var(--c-accent)] bg-[var(--c-card)] p-7 shadow-[var(--elevation-1)]"
    >
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
            {brand.name} Docs
          </span>
          <span aria-hidden="true" className="text-[var(--c-text-disabled)]">/</span>
          <Chip tone={tone}>{code}</Chip>
        </div>
        {docPath && <CopyPill text={docPath} />}
      </div>
      <h2 className="text-[length:var(--text-h1-size)] font-bold leading-[var(--text-h1-line)] tracking-tight text-[var(--c-text)]">
        {title}
      </h2>
      <p className="mt-2.5 max-w-3xl text-[length:var(--text-ui-size)] leading-relaxed text-[var(--c-text-muted)]">
        {summary}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
          Fuente:
        </span>
        <CopyPill text={subtitle} />
      </div>
      {links && links.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2 border-t border-[var(--c-border)] pt-4">
          {links.map((link) => (
            <a
              key={link.id}
              href={`#${link.id}`}
              className="inline-flex items-center gap-1 rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-canvas)] px-3 py-1 text-[length:var(--text-note-size)] font-medium text-[var(--c-text)] transition-colors duration-[var(--motion-fast)] hover:border-[var(--c-accent)] hover:bg-[var(--c-raised)] hover:text-[var(--c-accent)]"
            >
              <span>{link.label}</span>
              <Icon name="expand" size={14} />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

/** Superficie con el tema indicado (y opcionalmente una paleta): muestra el mismo contenido en claro y en oscuro. */
export function Surface({
  theme,
  palette,
  framed = true,
  children,
}: {
  theme: Theme;
  palette?: PaletteId | null;
  framed?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      data-theme={theme}
      {...(palette ? { "data-palette": palette } : {})}
      className={cx(
        "bg-[var(--c-canvas)] p-5 text-[var(--c-text)]",
        framed && "rounded-[var(--radius-md)] border border-[var(--c-border)]",
      )}
    >
      <p className="mb-3.5 inline-flex items-center gap-1.5 rounded-[var(--radius-xs)] border border-[var(--c-border)] bg-[var(--c-raised)] px-2 py-0.5 text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
        <span>{theme === "light" ? "Claro" : "Oscuro"}</span>
      </p>
      <div>{children}</div>
    </div>
  );
}

type PreviewMode = "both" | "light" | "dark";

/** Demo Card estilo Material UI Docs: vista previa Claro/Oscuro, conmutador de tema, código colapsable copiable y contrato técnico. */
export function Both({
  name,
  description,
  fileRef,
  specs,
  code,
  palette,
  children,
}: {
  name: string;
  description?: string;
  fileRef?: string;
  specs?: readonly string[];
  code?: string;
  palette?: PaletteId | null;
  children: ReactNode;
}) {
  const [mode, setMode] = useState<PreviewMode>("both");
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const visibleThemes: readonly Theme[] = mode === "both" ? themes : [mode];

  const handleCopyCode = () => {
    if (!code) return;
    safeCopy(code);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1400);
  };

  return (
    <article className="mb-9">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-[length:var(--text-h3-size)] font-semibold leading-[var(--text-h3-line)] tracking-tight text-[var(--c-text)]">
            {name}
          </h4>
          {description && (
            <p className="mt-1 max-w-3xl text-[length:var(--text-ui-small-size)] leading-relaxed text-[var(--c-text-muted)]">
              {description}
            </p>
          )}
        </div>
        {fileRef && <CopyPill text={fileRef} className="shrink-0" />}
      </div>

      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] shadow-[var(--elevation-1)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--c-border)] bg-[var(--c-sidebar)] px-3.5 py-2">
          <div
            role="group"
            aria-label={`Vista previa de ${name}`}
            className="inline-flex items-center gap-0.5 rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-card)] p-0.5"
          >
            {(
              [
                { id: "both", label: "Ambos" },
                { id: "light", label: "Claro" },
                { id: "dark", label: "Oscuro" },
              ] as const
            ).map((opt) => (
              <PlainButton
                key={opt.id}
                aria-pressed={mode === opt.id}
                onClick={() => setMode(opt.id)}
                className={cx(
                  "rounded-[var(--radius-xs)] px-2.5 py-0.5 text-[length:var(--text-label-size)] font-medium transition-colors duration-[var(--motion-fast)]",
                  mode === opt.id
                    ? "bg-[var(--c-raised)] text-[var(--c-text)]"
                    : "text-[var(--c-text-muted)] hover:text-[var(--c-text)]",
                )}
              >
                {opt.label}
              </PlainButton>
            ))}
          </div>

          {code && (
            <div className="flex items-center gap-1.5">
              <PlainButton
                aria-expanded={showCode}
                onClick={() => setShowCode((v) => !v)}
                className="inline-flex items-center gap-1 rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-card)] px-2.5 py-1 text-[length:var(--text-label-size)] font-medium text-[var(--c-text)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--c-raised)]"
              >
                <Icon name="code" size={14} />
                <span>{showCode ? "Ocultar código" : "Ver código"}</span>
              </PlainButton>
              <PlainButton
                onClick={handleCopyCode}
                aria-label={copied ? "Código copiado" : `Copiar código de ${name}`}
                className={cx(
                  "inline-flex items-center gap-1 rounded-[var(--radius-base)] border px-2.5 py-1 text-[length:var(--text-label-size)] font-medium transition-colors duration-[var(--motion-fast)]",
                  copied
                    ? "border-[var(--c-success)] bg-[var(--chip-success-bg)] text-[var(--chip-success-fg)]"
                    : "border-[var(--c-border)] bg-[var(--c-card)] text-[var(--c-text)] hover:bg-[var(--c-raised)]",
                )}
              >
                <Icon name={copied ? "check" : "copy"} size={14} />
                <span>{copied ? "Copiado" : "Copiar"}</span>
              </PlainButton>
            </div>
          )}
        </div>

        <div
          className={cx(
            mode === "both" && "grid divide-y divide-[var(--c-border)] md:grid-cols-2 md:divide-x md:divide-y-0",
          )}
        >
          {visibleThemes.map((t) => (
            <Surface key={t} theme={t} framed={false} {...(palette ? { palette } : {})}>
              {children}
            </Surface>
          ))}
        </div>

        {code && showCode && (
          <div className="border-t border-[var(--c-border)] bg-[var(--c-raised)]">
            <div className="flex items-center justify-between border-b border-[var(--c-border)] px-4 py-1.5">
              <span className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                TSX · Ejemplo de uso
              </span>
              <span className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
                @vnote/shared/design
              </span>
            </div>
            <pre className="overflow-x-auto px-4 py-3.5 font-[family-name:var(--font-mono)] text-[length:var(--text-note-size)] leading-relaxed text-[var(--c-text)]">
              <code>{code}</code>
            </pre>
          </div>
        )}

        {specs && specs.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--c-border)] bg-[var(--c-sidebar)] px-3.5 py-2.5">
            <span className="mr-1 text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
              Especificaciones:
            </span>
            {specs.map((spec) => (
              <span
                key={spec}
                className="inline-flex items-center rounded-[var(--radius-xs)] border border-[var(--c-border)] bg-[var(--c-card)] px-2 py-0.5 font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] font-medium text-[var(--c-text-muted)]"
              >
                {spec}
              </span>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

/** Encabezado de sección principal con ancla, etiqueta superior y descripción editorial. */
export function SectionHeader({
  id,
  eyebrow,
  title,
  description,
  aside,
}: {
  id: string;
  eyebrow?: string;
  title: string;
  description?: string;
  aside?: ReactNode;
}) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-[var(--c-border)] pb-4">
      <div className="min-w-0 flex-1">
        {eyebrow && (
          <p className="mb-2 inline-flex items-center rounded-[var(--radius-base)] bg-[var(--chip-info-bg)] px-2 py-0.5 font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--chip-info-fg)]">
            {eyebrow}
          </p>
        )}
        <h3
          id={id}
          className="scroll-mt-28 text-[length:var(--text-h2-size)] font-bold leading-[var(--text-h2-line)] tracking-tight text-[var(--c-text)]"
        >
          {title}
        </h3>
        {description && (
          <p className="mt-1.5 max-w-3xl text-[length:var(--text-ui-size)] leading-relaxed text-[var(--c-text-muted)]">
            {description}
          </p>
        )}
      </div>
      {aside}
    </div>
  );
}

/** Encabezado uniforme de subsección (h4) estilo documentación Material UI. */
export function SubSectionHeader({
  id,
  eyebrow,
  title,
  description,
  aside,
}: {
  id?: string;
  eyebrow?: string;
  title: string;
  description?: string;
  aside?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0 flex-1">
        {eyebrow && (
          <p className="mb-1 text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-accent)]">
            {eyebrow}
          </p>
        )}
        <h4
          id={id}
          className={cx(
            "text-[length:var(--text-h3-size)] font-semibold leading-[var(--text-h3-line)] tracking-tight text-[var(--c-text)]",
            id && "scroll-mt-28",
          )}
        >
          {title}
        </h4>
        {description && (
          <p className="mt-0.5 max-w-3xl text-[length:var(--text-ui-small-size)] leading-relaxed text-[var(--c-text-muted)]">
            {description}
          </p>
        )}
      </div>
      {aside}
    </div>
  );
}

/** Etiqueta WCAG calculada dinámicamente con `contrastRatio`. */
export function ContrastBadge({ ratio }: { ratio: number }) {
  const formatted = ratio.toFixed(1);
  const level = ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : ratio >= 3 ? "AA·UI" : "Bajo";
  const tone = ratio >= 7 ? "success" : ratio >= 4.5 ? "info" : ratio >= 3 ? "warning" : "error";
  return <Chip tone={tone}>{`${formatted}:1 · ${level}`}</Chip>;
}

/** Par de muestras cuadradas para tema claro y oscuro. */
export function SwatchPair({
  light,
  dark,
  size = "md",
  className,
}: {
  light: string;
  dark: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const dim = size === "sm" ? "h-5 w-5" : "h-6 w-6";
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1", className)}>
      <span
        aria-hidden="true"
        style={{ background: light }}
        className={cx(dim, "rounded-[var(--radius-base)] border border-[var(--c-border)]")}
      />
      <span
        aria-hidden="true"
        style={{ background: dark }}
        className={cx(dim, "rounded-[var(--radius-base)] border border-[var(--c-border)]")}
      />
    </span>
  );
}
