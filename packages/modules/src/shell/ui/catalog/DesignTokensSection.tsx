import { useState } from "react";
import {
  ACCENT_COLUMNS,
  ACCENT_PALETTE_SIZE,
  Button,
  Card,
  Chip,
  DIAGRAM_COLORS,
  DIAGRAM_LOOKS,
  DIAGRAM_SEMANTIC_ROLES,
  GRADIENT_ACCENTS,
  MAX_SAVED_ACCENTS,
  NEUTRAL_ACCENTS,
  PASTEL_ACCENTS,
  PlainButton,
  Segmented,
  THEMES,
  VIVID_ACCENTS,
  ViewSection,
  accentSwatch,
  blockColors,
  chips,
  colorPresets,
  colors,
  contrastRatio,
  coverEditor,
  coverGradients,
  customAccentVars,
  cx,
  elevation,
  graphNodes,
  layers,
  motion,
  pageFonts,
  pageStyle,
  radii,
  resolveSchemeNodeColors,
  sizes,
  spacing,
  stickySurface,
  stickySurfaceVars,
  themes,
  typography,
  underlineColors,
  underlineStrength,
  type CustomAccent,
  type DiagramSchemePreset,
  type PaletteId,
} from "@vnote/shared/design";
import {
  ContrastBadge,
  CopyPill,
  DocCallout,
  PillarBanner,
  SectionHeader,
  SpecTable,
  SpecTd,
  SpecTh,
  SubSectionHeader,
  Surface,
  SwatchPair,
} from "./CatalogPrimitives";

const PALETTE_LABELS: Record<PaletteId, string> = {
  oceano: "Océano",
  bosque: "Bosque",
  atardecer: "Atardecer",
  lavanda: "Lavanda",
  "blanco-y-negro": "Blanco y negro",
  medianoche: "Medianoche",
  esmeralda: "Esmeralda",
  "rosa-nocturna": "Rosa nocturna",
  ambar: "Ámbar",
  grafito: "Grafito",
};

const SCHEME_LABELS: Record<DiagramSchemePreset, string> = {
  semantic: "Semántico",
  monochrome: "Monocromo",
  pastel: "Pastel",
  "page-accent": "Acento",
};

const FONT_CATEGORY: Record<string, string> = {
  inter: "Sans",
  geist: "Sans",
  nunito: "Sans",
  "source-serif": "Serif",
  lora: "Serif",
  merriweather: "Serif",
  "jetbrains-mono": "Mono",
  "fira-code": "Mono",
  atkinson: "Accesibilidad",
  caveat: "Manuscrita",
  "comic-neue": "Manuscrita",
  "patrick-hand": "Manuscrita",
  "indie-flower": "Manuscrita",
  kalam: "Manuscrita",
};

const COLOR_ROLE: Record<string, string> = {
  canvas: "Superficie base de lectura",
  sidebar: "Barra lateral y paneles laterales",
  card: "Tarjetas, modales, campos y popovers",
  raised: "Superficie elevada, hover y botones secundarios",
  border: "Borde estructural suave (1 px)",
  borderControl: "Borde interactivo AA (≥ 3:1)",
  text: "Texto principal",
  textMuted: "Texto secundario y descripciones",
  textPlaceholder: "Marcadores de posición en campos",
  textDisabled: "Texto de controles deshabilitados",
  accent: "Acento primario y selección activa",
  onAccent: "Texto sobre superficie de acento",
  success: "Confirmaciones y estado correcto",
  warning: "Advertencias y conflictos",
  danger: "Errores y acciones destructivas",
  scrim: "Velo detrás de modales y cajones",
};

const AUXILIARY_TOKENS = [
  { variable: "--c-on-media", copy: "var(--c-on-media)", value: colors.onAccent.light, note: "Blanco fijo sobre portadas o velos oscuros" },
  { variable: "--text-shadow-on-media", copy: "var(--text-shadow-on-media)", value: "0 1px 3px", note: "Sombra sutil para texto legible sobre portadas" },
  { variable: "--selection-halo", copy: "var(--selection-halo)", value: "2px + 5px", note: "Halo neutro (.vn-selected), sin acento" },
  { variable: "--graph-page", copy: "var(--graph-page)", value: graphNodes.page, note: "Color de nodo página en grafo" },
  { variable: "--graph-subpage", copy: "var(--graph-subpage)", value: graphNodes.subpage, note: "Color de nodo subpágina en grafo" },
  { variable: "--graph-board", copy: "var(--graph-board)", value: graphNodes.board, note: "Color de nodo tablero en grafo" },
  { variable: "--graph-database", copy: "var(--graph-database)", value: graphNodes.database, note: "Color de nodo base de datos en grafo" },
  { variable: "brandColors", copy: "brandColors", value: "tokens.ts", note: "Colores oficiales de marca usados en BrandLogo" },
  { variable: "codeThemes", copy: "codeThemes", value: "codeThemes.ts", note: "10 paletas de sintaxis emitidas en tokens.css" },
] as const;

const Z_ROLE: Record<string, string> = {
  content: "Contenido base del documento",
  sticky: "Cabeceras y barras adhesivas",
  sidebarOverlay: "Barra lateral superpuesta en ventana estrecha",
  menu: "Menús contextuales y FloatingToolbar",
  tooltip: "Tooltips base fuera de modales",
  scrim: "Velo oscurecedor detrás de modales/cajones",
  dialog: "Dialog, ConfirmDialog, Drawer, SidePanel, Lightbox",
  toast: "Avisos temporales (ToastViewport)",
  skipLink: "Enlace de salto accesible al contenido",
};

const Z_OFFSETS = [
  { expr: "calc(var(--z-dialog) + 5)", usage: "Popover sobre un Dialog", z: 65 },
  { expr: "calc(var(--z-dialog) + 8)", usage: "Tooltip sobre un Dialog o Popover", z: 68 },
  { expr: "calc(var(--z-dialog) + 10)", usage: "Menu y ChoiceMenu sobre paneles y modales", z: 70 },
] as const;

const SIZE_ROLE: Record<string, string> = {
  modalS: "Ancho de Dialog size='s' y ConfirmDialog",
  modalM: "Ancho estándar de Dialog size='m'",
  modalL: "Ancho amplio de Dialog size='l'",
  popoverMax: "Ancho máximo de Popover, Menu, ContextMenu y EmptyState",
  panelWidth: "Ancho de SidePanel y Drawer size='m'",
  drawerWidth: "Ancho de Drawer size='l'",
  paletteWidth: "Ancho máximo de CommandPalette",
  sidebarWidth: "Ancho de la barra lateral persistente",
  headerHeight: "Alto de la barra superior",
  readingWidth: "Ancho máximo de la columna de lectura",
  windowMargin: "Margen mínimo entre ventanas/modales y bordes",
  windowMin: "Ancho mínimo soportado de escritorio",
};

const KEYFRAMES_REF = [
  { name: "v-drawer-in", motion: "--motion-slow", ease: "--ease-out", target: '[data-drawer][data-state="open"]', effect: "translateX(100%) → none" },
  { name: "v-drawer-out", motion: "--motion-slow", ease: "--ease-in", target: '[data-drawer][data-state="closed"]', effect: "none → translateX(100%)" },
  { name: "v-sidepanel-in", motion: "--motion-slow", ease: "--ease-out", target: '[data-side-panel][data-state="open"]', effect: "opacity 0, translateX(100%) → none" },
  { name: "v-sidepanel-out", motion: "--motion-exit", ease: "--ease-in", target: '[data-side-panel][data-state="closed"]', effect: "none → opacity 1, translateX(100%)" },
  { name: "v-dialog-in", motion: "--motion-slow", ease: "--ease-out", target: '[data-dialog-content][data-state="open"]', effect: "opacity 0, scale(0.97) → scale(1)" },
  { name: "v-pop-in", motion: "--motion-base", ease: "--ease-out", target: '[data-pop][data-state="open"]', effect: "opacity 0, translateY(-4px) scale(0.98) → none" },
  { name: "v-alert-in", motion: "--motion-base", ease: "--ease-out", target: "[data-inline-alert]", effect: "opacity 0, translateY(-6px) → none" },
  { name: "v-fade-in", motion: "--motion-base / --motion-fast", ease: "linear / --ease-out", target: "[data-dialog-overlay], [data-floating-toolbar], [data-fade-in]", effect: "opacity 0 → 1" },
  { name: "v-fade-out", motion: "--motion-slow", ease: "linear", target: '[data-drawer-overlay][data-state="closed"]', effect: "opacity 1 → 0" },
  { name: "vn-chart-in", motion: "calc(var(--motion-slow) * 2)", ease: "--ease-out", target: ".vn-chart-anim [data-datum], .vn-chart-anim path", effect: "opacity 0, scaleY(0.6) → none" },
] as const;

const TAILWIND_EXAMPLES = [
  "bg-[var(--c-card)]",
  "text-[length:var(--text-ui-size)]",
  "rounded-[var(--radius-md)]",
  "shadow-[var(--elevation-2)]",
  "z-[var(--z-menu)]",
  "border-[var(--c-border-control)]",
] as const;

const DARK_SURFACE_MAP = { 1: "sidebar", 2: "card", 3: "raised", 4: "raised" } as const;

const kebab = (s: string) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

/** Pilar A: Design Tokens (variables visuales completas estilo MUI Docs). */
export function DesignTokensPillar({
  activePalette,
  onSelectPalette,
}: {
  activePalette: PaletteId | null;
  onSelectPalette: (palette: PaletteId | null) => void;
}) {
  const [scheme, setScheme] = useState<DiagramSchemePreset>("semantic");
  const [accentTab, setAccentTab] = useState<"vivid" | "pastel" | "gradient" | "neutral">("vivid");
  const [selectedAccent, setSelectedAccent] = useState<CustomAccent>(VIVID_ACCENTS[8]!);
  const [moved, setMoved] = useState(false);

  const lightPalettes = THEMES.filter((t) => t.variant === "light");
  const darkPalettes = THEMES.filter((t) => t.variant === "dark");
  const activePaletteDef = activePalette ? THEMES.find((t) => t.id === activePalette) : null;
  const activeAccentList =
    accentTab === "vivid"
      ? VIVID_ACCENTS
      : accentTab === "pastel"
        ? PASTEL_ACCENTS
        : accentTab === "gradient"
          ? GRADIENT_ACCENTS
          : NEUTRAL_ACCENTS;
  const selectedRuntimeVars = customAccentVars(selectedAccent);
  const selectedStickyVars = stickySurfaceVars(stickySurface(selectedAccent, "fill"));

  const renderPaletteCard = (t: (typeof THEMES)[number]) => {
    const selected = activePalette === t.id;
    const swatches = [
      t.colors.canvas,
      t.colors.sidebar,
      t.colors.card,
      t.colors.raised,
      t.colors.border,
      t.colors.borderControl,
      t.colors.text,
      t.colors.accent,
    ];
    return (
      <PlainButton
        key={t.id}
        aria-pressed={selected}
        onClick={() => onSelectPalette(selected ? null : t.id)}
        className={cx(
          "flex min-w-0 flex-col gap-2.5 rounded-[var(--radius-lg)] border bg-[var(--c-card)] p-3.5 text-left shadow-[var(--elevation-1)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--c-raised)]",
          selected ? "border-2 border-[var(--c-accent)]" : "border-[var(--c-border)]",
        )}
      >
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text)]">
            {PALETTE_LABELS[t.id]}
          </span>
          {selected && <Chip tone="info">Activa</Chip>}
        </div>
        <div className="grid w-full grid-cols-8 gap-1">
          {swatches.map((val, idx) => (
            <span
              key={`${t.id}-${idx}`}
              aria-hidden="true"
              style={{ background: val }}
              className="h-5 w-full rounded-[var(--radius-xs)] border border-[var(--c-border)]"
            />
          ))}
        </div>
        <code className="block w-full truncate font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
          data-palette=&quot;{t.id}&quot;
        </code>
      </PlainButton>
    );
  };

  return (
    <div className="mb-16">
      <PillarBanner
        id="pilar-tokens"
        code="A. Design Tokens"
        tone="info"
        docPath="docs/design/design-tokens.md"
        subtitle="packages/shared/src/design/tokens.ts · tokens.css · themes.ts · accents.ts"
        title="Variables visuales del sistema"
        summary="Catálogo exacto, medible y copiable de todos los valores primitivos y semánticos que alimentan la interfaz: colores base con contraste WCAG, 10 paletas activables, acentos 4×84 (incluidos grises/blancos/negros), escala tipográfica, 14 fuentes locales, espaciado, radios, elevaciones, duraciones, @keyframes, capas z-index y dimensiones estructurales."
        links={[
          { id: "colores", label: "Colores base" },
          { id: "paletas", label: "10 paletas" },
          { id: "acentos-diagramas", label: "Acentos y diagramas" },
          { id: "tipografia", label: "Tipografía" },
          { id: "fuentes-pagina", label: "14 fuentes locales" },
          { id: "escala", label: "Espaciado y capas" },
          { id: "elevacion-movimiento", label: "Elevación y movimiento" },
        ]}
      />

      <DocCallout
        tone="info"
        title="Canalización de tokens (fuente única de verdad)"
        className="mb-10"
      >
        <p>
          <strong>tokens.ts</strong> → <code>build-css.ts</code> → <strong>tokens.css</strong> → verificado
          automáticamente por <code>tokens.test.ts</code> (contraste WCAG AA/AAA y paridad exacta CSS). Haz clic en
          cualquier pastilla para copiar el token o su clase Tailwind v4:
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {TAILWIND_EXAMPLES.map((expr) => (
            <CopyPill key={expr} text={expr} />
          ))}
        </div>
      </DocCallout>

      <section aria-label="Colores" className="mb-14">
        <SectionHeader
          id="colores"
          eyebrow="A.1 · Tokens cromáticos"
          title="Colores"
          description="16 tokens semánticos base (--c-*) con su contraste WCAG calculado sobre canvas, tokens auxiliares y de dominio, chips semánticos, 10 paletas, colores de bloque, subrayados, portadas, acentos 4×84 y esquemas de diagramas."
        />

        <SpecTable>
          <thead>
            <tr>
              <SpecTh>Token</SpecTh>
              <SpecTh>Variable CSS</SpecTh>
              <SpecTh>Claro</SpecTh>
              <SpecTh>Oscuro</SpecTh>
              <SpecTh>Contraste vs canvas</SpecTh>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--c-border)]">
            {Object.entries(colors).map(([name, v]) => {
              const cssVar = `--c-${kebab(name)}`;
              const canMeasure = v.light.startsWith("#") && v.dark.startsWith("#") && name !== "scrim";
              const ratioLight = canMeasure ? contrastRatio(v.light, colors.canvas.light) : null;
              const ratioDark = canMeasure ? contrastRatio(v.dark, colors.canvas.dark) : null;
              return (
                <tr key={name} className="hover:bg-[var(--c-raised)]">
                  <SpecTd className="min-w-64">
                    <div className="flex items-center gap-2.5">
                      <SwatchPair light={v.light} dark={v.dark} />
                      <div className="min-w-0">
                        <span className="block font-semibold text-[var(--c-text)]">{name}</span>
                        <span className="block text-[length:var(--text-note-size)] leading-snug text-[var(--c-text-muted)]">
                          {COLOR_ROLE[name]}
                        </span>
                      </div>
                    </div>
                  </SpecTd>
                  <SpecTd>
                    <CopyPill text={`var(${cssVar})`} display={cssVar} />
                  </SpecTd>
                  <SpecTd>
                    <CopyPill text={v.light} />
                  </SpecTd>
                  <SpecTd>
                    <CopyPill text={v.dark} />
                  </SpecTd>
                  <SpecTd>
                    {ratioLight !== null && ratioDark !== null ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1">
                          <span className="text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">C:</span>
                          <ContrastBadge ratio={ratioLight} />
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">O:</span>
                          <ContrastBadge ratio={ratioDark} />
                        </span>
                      </div>
                    ) : (
                      <span className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">—</span>
                    )}
                  </SpecTd>
                </tr>
              );
            })}
          </tbody>
        </SpecTable>

        <div className="mt-8 flex flex-col gap-8">
          <div>
            <SubSectionHeader
              title="Tokens auxiliares y de dominio"
              description="Variables de portada, selección, grafo, marcas y temas de sintaxis centralizadas en @vnote/shared/design."
            />
            <SpecTable>
              <thead>
                <tr>
                  <SpecTh>Variable / Catálogo</SpecTh>
                  <SpecTh>Valor / Fuente</SpecTh>
                  <SpecTh>Nota</SpecTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--c-border)]">
                {AUXILIARY_TOKENS.map((t) => (
                  <tr key={t.variable} className="hover:bg-[var(--c-raised)]">
                    <SpecTd><CopyPill text={t.copy} display={t.variable} /></SpecTd>
                    <SpecTd>
                      {t.value.startsWith("#") ? (
                        <div className="inline-flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            style={{ background: t.value }}
                            className="inline-block h-4 w-4 shrink-0 rounded-[var(--radius-xs)] border border-[var(--c-border-control)]"
                          />
                          <CopyPill text={t.value} />
                        </div>
                      ) : (
                        <code className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text)]">
                          {t.value}
                        </code>
                      )}
                    </SpecTd>
                    <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{t.note}</SpecTd>
                  </tr>
                ))}
              </tbody>
            </SpecTable>
          </div>

          <div>
            <SubSectionHeader
              title="Chips y avisos semánticos"
              description="Pares de texto/fondo (--chip-*-fg / bg) calibrados para WCAG AA en ambos temas."
            />
            <SpecTable>
              <thead>
                <tr>
                  <SpecTh>Tono</SpecTh>
                  <SpecTh>Variables</SpecTh>
                  <SpecTh>Claro (ratio)</SpecTh>
                  <SpecTh>Oscuro (ratio)</SpecTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--c-border)]">
                {(Object.keys(chips) as (keyof typeof chips)[]).map((k) => (
                  <tr key={k} className="hover:bg-[var(--c-raised)]">
                    <SpecTd><Chip tone={k}>{k}</Chip></SpecTd>
                    <SpecTd>
                      <CopyPill text={`var(--chip-${k}-bg)`} display={`--chip-${k}-*`} />
                    </SpecTd>
                    <SpecTd className="whitespace-nowrap font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
                      {chips[k].light.fg} / {chips[k].light.bg} ({contrastRatio(chips[k].light.fg, chips[k].light.bg).toFixed(1)})
                    </SpecTd>
                    <SpecTd className="whitespace-nowrap font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
                      {chips[k].dark.fg} / {chips[k].dark.bg} ({contrastRatio(chips[k].dark.fg, chips[k].dark.bg).toFixed(1)})
                    </SpecTd>
                  </tr>
                ))}
              </tbody>
            </SpecTable>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-10">
          <div id="paletas" className="scroll-mt-28">
            <SubSectionHeader
              eyebrow="Temas de color"
              title="10 paletas del sistema (clic para previsualizar en vivo)"
              description="Cada paleta sobrescribe exactamente 15 tokens semánticos sobre la variante clara u oscura; elevaciones, chips, bloques y portadas se heredan automáticamente."
              aside={
                activePalette ? (
                  <Button size="sm" onClick={() => onSelectPalette(null)}>
                    Volver a paleta base
                  </Button>
                ) : undefined
              }
            />
            <p className="mb-2 text-[length:var(--text-label-size)] font-semibold uppercase tracking-wide text-[var(--c-text-muted)]">
              5 paletas claras (data-theme=&quot;light&quot;)
            </p>
            <div className="mb-5 grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
              {lightPalettes.map(renderPaletteCard)}
            </div>
            <p className="mb-2 text-[length:var(--text-label-size)] font-semibold uppercase tracking-wide text-[var(--c-text-muted)]">
              5 paletas oscuras (data-theme=&quot;dark&quot;)
            </p>
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
              {darkPalettes.map(renderPaletteCard)}
            </div>

            {activePaletteDef && (
              <div className="mt-6">
                <SubSectionHeader
                  title={`Tokens sobrescritos por ${PALETTE_LABELS[activePaletteDef.id]} (${activePaletteDef.variant})`}
                  description="Detalle exacto de las 15 variables --c-* reemplazadas y su contraste frente al fondo canvas."
                />
                <SpecTable>
                  <thead>
                    <tr>
                      <SpecTh>Muestra</SpecTh>
                      <SpecTh>Token JS</SpecTh>
                      <SpecTh>Variable CSS</SpecTh>
                      <SpecTh>Valor</SpecTh>
                      <SpecTh>Contraste vs canvas</SpecTh>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--c-border)]">
                    {Object.entries(activePaletteDef.colors).map(([k, val]) => (
                      <tr key={k} className="hover:bg-[var(--c-raised)]">
                        <SpecTd>
                          <span
                            aria-hidden="true"
                            style={{ background: val }}
                            className="inline-block h-5 w-5 rounded-[var(--radius-base)] border border-[var(--c-border)]"
                          />
                        </SpecTd>
                        <SpecTd><code className="font-[family-name:var(--font-mono)] text-[length:var(--text-note-size)]">{k}</code></SpecTd>
                        <SpecTd><CopyPill text={`var(--c-${kebab(k)})`} display={`--c-${kebab(k)}`} /></SpecTd>
                        <SpecTd><CopyPill text={val} /></SpecTd>
                        <SpecTd><ContrastBadge ratio={contrastRatio(val, activePaletteDef.colors.canvas)} /></SpecTd>
                      </tr>
                    ))}
                  </tbody>
                </SpecTable>
              </div>
            )}
          </div>

          <div>
            <SubSectionHeader
              title="Colores de bloque (--block-*-text / --block-*-bg)"
              description="Se almacenan por nombre semántico; el tema activo resuelve siempre el par texto/resaltado legible."
            />
            <div className="grid gap-4 md:grid-cols-2">
              {themes.map((theme) => (
                <Surface key={theme} theme={theme}>
                  <div className="grid grid-cols-3 gap-2">
                    {Object.entries(blockColors).map(([name, val]) => (
                      <div
                        key={name}
                        style={{ background: val[theme].bg, color: val[theme].text }}
                        className="rounded-[var(--radius-base)] px-2.5 py-2 text-[length:var(--text-ui-small-size)] font-medium"
                      >
                        <span className="block">{name}</span>
                        <code className="block font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] opacity-85">
                          {val[theme].text}
                        </code>
                      </div>
                    ))}
                  </div>
                </Surface>
              ))}
            </div>
          </div>

          <div>
            <SubSectionHeader
              title="Colores de subrayado con estilo (--underline-*)"
              description={`Trazos vivos para línea, difuminado y marcatextos. Intensidad --underline-strength: claro ${underlineStrength.light} · oscuro ${underlineStrength.dark}.`}
            />
            <div className="grid gap-4 md:grid-cols-2">
              {themes.map((theme) => (
                <Surface key={theme} theme={theme}>
                  <div className="flex flex-wrap gap-3">
                    {Object.entries(underlineColors).map(([name, val]) => (
                      <span
                        key={name}
                        style={{ borderColor: val[theme] }}
                        className="border-b-2 pb-0.5 text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text)]"
                      >
                        {name}
                      </span>
                    ))}
                  </div>
                </Surface>
              ))}
            </div>
          </div>

          <div>
            <SubSectionHeader
              title="Portadas con degradado suave (--cover-*)"
              description={`Único uso decorativo permitido en páginas. Valores base de coverEditor: neutral ${coverEditor.neutral} · inicio ${coverEditor.gradientStart} · fin ${coverEditor.gradientEnd} · tercera ${coverEditor.gradientThird}.`}
            />
            <div className="grid gap-4 md:grid-cols-2">
              {themes.map((theme) => (
                <Surface key={theme} theme={theme}>
                  <div className="grid grid-cols-3 gap-2">
                    {Object.entries(coverGradients).map(([name, pair]) => (
                      <div
                        key={name}
                        style={{ background: `var(--cover-${name})` }}
                        className="flex h-14 items-end rounded-[var(--radius-md)] border border-[var(--c-border)] p-2"
                      >
                        <span className="rounded-[var(--radius-xs)] bg-[var(--c-card)] px-1.5 py-0.5 text-[length:var(--text-note-size)] font-medium text-[var(--c-text)]">
                          {name}
                        </span>
                        <span className="sr-only">{pair[theme].join(" ")}</span>
                      </div>
                    ))}
                  </div>
                </Surface>
              ))}
            </div>
          </div>

          <div id="acentos-diagramas" className="scroll-mt-28">
            <SubSectionHeader
              eyebrow="Paletas compartidas"
              title={`Acentos 4×${ACCENT_PALETTE_SIZE} y predefinidos (accents.ts)`}
              description={`${ACCENT_COLUMNS} columnas × 7 tonos por paleta (vivos, pastel, degradados y grises/blancos/negros); máximo ${MAX_SAVED_ACCENTS} colores propios guardados. Haz clic en cualquier muestra para inspeccionar sus variables en runtime.`}
              aside={
                <Segmented
                  compact
                  label="Paleta de acentos 4×84"
                  value={accentTab}
                  onChange={(v) => setAccentTab(v as "vivid" | "pastel" | "gradient" | "neutral")}
                  options={[
                    { value: "vivid", label: `Vivos (${ACCENT_PALETTE_SIZE})` },
                    { value: "pastel", label: `Pastel (${ACCENT_PALETTE_SIZE})` },
                    { value: "gradient", label: `Degradados (${ACCENT_PALETTE_SIZE})` },
                    { value: "neutral", label: `Grises (${ACCENT_PALETTE_SIZE})` },
                  ]}
                />
              }
            />

            <div className="grid grid-cols-12 gap-2 rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] p-4 shadow-[var(--elevation-1)]">
              {activeAccentList.map((acc) => {
                const isSel = selectedAccent === acc;
                return (
                  <PlainButton
                    key={acc}
                    aria-label={`Seleccionar acento ${acc}`}
                    aria-pressed={isSel}
                    onClick={() => setSelectedAccent(acc)}
                    style={{ background: accentSwatch(acc) }}
                    className={cx(
                      "h-11 w-full rounded-[var(--radius-base)] border transition-transform duration-[var(--motion-fast)] motion-safe:hover:scale-105 sm:h-12",
                      isSel
                        ? "border-2 border-[var(--c-text)]"
                        : "border-[var(--c-border)]",
                    )}
                  />
                );
              })}
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] p-3.5 shadow-[var(--elevation-1)]">
              <div className="flex flex-wrap items-center gap-2.5">
                <span
                  aria-hidden="true"
                  style={{ background: accentSwatch(selectedAccent) }}
                  className="h-8 w-8 shrink-0 rounded-[var(--radius-base)] border border-[var(--c-border-control)]"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  <CopyPill text={selectedAccent} />
                  {Object.keys(selectedRuntimeVars).map((k) => (
                    <CopyPill key={k} text={k} />
                  ))}
                </div>
              </div>
              <span className="text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
                stickySurfaceVars: {Object.keys(selectedStickyVars).length} variables AA
              </span>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-[length:var(--text-note-size)] font-medium text-[var(--c-text-muted)]">
                16 valores predefinidos para ColorInput (colorPresets):
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
                {colorPresets.map((hex) => (
                  <span
                    key={hex}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-card)] px-2 py-1.5"
                  >
                    <span
                      aria-hidden="true"
                      style={{ background: hex }}
                      className="h-4 w-4 shrink-0 rounded-full border border-[var(--c-border-control)]"
                    />
                    <CopyPill text={hex} display={hex} className="min-w-0 flex-1 justify-between border-0 bg-transparent p-0" />
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div>
            <SubSectionHeader
              title="Paleta y esquemas de diagramas (diagramPalette.ts)"
              description={`Traduce IDs de paleta o hex heredado a tokens del tema mediante resolveSchemeNodeColors. Aspectos (DIAGRAM_LOOKS): ${DIAGRAM_LOOKS.join(", ")}.`}
              aside={
                <Segmented
                  compact
                  label="Esquema de diagrama"
                  value={scheme}
                  onChange={(v) => setScheme(v as DiagramSchemePreset)}
                  options={(Object.keys(SCHEME_LABELS) as DiagramSchemePreset[]).map((k) => ({
                    value: k,
                    label: SCHEME_LABELS[k],
                  }))}
                />
              }
            />
            <div className="mb-3 flex flex-wrap gap-2">
              {DIAGRAM_COLORS.map((c) => (
                <span
                  key={c.id}
                  style={{ background: c.token }}
                  className="inline-flex items-center gap-1.5 rounded-[var(--radius-base)] border border-[var(--c-border-control)] px-2.5 py-1 text-[length:var(--text-note-size)] font-medium text-[var(--c-text)]"
                >
                  {c.id}
                </span>
              ))}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {themes.map((theme) => (
                <Surface key={theme} theme={theme}>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {DIAGRAM_SEMANTIC_ROLES.map((role) => {
                      const resolved = resolveSchemeNodeColors(scheme, role, theme === "dark");
                      return (
                        <div
                          key={role}
                          style={{
                            background: resolved.fill,
                            borderColor: resolved.stroke,
                            color: resolved.text,
                          }}
                          className="rounded-[var(--radius-md)] border px-2.5 py-2 text-center text-[length:var(--text-note-size)] font-semibold"
                        >
                          {role}
                        </div>
                      );
                    })}
                  </div>
                </Surface>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section aria-label="Tipografía" className="mb-14">
        <SectionHeader
          id="tipografia"
          eyebrow="A.2 · Escala tipográfica y fuentes"
          title="Tipografía"
          description="11 niveles con variables --text-*-size/line/weight, overrides de densidad compacta, pilas base, 14 fuentes locales empaquetadas (SIL OFL, sin red) y variables de estilo de página."
        />

        <SpecTable>
          <thead>
            <tr>
              <SpecTh>Nivel</SpecTh>
              <SpecTh>Variable tamaño</SpecTh>
              <SpecTh>Muestra en vivo</SpecTh>
              <SpecTh>Tamaño / Línea</SpecTh>
              <SpecTh>Peso</SpecTh>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--c-border)]">
            {Object.entries(typography).map(([n, l]) => {
              const k = kebab(n);
              return (
                <tr key={n} className="hover:bg-[var(--c-raised)]">
                  <SpecTd>
                    <code className="font-[family-name:var(--font-mono)] text-[length:var(--text-note-size)] font-semibold text-[var(--c-text)]">
                      {n}
                    </code>
                  </SpecTd>
                  <SpecTd>
                    <CopyPill text={`text-[length:var(--text-${k}-size)]`} display={`--text-${k}-size`} />
                  </SpecTd>
                  <SpecTd className="max-w-xl">
                    <span
                      style={{ fontSize: l.size, lineHeight: `${l.line}px`, fontWeight: l.weight }}
                      className="block max-w-xl truncate"
                    >
                      {`${n} ${l.size}/${l.line}`}
                    </span>
                  </SpecTd>
                  <SpecTd className="whitespace-nowrap tabular-nums text-[var(--c-text-muted)]">
                    {`${l.size} / ${l.line} px`}
                  </SpecTd>
                  <SpecTd className="whitespace-nowrap tabular-nums text-[var(--c-text-muted)]">
                    {l.weight}
                  </SpecTd>
                </tr>
              );
            })}
          </tbody>
        </SpecTable>

        <div className="mt-8 grid gap-6 xl:grid-cols-2">
          <div>
            <SubSectionHeader
              title="Pilas base de interfaz y contenido"
              description="Familias activables globalmente desde el atributo data-font."
            />
            <SpecTable>
              <thead>
                <tr>
                  <SpecTh>Variable</SpecTh>
                  <SpecTh>Familia principal</SpecTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--c-border)]">
                <tr className="hover:bg-[var(--c-raised)]">
                  <SpecTd><CopyPill text="var(--font-sans)" display="--font-sans" /></SpecTd>
                  <SpecTd className="text-[var(--c-text-muted)]">Inter Variable + system-ui</SpecTd>
                </tr>
                <tr className="hover:bg-[var(--c-raised)]">
                  <SpecTd><CopyPill text="var(--font-serif)" display="--font-serif" /></SpecTd>
                  <SpecTd className="text-[var(--c-text-muted)]">Source Serif 4 Variable + Georgia</SpecTd>
                </tr>
                <tr className="hover:bg-[var(--c-raised)]">
                  <SpecTd><CopyPill text="var(--font-mono)" display="--font-mono" /></SpecTd>
                  <SpecTd className="text-[var(--c-text-muted)]">JetBrains Mono Variable + ui-monospace</SpecTd>
                </tr>
                <tr className="hover:bg-[var(--c-raised)]">
                  <SpecTd><CopyPill text="var(--font-content)" display="--font-content" /></SpecTd>
                  <SpecTd className="text-[var(--c-text-muted)]">Cambia con data-font=&quot;sans|serif|mono&quot;</SpecTd>
                </tr>
              </tbody>
            </SpecTable>
          </div>

          <div>
            <SubSectionHeader
              title="Overrides en densidad compacta"
              description="Ajustes automáticos cuando se activa data-density='compact'."
            />
            <SpecTable>
              <thead>
                <tr>
                  <SpecTh>Variable</SpecTh>
                  <SpecTh>Cómoda</SpecTh>
                  <SpecTh>Compacta</SpecTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--c-border)]">
                <tr className="hover:bg-[var(--c-raised)]">
                  <SpecTd><CopyPill text="var(--density-pad)" display="--density-pad" /></SpecTd>
                  <SpecTd className="tabular-nums text-[var(--c-text-muted)]">0 px</SpecTd>
                  <SpecTd className="tabular-nums font-semibold text-[var(--c-accent)]">-4 px</SpecTd>
                </tr>
                <tr className="hover:bg-[var(--c-raised)]">
                  <SpecTd><CopyPill text="var(--text-reading-size)" display="--text-reading-size" /></SpecTd>
                  <SpecTd className="tabular-nums text-[var(--c-text-muted)]">17 px</SpecTd>
                  <SpecTd className="tabular-nums font-semibold text-[var(--c-accent)]">16 px</SpecTd>
                </tr>
                <tr className="hover:bg-[var(--c-raised)]">
                  <SpecTd><CopyPill text="var(--text-reading-line)" display="--text-reading-line" /></SpecTd>
                  <SpecTd className="tabular-nums text-[var(--c-text-muted)]">28 px</SpecTd>
                  <SpecTd className="tabular-nums font-semibold text-[var(--c-accent)]">24 px</SpecTd>
                </tr>
              </tbody>
            </SpecTable>
          </div>
        </div>

        <div id="fuentes-pagina" className="mt-12 scroll-mt-28">
          <SubSectionHeader
            eyebrow="Fuentes offline"
            title="14 fuentes locales empaquetadas (pageFonts)"
            description="Licencia SIL OFL, subconjunto latino, sin descarga de red. Elegibles por página mediante la variable CSS --font-<id>."
          />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(pageFonts).map(([id, meta]) => (
              <Card key={id} className="flex min-w-0 flex-col gap-2 p-4 shadow-[var(--elevation-1)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text)]">
                    {meta.label}
                  </span>
                  <Chip>{FONT_CATEGORY[id] ?? "Otra"}</Chip>
                </div>
                <p
                  style={{ fontFamily: `var(--font-${id})` }}
                  className="truncate text-[length:var(--text-h3-size)] leading-snug text-[var(--c-text)]"
                >
                  Aa Bb Cc · Áéíóú 0123456789
                </p>
                <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--c-border)] pt-2">
                  <CopyPill text={`var(--font-${id})`} display={`--font-${id}`} />
                  <span className="truncate font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
                    {meta.file}
                  </span>
                </div>
              </Card>
            ))}
          </div>
        </div>

        <div className="mt-10">
          <SubSectionHeader
            title="Variables de estilo de página (pageStyle)"
            description="Ancho, tamaño de lectura, interlineado, separación entre bloques y altura de portada configurables por documento."
          />
          <SpecTable>
            <thead>
              <tr>
                <SpecTh>Grupo</SpecTh>
                <SpecTh>Variable CSS</SpecTh>
                <SpecTh>Valor</SpecTh>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--c-border)]">
              {Object.entries(pageStyle.widths).map(([k, v]) => (
                <tr key={`w-${k}`} className="hover:bg-[var(--c-raised)]">
                  <SpecTd className="font-medium">Ancho</SpecTd>
                  <SpecTd><CopyPill text={`var(--page-width-${k})`} display={`--page-width-${k}`} /></SpecTd>
                  <SpecTd className="tabular-nums text-[var(--c-text-muted)]">{v} px</SpecTd>
                </tr>
              ))}
              {Object.entries(pageStyle.textSizes).map(([k, v]) => (
                <tr key={`t-${k}`} className="hover:bg-[var(--c-raised)]">
                  <SpecTd className="font-medium">Tamaño base</SpecTd>
                  <SpecTd><CopyPill text={`var(--page-text-${k})`} display={`--page-text-${k}`} /></SpecTd>
                  <SpecTd className="tabular-nums text-[var(--c-text-muted)]">{v} px</SpecTd>
                </tr>
              ))}
              {Object.entries(pageStyle.leadings).map(([k, v]) => (
                <tr key={`l-${k}`} className="hover:bg-[var(--c-raised)]">
                  <SpecTd className="font-medium">Interlineado</SpecTd>
                  <SpecTd><CopyPill text={`var(--page-leading-${k})`} display={`--page-leading-${k}`} /></SpecTd>
                  <SpecTd className="tabular-nums text-[var(--c-text-muted)]">{v}</SpecTd>
                </tr>
              ))}
              {Object.entries(pageStyle.gaps).map(([k, v]) => (
                <tr key={`g-${k}`} className="hover:bg-[var(--c-raised)]">
                  <SpecTd className="font-medium">Separación</SpecTd>
                  <SpecTd><CopyPill text={`var(--page-gap-${k})`} display={`--page-gap-${k}`} /></SpecTd>
                  <SpecTd className="tabular-nums text-[var(--c-text-muted)]">{v} em</SpecTd>
                </tr>
              ))}
              {Object.entries(pageStyle.coverHeights).map(([k, v]) => (
                <tr key={`c-${k}`} className="hover:bg-[var(--c-raised)]">
                  <SpecTd className="font-medium">Altura portada</SpecTd>
                  <SpecTd><CopyPill text={`var(--cover-height-${k})`} display={`--cover-height-${k}`} /></SpecTd>
                  <SpecTd className="tabular-nums text-[var(--c-text-muted)]">{v} px</SpecTd>
                </tr>
              ))}
            </tbody>
          </SpecTable>
        </div>
      </section>

      <section aria-label="Espaciado, radios y capas" className="mb-8">
        <SectionHeader
          id="escala"
          eyebrow="A.3 · Ritmo, forma y profundidad"
          title="Espaciado, radios y capas"
          description="Escala base de 4 px (--space-*), radios (--radius-*), capas z-index (--z-*), dimensiones estructurales (--size-*), elevaciones claro/oscuro, movimiento (--motion-*, --ease-*) y las 10 animaciones @keyframes."
        />

        <div className="grid gap-4 lg:grid-cols-2">
          <ViewSection title="Espaciado (base 4 px)" hint="Tokens --space-1 a --space-12">
            <div className="flex flex-col gap-2.5">
              {spacing.map((px) => (
                <div key={px} className="flex items-center gap-3">
                  <CopyPill text={`var(--space-${px / 4})`} display={`--space-${px / 4}`} className="w-32 shrink-0 justify-between" />
                  <span className="w-12 shrink-0 tabular-nums text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                    {px} px
                  </span>
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <div
                      style={{ width: px * 4 }}
                      className="h-3 max-w-full rounded-[var(--radius-xs)] bg-[var(--c-accent)]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </ViewSection>

          <ViewSection title="Radios (--radius-*)" hint="Esquinas estándar del sistema">
            <ul className="grid grid-cols-2 gap-3">
              {Object.entries(radii).map(([n, r]) => (
                <li
                  key={n}
                  className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-canvas)] p-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      style={{ borderRadius: Math.min(r, 20) }}
                      className="inline-block h-9 w-9 shrink-0 border border-[var(--c-border-control)] bg-[var(--c-raised)]"
                    />
                    <span className="flex flex-col">
                      <code className="text-[length:var(--text-ui-small-size)] font-semibold">{n}</code>
                      <span className="tabular-nums text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                        {r === 9999 ? "circular" : `${r} px`}
                      </span>
                    </span>
                  </div>
                  <CopyPill text={`rounded-[var(--radius-${n})]`} display={`--radius-${n}`} />
                </li>
              ))}
            </ul>
          </ViewSection>
        </div>

        <div className="mt-10 flex flex-col gap-8">
          <div>
            <SubSectionHeader
              title="Capas z-index (--z-*) y offsets"
              description="Orden de apilamiento determinista; prohibidos los índices z numéricos fijos."
            />
            <SpecTable>
              <thead>
                <tr>
                  <SpecTh>Token</SpecTh>
                  <SpecTh>Valor</SpecTh>
                  <SpecTh>Variable</SpecTh>
                  <SpecTh>Capa</SpecTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--c-border)]">
                {Object.entries(layers).map(([n, z]) => (
                  <tr key={n} className="hover:bg-[var(--c-raised)]">
                    <SpecTd><code className="font-[family-name:var(--font-mono)] font-semibold">{n}</code></SpecTd>
                    <SpecTd className="tabular-nums font-semibold">{z}</SpecTd>
                    <SpecTd><CopyPill text={`z-[var(--z-${kebab(n)})]`} display={`--z-${kebab(n)}`} /></SpecTd>
                    <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{Z_ROLE[n]}</SpecTd>
                  </tr>
                ))}
                {Z_OFFSETS.map((o) => (
                  <tr key={o.expr} className="bg-[var(--c-canvas)] hover:bg-[var(--c-raised)]">
                    <SpecTd><Chip tone="info">offset</Chip></SpecTd>
                    <SpecTd className="tabular-nums font-semibold">{o.z}</SpecTd>
                    <SpecTd><CopyPill text={o.expr} /></SpecTd>
                    <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{o.usage}</SpecTd>
                  </tr>
                ))}
              </tbody>
            </SpecTable>
          </div>

          <div>
            <SubSectionHeader
              title="Tamaños estructurales (--size-*)"
              description="Anchos y alturas compartidos por layout, modales, cajones y paneles."
            />
            <SpecTable>
              <thead>
                <tr>
                  <SpecTh>Token</SpecTh>
                  <SpecTh>Valor</SpecTh>
                  <SpecTh>Variable</SpecTh>
                  <SpecTh>Uso</SpecTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--c-border)]">
                {Object.entries(sizes).map(([n, v]) => (
                  <tr key={n} className="hover:bg-[var(--c-raised)]">
                    <SpecTd><code className="font-[family-name:var(--font-mono)] font-semibold">{n}</code></SpecTd>
                    <SpecTd className="whitespace-nowrap tabular-nums text-[var(--c-text-muted)]">{v} px</SpecTd>
                    <SpecTd><CopyPill text={`var(--size-${kebab(n)})`} display={`--size-${kebab(n)}`} /></SpecTd>
                    <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{SIZE_ROLE[n]}</SpecTd>
                  </tr>
                ))}
              </tbody>
            </SpecTable>
          </div>
        </div>

        <div id="elevacion-movimiento" className="mt-12 flex scroll-mt-28 flex-col gap-7">
          <div>
            <SubSectionHeader
              eyebrow="Profundidad y transiciones"
              title="Elevación: sombras en claro vs superficie en oscuro"
              description="En modo oscuro las sombras difusas se reemplazan por contraste tonal entre superficies (canvas → sidebar → card → raised)."
            />
            <div className="mb-4 grid gap-4 md:grid-cols-2">
              {themes.map((theme) => (
                <Surface key={theme} theme={theme}>
                  <div className="grid grid-cols-2 gap-3">
                    {([1, 2, 3, 4] as const).map((lvl) => (
                      <div
                        key={lvl}
                        style={{
                          boxShadow: `var(--elevation-${lvl})`,
                          background: theme === "dark" ? `var(--c-${DARK_SURFACE_MAP[lvl]})` : "var(--c-card)",
                        }}
                        className="flex flex-col gap-1 rounded-[var(--radius-md)] border border-[var(--c-border)] p-3.5"
                      >
                        <span className="text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text)]">
                          Nivel {lvl}
                        </span>
                        <code className="font-[family-name:var(--font-mono)] text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                          {theme === "light" ? `--elevation-${lvl}` : `--c-${DARK_SURFACE_MAP[lvl]}`}
                        </code>
                      </div>
                    ))}
                  </div>
                </Surface>
              ))}
            </div>
            <SpecTable>
              <thead>
                <tr>
                  <SpecTh>Nivel</SpecTh>
                  <SpecTh>Variable</SpecTh>
                  <SpecTh>Claro (box-shadow)</SpecTh>
                  <SpecTh>Oscuro (superficie)</SpecTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--c-border)]">
                {([1, 2, 3, 4] as const).map((lvl) => (
                  <tr key={lvl} className="hover:bg-[var(--c-raised)]">
                    <SpecTd className="font-semibold">Nivel {lvl}</SpecTd>
                    <SpecTd><CopyPill text={`shadow-[var(--elevation-${lvl})]`} display={`--elevation-${lvl}`} /></SpecTd>
                    <SpecTd><code className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">{Object.values(elevation.light[lvl])[0]}</code></SpecTd>
                    <SpecTd><code className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">none ({elevation.dark[lvl].surface})</code></SpecTd>
                  </tr>
                ))}
              </tbody>
            </SpecTable>
          </div>

          <ViewSection
            title="Movimiento (--motion-*, curvas y laboratorio)"
            hint="Pulsa «Animar» para comparar cada duración con --ease-out: cubic-bezier(0.2, 0, 0, 1)"
            actions={
              <Button size="sm" variant="primary" onClick={() => setMoved((v) => !v)}>
                {moved ? "Restablecer" : "Animar"}
              </Button>
            }
          >
            <div className="mb-4 flex flex-wrap gap-2">
              {Object.entries(motion).map(([n, ms]) => (
                <span key={n} className="inline-flex items-center gap-1 rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-canvas)] px-1.5 py-0.5 text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
                  <CopyPill text={`var(--motion-${n})`} display={n} />
                  <span className="tabular-nums">{ms} ms</span>
                </span>
              ))}
              <CopyPill text="cubic-bezier(0.2, 0, 0, 1)" display="--ease-out" />
              <CopyPill text="cubic-bezier(0.4, 0, 1, 1)" display="--ease-in" />
            </div>
            <div className="flex flex-col gap-3">
              {Object.entries(motion).map(([name, ms]) => (
                <div key={name} className="grid grid-cols-12 items-center gap-3">
                  <div className="col-span-4 flex items-baseline justify-between gap-2 sm:col-span-3">
                    <code className="font-[family-name:var(--font-mono)] text-[length:var(--text-ui-small-size)] text-[var(--c-text)]">
                      --motion-{name}
                    </code>
                    <span className="tabular-nums text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                      {ms} ms
                    </span>
                  </div>
                  <div className="col-span-8 flex h-5 items-center rounded-full bg-[var(--c-raised)] px-1 sm:col-span-9">
                    <div
                      style={{
                        transitionProperty: "transform",
                        transitionDuration: `${ms}ms`,
                        transitionTimingFunction: "var(--ease-out)",
                        transform: moved ? "translateX(calc(100% * 8))" : "translateX(0)",
                      }}
                      className="h-3 w-8 rounded-full bg-[var(--c-accent)]"
                    />
                  </div>
                </div>
              ))}
            </div>
          </ViewSection>

          <div>
            <SubSectionHeader
              title="Animaciones @keyframes registradas en tokens.css"
              description="Todas respetan automáticamente prefers-reduced-motion: reduce."
            />
            <SpecTable>
              <thead>
                <tr>
                  <SpecTh>Keyframe</SpecTh>
                  <SpecTh>Duración / Curva</SpecTh>
                  <SpecTh>Efecto</SpecTh>
                  <SpecTh>Selector</SpecTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--c-border)]">
                {KEYFRAMES_REF.map((kf) => (
                  <tr key={kf.name} className="hover:bg-[var(--c-raised)]">
                    <SpecTd><CopyPill text={kf.name} /></SpecTd>
                    <SpecTd className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
                      <span className="block">{kf.motion}</span>
                      <span className="block">{kf.ease}</span>
                    </SpecTd>
                    <SpecTd className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)]">{kf.effect}</SpecTd>
                    <SpecTd className="break-words font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">{kf.target}</SpecTd>
                  </tr>
                ))}
              </tbody>
            </SpecTable>
          </div>
        </div>
      </section>
    </div>
  );
}
