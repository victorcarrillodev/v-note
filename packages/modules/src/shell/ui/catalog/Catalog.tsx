import { useEffect, useMemo, useState } from "react";
import { brand } from "@vnote/shared";
import { Logo } from "@vnote/modules/settings/ui";
import {
  AccentPicker,
  ActionBar,
  AlertWindow,
  AreaInput,
  Button,
  Card,
  Checkbox,
  Chip,
  ChipList,
  ChoiceMenu,
  ColorInput,
  ConfirmDialog,
  ContextMenu,
  CountBadge,
  Dialog,
  Disclosure,
  Drawer,
  EmptyState,
  ExpandableFrame,
  FilePicker,
  FloatingToolbar,
  FullScreenDialog,
  ILLUSTRATIONS,
  Icon,
  IconButton,
  Illustration,
  InlineAlert,
  Input,
  Lightbox,
  ListRow,
  Menu,
  PlainButton,
  Popover,
  Progress,
  ProgressIndicator,
  Radio,
  ScrollRegion,
  Segmented,
  Select,
  SettingsSection,
  SidePanel,
  Skeleton,
  Slider,
  SplitButton,
  SwatchGrid,
  Switch,
  THEMES,
  Tabs,
  TextArea,
  TextField,
  Tooltip,
  VIVID_ACCENTS,
  ViewLayout,
  ViewSection,
  accentSwatch,
  colors,
  cx,
  type IconName,
  type IllustrationName,
  type PaletteId,
  type Theme,
} from "@vnote/shared/design";
import { ToastViewport, createToastStore } from "@vnote/shared/feedback";
import { Both, CopyPill, PillarBanner, SectionHeader, SubSectionHeader } from "./CatalogPrimitives";
import { DesignTokensPillar } from "./DesignTokensSection";
import { StyleGuidePillar } from "./StyleGuideSection";
import {
  ButtonPlayground,
  FormsLabSection,
  UiKitApiReferenceSection,
  UiKitOverviewCard,
} from "./UiKitLabSection";

type PillarFilter = "all" | "tokens" | "guide" | "uikit";
type ComponentCategory = "all" | "actions" | "forms" | "nav" | "status" | "overlays";

const NAV_GROUPS: {
  pillar: Exclude<PillarFilter, "all">;
  title: string;
  icon: IconName;
  tone: "info" | "warning" | "success";
  items: { id: string; label: string }[];
}[] = [
  {
    pillar: "tokens",
    title: "A. Design Tokens",
    icon: "palette",
    tone: "info",
    items: [
      { id: "colores", label: "Colores base" },
      { id: "paletas", label: "10 paletas" },
      { id: "acentos-diagramas", label: "Acentos y diagramas" },
      { id: "tipografia", label: "Tipografía" },
      { id: "fuentes-pagina", label: "14 fuentes locales" },
      { id: "escala", label: "Espaciado y capas" },
      { id: "elevacion-movimiento", label: "Elevación y movimiento" },
    ],
  },
  {
    pillar: "guide",
    title: "B. Style Guide",
    icon: "tip",
    tone: "warning",
    items: [
      { id: "identidad", label: "Marca y logotipo" },
      { id: "doctrina", label: "Doctrina y Do / Don't" },
      { id: "interaccion", label: "Interacción y overlays" },
      { id: "bordes", label: "Bordes y superficies" },
      { id: "arquitectura", label: "Layout y arquitectura" },
      { id: "iconos", label: "Íconos" },
    ],
  },
  {
    pillar: "uikit",
    title: "C. UI Kit",
    icon: "board",
    tone: "success",
    items: [
      { id: "playground", label: "Playground Button" },
      { id: "formularios", label: "Laboratorio de formularios" },
      { id: "avisos", label: "Avisos temporales" },
      { id: "componentes", label: "Componentes" },
      { id: "api-uikit", label: "Referencia de API" },
    ],
  },
];

const PILLAR_CARDS = [
  {
    id: "tokens" as const,
    code: "A. Design Tokens",
    icon: "palette" as const,
    tone: "info" as const,
    borderTop: "border-t-[var(--c-accent)]",
    title: "Variables visuales",
    scope: "Colores · Escala · Movimiento",
    desc: "Colores base, 10 paletas, acentos 4×84, tipografía, 14 fuentes locales, escala 4 px, radios, elevación, @keyframes, z-index y tamaños.",
    doc: "docs/design/design-tokens.md",
  },
  {
    id: "guide" as const,
    code: "B. Style Guide",
    icon: "tip" as const,
    tone: "warning" as const,
    borderTop: "border-t-[var(--c-warning)]",
    title: "Guía de estilos y marca",
    scope: "Logo · Reglas · Arquitectura",
    desc: "Logotipo oficial del búho sobre libros, 7 principios, Do / Don't, 6 familias de borde, foco neutro, matriz de overlays, AppShell e íconos.",
    doc: "docs/design/style-guide.md",
  },
  {
    id: "uikit" as const,
    code: "C. UI Kit",
    icon: "board" as const,
    tone: "success" as const,
    borderTop: "border-t-[var(--c-success)]",
    title: "Biblioteca de componentes",
    scope: "49 controles · Playground · API",
    desc: "Playground interactivo, 49 controles en claro y oscuro con código JSX copiable, formularios reales y referencia tabular de API.",
    doc: "docs/design/ui-kit.md",
  },
] as const;

const HERO_METRICS = [
  "49 controles",
  "12 temas",
  "14 fuentes locales",
  "72 íconos",
  "WCAG AA",
] as const;

const PALETTE_OPTIONS = [
  { value: "base", label: "Base (estándar)" },
  ...THEMES.map((t) => ({
    value: t.id,
    label: `${t.id} (${t.variant === "light" ? "claro" : "oscuro"})`,
  })),
];

function ModalDemo() {
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [panel, setPanel] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [viewer, setViewer] = useState(false);
  return (
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setOpen(true)}>Abrir modal</Button>
      <Button variant="danger" onClick={() => setConfirm(true)}>Abrir confirmación</Button>
      <Button onClick={() => setPanel(true)}>Abrir panel</Button>
      <Dialog open={open} onOpenChange={setOpen} title="Crear tarea" footer={<Button variant="primary" onClick={() => setOpen(false)}>Guardar</Button>}>
        <TextField label="Título" value="" onChange={() => {}} />
      </Dialog>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="¿Eliminar definitivamente?" description="No se puede deshacer." confirmLabel="Eliminar" cancelLabel="Cancelar" onConfirm={() => setConfirm(false)} />
      <Button onClick={() => setViewer(true)}>Abrir visor de imagen</Button>
      <Lightbox open={viewer} onOpenChange={setViewer} items={[{ src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='400'%3E%3Crect width='640' height='400' fill='%23888'/%3E%3C/svg%3E", alt: "Imagen de ejemplo", caption: "Imagen de ejemplo" }]} index={0} />
      <Button onClick={() => setDrawer(true)}>Abrir cajón</Button>
      <Drawer open={drawer} onOpenChange={setDrawer} title="Propiedades"><p>Contenido del cajón.</p></Drawer>
      <SidePanel open={panel} onClose={() => setPanel(false)} title="Detalle"><p>Contenido del panel.</p></SidePanel>
    </div>
  );
}

function ExpandableDemo() {
  const [expanded, setExpanded] = useState(false);
  return (
    <ExpandableFrame
      expanded={expanded}
      onExpandedChange={setExpanded}
      label="Marco de ejemplo"
      expandedLabel="Vista ampliada de ejemplo"
      height={expanded ? undefined : 96}
    >
      <div className="flex h-full items-center justify-between gap-2 px-3">
        <span className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
          {expanded ? "Ampliado sin desmontar el estado" : "Marco en línea"}
        </span>
        <Button size="sm" onClick={() => setExpanded((v) => !v)}>
          {expanded ? "Salir" : "Ampliar"}
        </Button>
      </div>
    </ExpandableFrame>
  );
}

function FullScreenDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>Abrir a pantalla completa</Button>
      <FullScreenDialog open={open} onOpenChange={setOpen} title="Vista de ejemplo">
        <div className="flex h-[var(--size-header-height)] shrink-0 items-center gap-1 border-b border-[var(--c-border)] px-3">
          <span className="mr-auto">Barra propia</span>
          <Popover align="end" trigger={<IconButton icon="settings" label="Ajustes de ejemplo" />}><Switch label="Ajuste" checked onChange={() => {}} /></Popover>
          <IconButton icon="close" label="Cerrar" onClick={() => setOpen(false)} />
        </div>
        <p className="min-h-0 flex-1 overflow-auto p-4">Contenido de la vista.</p>
      </FullScreenDialog>
    </>
  );
}

// Demostración de avisos temporales: comprueba que tres avisos conviven apilados sin bloquear los controles de la página (U-133).
function ToastDemo() {
  const [store] = useState(() => createToastStore());
  const [clicks, setClicks] = useState(0);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button onClick={() => {
        store.add({ key: "save", tone: "success", message: "Guardado" });
        store.add({ key: "backup", tone: "info", message: "Respaldo listo" });
        store.add({ key: "reminder", tone: "info", message: "Recordatorio" });
      }}>Mostrar tres avisos</Button>
      <Button onClick={() => setClicks((n) => n + 1)}>Acción de la página</Button>
      <output data-page-action className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">Acciones: {clicks}</output>
      <ToastViewport store={store} />
    </div>
  );
}

const sample = (text: string) => <span>{text}</span>;

/** Catálogo interactivo estilo Material UI Docs en 3 pilares: A. Design Tokens, B. Style Guide y C. UI Kit (solo desarrollo). */
export function Catalog() {
  const [pillar, setPillar] = useState<PillarFilter>("all");
  const [globalTheme, setGlobalTheme] = useState<Theme>("light");
  const [palette, setPalette] = useState<PaletteId | null>(null);
  const [density, setDensity] = useState<"comfortable" | "compact">("comfortable");
  const [contentFont, setContentFont] = useState<"sans" | "serif" | "mono">("sans");
  const [compQuery, setCompQuery] = useState("");
  const [compCat, setCompCat] = useState<ComponentCategory>("all");
  const [activeAnchor, setActiveAnchor] = useState<string>("colores");
  const [seg, setSeg] = useState("a");
  const [on, setOn] = useState(true);
  const [tab, setTab] = useState("table");
  const [text, setText] = useState("");

  useEffect(() => {
    const root = document.documentElement;
    const prev = {
      theme: root.dataset.theme,
      palette: root.dataset.palette,
      density: root.dataset.density,
      font: root.dataset.font,
    };
    root.dataset.theme = globalTheme;
    if (palette) root.dataset.palette = palette;
    else delete root.dataset.palette;
    if (density === "compact") root.dataset.density = "compact";
    else delete root.dataset.density;
    if (contentFont !== "sans") root.dataset.font = contentFont;
    else delete root.dataset.font;
    return () => {
      if (prev.theme !== undefined) root.dataset.theme = prev.theme;
      else delete root.dataset.theme;
      if (prev.palette !== undefined) root.dataset.palette = prev.palette;
      else delete root.dataset.palette;
      if (prev.density !== undefined) root.dataset.density = prev.density;
      else delete root.dataset.density;
      if (prev.font !== undefined) root.dataset.font = prev.font;
      else delete root.dataset.font;
    };
  }, [globalTheme, palette, density, contentFont]);

  const visibleToc = useMemo(
    () =>
      NAV_GROUPS.filter((g) => pillar === "all" || pillar === g.pillar).flatMap((g) => g.items),
    [pillar],
  );

  useEffect(() => {
    const updateActive = () => {
      const targets = visibleToc
        .map((item) => ({ id: item.id, el: document.getElementById(item.id) }))
        .filter((x): x is { id: string; el: HTMLElement } => x.el !== null);
      if (!targets.length) return;
      let current = targets[0]!.id;
      for (const t of targets) {
        if (t.el.getBoundingClientRect().top <= 160) current = t.id;
      }
      setActiveAnchor(current);
    };
    updateActive();
    window.addEventListener("scroll", updateActive, { passive: true });
    window.addEventListener("resize", updateActive, { passive: true });
    return () => {
      window.removeEventListener("scroll", updateActive);
      window.removeEventListener("resize", updateActive);
    };
  }, [visibleToc]);

  const handlePaletteSelect = (next: PaletteId | null) => {
    setPalette(next);
    if (next) {
      const def = THEMES.find((t) => t.id === next);
      if (def) setGlobalTheme(def.variant);
    }
  };

  const matchComp = (label: string) => {
    const q = compQuery.trim().toLowerCase();
    return q === "" || label.toLowerCase().includes(q);
  };

  const showTokens = pillar === "all" || pillar === "tokens";
  const showGuide = pillar === "all" || pillar === "guide";
  const showUiKit = pillar === "all" || pillar === "uikit";
  const showCat = (cat: Exclude<ComponentCategory, "all">) => compCat === "all" || compCat === cat;

  return (
    <div className="min-h-screen bg-[var(--c-canvas)] text-[var(--c-text)]">
      <header className="sticky top-0 z-[var(--z-sticky)] border-b border-[var(--c-border)] shadow-[var(--elevation-1)]">
        <div className="border-b border-[var(--c-border)] bg-[var(--c-card)] px-6 py-2 xl:px-8 2xl:px-10">
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <Logo size={32} label={`Logotipo oficial de ${brand.name}`} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-[length:var(--text-component-size)] font-bold leading-tight tracking-tight text-[var(--c-text)]">
                    {brand.name}
                  </p>
                  <Chip tone="info">Sistema de diseño</Chip>
                </div>
                <p className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                  Documentación interactiva · A. Tokens · B. Style Guide · C. UI Kit
                </p>
              </div>
            </div>

            <Segmented
              compact
              label="Pilar"
              value={pillar}
              onChange={(v) => setPillar(v as PillarFilter)}
              options={[
                { value: "all", label: "Todas" },
                { value: "tokens", label: "A. Tokens" },
                { value: "guide", label: "B. Style Guide" },
                { value: "uikit", label: "C. UI Kit" },
              ]}
            />
          </div>
        </div>

        <div className="bg-[var(--c-sidebar)] px-6 py-1.5 xl:px-8 2xl:px-10">
          <div className="flex w-full flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                  Tema
                </span>
                <Segmented
                  compact
                  label="Tema global"
                  value={globalTheme}
                  onChange={(v) => setGlobalTheme(v as Theme)}
                  options={[
                    { value: "light", label: "Claro" },
                    { value: "dark", label: "Oscuro" },
                  ]}
                />
              </div>

              <span aria-hidden="true" className="hidden h-4 w-px bg-[var(--c-border)] sm:inline-block" />

              <div className="flex items-center gap-2">
                <span className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                  Paleta
                </span>
                <ChoiceMenu
                  size="sm"
                  label="Paleta"
                  value={palette ?? "base"}
                  onChange={(v) => handlePaletteSelect(v === "base" ? null : (v as PaletteId))}
                  options={PALETTE_OPTIONS}
                />
              </div>

              <span aria-hidden="true" className="hidden h-4 w-px bg-[var(--c-border)] sm:inline-block" />

              <div className="flex items-center gap-2">
                <span className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                  Densidad
                </span>
                <Segmented
                  compact
                  label="Densidad"
                  value={density}
                  onChange={(v) => setDensity(v as "comfortable" | "compact")}
                  options={[
                    { value: "comfortable", label: "Cómoda" },
                    { value: "compact", label: "Compacta" },
                  ]}
                />
              </div>

              <span aria-hidden="true" className="hidden h-4 w-px bg-[var(--c-border)] sm:inline-block" />

              <div className="flex items-center gap-2">
                <span className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                  Lectura
                </span>
                <Segmented
                  compact
                  label="Tipografía de lectura"
                  value={contentFont}
                  onChange={(v) => setContentFont(v as "sans" | "serif" | "mono")}
                  options={[
                    { value: "sans", label: "Sans" },
                    { value: "serif", label: "Serif" },
                    { value: "mono", label: "Mono" },
                  ]}
                />
              </div>
            </div>

            <div className="hidden items-center gap-1.5 text-[length:var(--text-label-size)] text-[var(--c-text-muted)] xl:flex">
              <Chip tone="neutral">Solo desarrollo</Chip>
              <code className="font-[family-name:var(--font-mono)]">{brand.appId}</code>
            </div>
          </div>
        </div>
      </header>

      <div className="flex w-full flex-col gap-6 px-6 py-8 lg:flex-row xl:gap-8 xl:px-8 2xl:gap-10 2xl:px-10">
        <aside className="lg:w-64 lg:shrink-0 xl:w-72">
          <nav
            aria-label="Secciones del catálogo"
            className="flex flex-col gap-5 lg:sticky lg:top-28 lg:max-h-[calc(100vh-8rem)] lg:overflow-y-auto lg:pr-2"
          >
            <div className="border-b border-[var(--c-border)] pb-2.5">
              <span className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                Navegación
              </span>
            </div>

            {NAV_GROUPS.map((group) => {
              const activeGroup = pillar === group.pillar;
              return (
                <div key={group.pillar} className="flex flex-col gap-1.5">
                  <PlainButton
                    onClick={() => setPillar(activeGroup ? "all" : group.pillar)}
                    className={cx(
                      "flex items-center justify-between gap-2 rounded-[var(--radius-base)] px-2.5 py-1.5 text-left text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider transition-colors duration-[var(--motion-fast)] hover:bg-[var(--c-raised)]",
                      activeGroup ? "bg-[var(--c-raised)] text-[var(--c-accent)]" : "text-[var(--c-text)]",
                    )}
                  >
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <Icon name={group.icon} size={14} />
                      <span className="truncate">{group.title}</span>
                    </span>
                    <CountBadge value={group.items.length} />
                  </PlainButton>
                  <div className="ml-2.5 flex flex-wrap gap-1 border-l border-[var(--c-border)] pl-2.5 lg:flex-col lg:gap-0.5">
                    {group.items.map((item) => {
                      const active = activeAnchor === item.id;
                      return (
                        <a
                          key={item.id}
                          href={`#${item.id}`}
                          onClick={() => {
                            setActiveAnchor(item.id);
                            if (pillar !== "all" && pillar !== group.pillar) setPillar("all");
                          }}
                          className={cx(
                            "rounded-[var(--radius-base)] px-2 py-1 text-[length:var(--text-ui-small-size)] transition-colors duration-[var(--motion-fast)]",
                            active
                              ? "bg-[var(--c-raised)] font-semibold text-[var(--c-accent)]"
                              : "font-medium text-[var(--c-text-muted)] hover:bg-[var(--c-raised)] hover:text-[var(--c-text)]",
                          )}
                        >
                          {item.label}
                        </a>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            <div className="flex flex-col gap-3 border-t border-[var(--c-border)] pt-4 2xl:hidden">
              <div className="flex flex-col gap-1.5 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-3 shadow-[var(--elevation-1)]">
                <p className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                  Estado activo
                </p>
                <dl className="grid grid-cols-2 gap-y-1 text-[length:var(--text-label-size)]">
                  <dt className="text-[var(--c-text-muted)]">Tema</dt>
                  <dd className="text-right font-semibold text-[var(--c-text)]">{globalTheme === "light" ? "Claro" : "Oscuro"}</dd>
                  <dt className="text-[var(--c-text-muted)]">Paleta</dt>
                  <dd className="text-right font-semibold text-[var(--c-text)]">{palette ?? "Base"}</dd>
                  <dt className="text-[var(--c-text-muted)]">Densidad</dt>
                  <dd className="text-right font-semibold text-[var(--c-text)]">{density === "compact" ? "Compacta" : "Cómoda"}</dd>
                  <dt className="text-[var(--c-text-muted)]">Fuente</dt>
                  <dd className="text-right font-semibold uppercase text-[var(--c-text)]">{contentFont}</dd>
                </dl>
              </div>

              <div className="flex flex-col gap-1.5">
                <p className="flex items-center gap-1 text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                  <Icon name="note" size={14} />
                  <span>Documentos</span>
                </p>
                <CopyPill text="docs/design/design-tokens.md" display="design-tokens.md" />
                <CopyPill text="docs/design/style-guide.md" display="style-guide.md" />
                <CopyPill text="docs/design/ui-kit.md" display="ui-kit.md" />
              </div>
            </div>
          </nav>
        </aside>

        <main id="contenido" className="min-w-0 flex-1 text-[var(--c-text)]">
          <div className="mb-12 rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] p-7 shadow-[var(--elevation-1)]">
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="min-w-0 flex-1">
                <div className="mb-2 flex flex-wrap items-center gap-2 text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                  <span>{brand.name}</span>
                  <span aria-hidden="true">/</span>
                  <span className="text-[var(--c-accent)]">Sistema de diseño</span>
                </div>
                <h1 className="text-[length:var(--text-page-title-size)] font-bold leading-[var(--text-page-title-line)] tracking-tight">
                  Catálogo de componentes
                </h1>
                <p className="mt-3 max-w-4xl text-[length:var(--text-reading-size)] leading-[var(--text-reading-line)] text-[var(--c-text-muted)]">
                  Guía técnica oficial de <strong>{brand.name}</strong> inspirada en la documentación de Material UI. Todo el lenguaje visual está organizado en tres pilares independientes y específicos: <strong>A. Design Tokens</strong> (variables), <strong>B. Style Guide</strong> (identidad y reglas) y <strong>C. UI Kit</strong> (componentes reutilizables).
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-center gap-2 rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-canvas)] p-4">
                <Logo size={64} />
                <span className="text-[length:var(--text-ui-small-size)] font-bold text-[var(--c-text)]">
                  {brand.name}
                </span>
                <code className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
                  {brand.appId}
                </code>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-[var(--c-border)] pt-5">
              {HERO_METRICS.map((m) => (
                <Chip key={m} tone="neutral">{m}</Chip>
              ))}
              <CopyPill text='import { Button, TextField, Dialog } from "@vnote/shared/design";' />
            </div>

            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {PILLAR_CARDS.map((card) => {
                const isSelected = pillar === card.id;
                return (
                  <PlainButton
                    key={card.id}
                    aria-pressed={isSelected}
                    onClick={() => setPillar(isSelected ? "all" : card.id)}
                    className={cx(
                      "flex flex-col items-start gap-2.5 rounded-[var(--radius-lg)] border border-t-2 bg-[var(--c-canvas)] p-4 text-left transition-colors duration-[var(--motion-fast)] hover:bg-[var(--c-raised)]",
                      card.borderTop,
                      isSelected ? "border-2 border-[var(--c-accent)] bg-[var(--c-card)]" : "border-[var(--c-border)]",
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <Chip tone={card.tone}>{card.code}</Chip>
                      <span className="text-[var(--c-text-muted)]">
                        <Icon name={card.icon} size={16} />
                      </span>
                    </div>
                    <div>
                      <p className="text-[length:var(--text-component-size)] font-semibold text-[var(--c-text)]">
                        {card.title}
                      </p>
                      <p className="text-[length:var(--text-label-size)] font-medium text-[var(--c-accent)]">
                        {card.scope}
                      </p>
                    </div>
                    <p className="text-[length:var(--text-note-size)] leading-relaxed text-[var(--c-text-muted)]">
                      {card.desc}
                    </p>
                    <code className="mt-auto font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
                      {card.doc}
                    </code>
                  </PlainButton>
                );
              })}
            </div>
          </div>

          {showTokens && (
            <DesignTokensPillar activePalette={palette} onSelectPalette={handlePaletteSelect} />
          )}

          {showGuide && <StyleGuidePillar palette={palette} />}

          {showUiKit && (
            <div>
              <PillarBanner
                id="pilar-uikit"
                code="C. UI Kit"
                tone="success"
                docPath="docs/design/ui-kit.md"
                subtitle="packages/shared/src/design/controls/* · packages/shared/src/feedback/ToastViewport.tsx"
                title="Biblioteca de componentes"
                summary="Las 49 piezas públicas de @vnote/shared/design más ToastViewport e ilustraciones, con playground interactivo, laboratorio de formularios, vista dual claro/oscuro, código JSX copiable y referencia tabular de API."
                links={[
                  { id: "playground", label: "Playground Button" },
                  { id: "formularios", label: "Formularios" },
                  { id: "avisos", label: "Avisos temporales" },
                  { id: "componentes", label: "Componentes" },
                  { id: "api-uikit", label: "Referencia de API" },
                ]}
              />

              <UiKitOverviewCard />

              <ButtonPlayground palette={palette} />

              <FormsLabSection palette={palette} />

              <section aria-label="Avisos temporales" className="mb-14">
                <SectionHeader
                  id="avisos"
                  eyebrow="C.2 · Feedback transitorio"
                  title="Avisos temporales"
                  description="Los avisos se apilan abajo al centro mediante ToastViewport y nunca bloquean la interacción con los controles de la página."
                />
                <ToastDemo />
              </section>

              <section aria-label="Componentes" className="mb-14">
                <SectionHeader
                  id="componentes"
                  eyebrow="C.3 · Inventario completo"
                  title="Componentes"
                  description="Los 49 controles públicos de @vnote/shared/design más ilustraciones, renderizados en tema claro y oscuro con código JSX copiable y contratos."
                  aside={
                    <div className="w-60">
                      <Input
                        aria-label="Filtrar componentes"
                        placeholder="Filtrar componentes…"
                        value={compQuery}
                        onChange={(e) => setCompQuery(e.target.value)}
                      />
                    </div>
                  }
                />

                <div className="mb-8">
                  <Tabs
                    label="Filtrar por categoría de componente"
                    value={compCat}
                    onChange={(v) => setCompCat(v as ComponentCategory)}
                    tabs={[
                      { value: "all", label: "Todas" },
                      { value: "actions", label: "Acciones" },
                      { value: "forms", label: "Formularios" },
                      { value: "nav", label: "Navegación" },
                      { value: "status", label: "Estado" },
                      { value: "overlays", label: "Emergentes" },
                    ]}
                  />
                </div>

                {showCat("actions") && (
                  <div className="mb-10">
                    <SubSectionHeader
                      eyebrow="6 piezas"
                      title="Acciones"
                      description="Disparadores de comando, botones de ícono, acciones divididas y barras contextuales."
                    />
                    {matchComp("Botón") && (
                      <Both name="Botón" description="Acción estándar; máximo una primaria por vista." fileRef="controls/Button.tsx" specs={["h-8 / h-7 sm", "sin borde", "radius-base (4 px)", "aria-busy en carga"]} code={`<Button variant="primary">Principal</Button>\n<Button>Secundario</Button>\n<Button variant="ghost">Fantasma</Button>\n<Button variant="danger">Peligro</Button>\n<Button disabled>Deshabilitado</Button>\n<Button variant="primary" loading>Guardando</Button>\n<Button size="sm">Pequeño</Button>`} palette={palette}>
                        <div className="flex flex-wrap gap-2">
                          <Button variant="primary">Principal</Button><Button>Secundario</Button><Button variant="ghost">Fantasma</Button><Button variant="danger">Peligro</Button>
                          <Button disabled>Deshabilitado</Button><Button variant="primary" loading>Guardando</Button><Button size="sm">Pequeño</Button>
                        </div>
                        <p className="mt-1 text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">estado: carga</p>
                      </Both>
                    )}
                    {matchComp("Botón de ícono") && (
                      <Both name="Botón de ícono" description="Acción solo con ícono; label obligatorio y tooltip automático." fileRef="controls/IconButton.tsx" specs={["32×32 px", "sin borde", "aria-pressed soportado"]} code={`<IconButton icon="settings" label="Ajustes" />\n<IconButton icon="delete" label="Eliminar" disabled />`} palette={palette}><div className="flex gap-2"><IconButton icon="settings" label="Ajustes" /><IconButton icon="delete" label="Eliminar" disabled /></div></Both>
                    )}
                    {matchComp("Botón sin estilo") && (
                      <Both name="Botón sin estilo" description="Base type='button' para miniaturas, muestras y filas interactivas." fileRef="controls/Button.tsx" specs={["aspecto por tokens", "type=button"]} code={`<PlainButton className="rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] px-3 py-1">\n  Miniatura clicable\n</PlainButton>`} palette={palette}><PlainButton className="rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] px-3 py-1">Miniatura clicable</PlainButton></Both>
                    )}
                    {matchComp("Botón dividido") && (
                      <Both name="Botón dividido" description="Acción principal directa más flecha con variantes en menú." fileRef="controls/SplitButton.tsx" specs={["size sm (28 px)", "gap-px", "Menu + Button"]} code={`<SplitButton\n  label="Agregar"\n  onClick={() => {}}\n  menuLabel="Elegir dónde agregar"\n  items={[{ label: "Esta página", onSelect: () => {} }, { label: "Global", onSelect: () => {} }]}\n/>`} palette={palette}><SplitButton label="Agregar" onClick={() => {}} menuLabel="Elegir dónde agregar" items={[{ label: "Esta página", onSelect: () => {} }, { label: "Global", onSelect: () => {} }]} /></Both>
                    )}
                    {matchComp("Barra de acciones") && (
                      <Both name="Barra de acciones" description="Pie de tarjeta o bloque con controles a la izquierda y botones a la derecha." fileRef="controls/ActionBar.tsx" specs={["border-t --c-border", "bg --c-raised", "flex-wrap"]} code={`<ActionBar end={<Button size="sm">Editar</Button>}>\n  <Segmented compact label="Forma" value={seg} onChange={setSeg} options={options} />\n</ActionBar>`} palette={palette}><div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)]"><ActionBar end={<Button size="sm">Editar</Button>}><Segmented compact label="Forma" value={seg} onChange={setSeg} options={[{ value: "a", label: "Texto" }, { value: "b", label: "Tarjeta" }]} /></ActionBar></div></Both>
                    )}
                    {matchComp("Barra flotante") && (
                      <Both name="Barra flotante" description="Panel anclado a coordenadas sin robar el foco del editor." fileRef="controls/FloatingToolbar.tsx" specs={["z --z-menu", "border --c-border", "elevation-3"]} code={`<FloatingToolbar x={8} y={0} label="Opciones de la liga">\n  <Segmented compact label="Forma" value={seg} onChange={setSeg} options={options} />\n  <Button size="sm">Abrir</Button>\n</FloatingToolbar>`} palette={palette}><div className="relative h-28 [transform:translateZ(0)]"><FloatingToolbar x={8} y={0} label="Opciones de la liga"><Segmented compact label="Forma" value={seg} onChange={setSeg} options={[{ value: "a", label: "Texto" }, { value: "b", label: "Mención" }]} /><Button size="sm">Abrir</Button></FloatingToolbar></div></Both>
                    )}
                  </div>
                )}

                {showCat("forms") && (
                  <div className="mb-10">
                    <SubSectionHeader
                      eyebrow="15 piezas"
                      title="Formularios y entradas"
                      description="Campos con etiqueta visible, selectores homogéneos, controles booleanos, deslizadores y selectores de color/acento."
                    />
                    {matchComp("Campo de texto") && (
                      <Both name="Campo de texto" description="Etiqueta visible, error con aria-invalid, role='alert' y borde danger." fileRef="controls/fields.tsx" specs={["h-8 (32 px)", "border-control 1 px", "radius-md (6 px)", "hover:border-text-muted"]} code={`<TextField label="Nombre" value={text} onChange={setText} />\n<TextField label="Con error" value="x" onChange={() => {}} error="Este campo no es válido" />`} palette={palette}><div className="flex flex-col gap-2"><TextField label="Nombre" value={text} onChange={setText} /><TextField label="Con error" value="x" onChange={() => {}} error="Este campo no es válido" /></div></Both>
                    )}
                    {matchComp("Área de texto") && (
                      <Both name="Área de texto" description="Alto automático entre 3 y 12 filas según el contenido." fileRef="controls/fields.tsx" specs={["border-control 1 px", "radius-md (6 px)", "border danger en error"]} code={`<TextArea label="Notas" value={notes} onChange={setNotes} />`} palette={palette}><TextArea label="Notas" value="" onChange={() => {}} /></Both>
                    )}
                    {matchComp("Campo sin etiqueta") && (
                      <Both name="Campo sin etiqueta" description="Input estándar, modo inline para celdas y AreaInput sin etiqueta." fileRef="controls/fields.tsx" specs={["inline: h-7 radius-xs", "bare: solo envolturas"]} code={`<Input aria-label="Buscar" placeholder="Buscar…" value={q} onChange={onChange} />\n<Input inline aria-label="Celda" value={cell} onChange={onCellChange} />\n<AreaInput aria-label="Nota rápida" rows={2} value={note} onChange={onNoteChange} />`} palette={palette}><div className="flex flex-col gap-2"><Input aria-label="Buscar" placeholder="Buscar…" value="" onChange={() => {}} /><Input inline aria-label="Celda" value="En celda" onChange={() => {}} /><AreaInput aria-label="Nota rápida" rows={2} value="" onChange={() => {}} /></div></Both>
                    )}
                    {matchComp("Selector de archivo") && (
                      <Both name="Selector de archivo" description="Envuelve selector de archivo nativo oculto con un Button estándar." fileRef="controls/fields.tsx" specs={["Button + archivo oculto", "soporta multiple/directory"]} code={`<FilePicker label="Elegir archivo" accept=".txt" onFiles={handleFiles} />`} palette={palette}><FilePicker label="Elegir archivo" accept=".txt" onFiles={() => {}} /></Both>
                    )}
                    {matchComp("Deslizador") && (
                      <Both name="Deslizador" description="Rango numérico nativo con accent-color del tema." fileRef="controls/controls.tsx" specs={["accent --c-accent", "flechas de teclado"]} code={`<Slider ariaLabel="Altura" min={0} max={100} value={40} onChange={setVal} />`} palette={palette}><Slider ariaLabel="Altura" min={0} max={100} value={40} onChange={() => {}} /></Both>
                    )}
                    {matchComp("Selector") && (
                      <Both name="Selector" description="Campo con etiqueta que usa Dropdown/ChoiceMenu; error con border danger." fileRef="controls/fields.tsx" specs={["h-8 (32 px)", "border danger en error", "combobox"]} code={`<Select label="Tipo" value="a" onChange={setVal} options={[{ value: "a", label: "Uno" }, { value: "b", label: "Dos" }]} />`} palette={palette}><Select label="Tipo" value="a" onChange={() => {}} options={[{ value: "a", label: "Uno" }, { value: "b", label: "Dos" }]} /></Both>
                    )}
                    {matchComp("Menú de opción") && (
                      <Both name="Menú de opción" description="Reemplazo homogéneo del selector nativo con Radix DropdownMenu." fileRef="controls/ChoiceMenu.tsx" specs={["md h-8 / sm h-6", "border-control", "elevation-3 en lista"]} code={`<ChoiceMenu label="Orden" value={seg} onChange={setSeg} options={[{ value: "a", label: "Por nombre" }, { value: "b", label: "Por fecha" }]} />`} palette={palette}><ChoiceMenu label="Orden" value={seg} onChange={setSeg} options={[{ value: "a", label: "Por nombre" }, { value: "b", label: "Por fecha" }]} /></Both>
                    )}
                    {matchComp("Casilla") && (
                      <Both name="Casilla" description="Casilla de 18 px con ícono check (no depende solo del color)." fileRef="controls/controls.tsx" specs={["18×18 px (24 táctil)", "border-control / accent", "radius-base"]} code={`<Checkbox label="Marcada" checked={on} onChange={setOn} />`} palette={palette}><div className="flex flex-col gap-1"><Checkbox label="Marcada" checked onChange={() => {}} /><Checkbox label="Sin marcar" checked={false} onChange={() => {}} /></div></Both>
                    )}
                    {matchComp("Botón de opción") && (
                      <Both name="Botón de opción" description="Círculo de 18 px con punto central cuando está marcado." fileRef="controls/controls.tsx" specs={["18×18 px (24 táctil)", "rounded-full", "border-control / accent"]} code={`<Radio name="grupo" checked={selected} onChange={onSelect} ariaLabel="Opción marcada" />`} palette={palette}><div className="flex gap-3"><Radio name="catalogo-radio" checked onChange={() => {}} ariaLabel="Opción marcada" /><Radio name="catalogo-radio" checked={false} onChange={() => {}} ariaLabel="Opción sin marcar" /></div></Both>
                    )}
                    {matchComp("Interruptor") && (
                      <Both name="Interruptor" description="Ajuste inmediato binario basado en Radix Switch." fileRef="controls/controls.tsx" specs={["20×36 px", "rounded-full", "transition-transform"]} code={`<Switch label="Ancho completo" checked={on} onChange={setOn} />`} palette={palette}><Switch label="Ancho completo" checked={on} onChange={setOn} /></Both>
                    )}
                    {matchComp("Control segmentado") && (
                      <Both name="Control segmentado" description="Grupo de radios con flechas de teclado y marca check en activo." fileRef="controls/controls.tsx" specs={["border-control", "h-7 ítems", "role=radiogroup"]} code={`<Segmented label="Densidad" value={seg} onChange={setSeg} options={[{ value: "a", label: "Cómoda" }, { value: "b", label: "Compacta" }]} />`} palette={palette}><Segmented label="Densidad" value={seg} onChange={setSeg} options={[{ value: "a", label: "Cómoda" }, { value: "b", label: "Compacta" }]} /></Both>
                    )}
                    {matchComp("Selector de color") && (
                      <Both name="Selector de color" description="Muestra circular con Popover de 16 predefinidos y campo hex validado." fileRef="controls/controls.tsx" specs={["32×32 px (44 táctil)", "border danger si hex inválido"]} code={`<ColorInput label="Acento" value={color} onChange={setColor} />`} palette={palette}><ColorInput label="Acento" value={colors.accent.light} onChange={() => {}} /></Both>
                    )}
                    {matchComp("Cuadrícula de muestras") && (
                      <Both name="Cuadrícula de muestras" description="Grupo de radios en 12 columnas con navegación por flechas." fileRef="controls/SwatchGrid.tsx" specs={["12 columnas", "outline activo", "Tooltip por muestra"]} code={`<SwatchGrid label="Color" value={val} onChange={setVal} items={items} />`} palette={palette}><div className="w-full max-w-md"><SwatchGrid label="Color" value={VIVID_ACCENTS[0]} onChange={() => {}} items={VIVID_ACCENTS.slice(0, 24).map((v, i) => ({ value: v, label: `Vivo ${i + 1}`, color: accentSwatch(v) }))} /></div></Both>
                    )}
                    {matchComp("Selector de acento") && (
                      <Both name="Selector de acento" description="4 paletas de 84 (vivos, pastel, degradados, grises) más pestaña de guardados." fileRef="controls/AccentPicker.tsx" specs={["máx. 64 guardados", "soporta sólido y degradado"]} code={`<AccentPicker value={accent} onChange={setAccent} />`} palette={palette}><div className="w-full max-w-md"><AccentPicker value={VIVID_ACCENTS[0]} onChange={() => {}} /></div></Both>
                    )}
                  </div>
                )}

                {showCat("nav") && (
                  <div className="mb-10">
                    <SubSectionHeader
                      eyebrow="8 piezas"
                      title="Navegación y contenedores"
                      description="Pestañas, tarjetas, filas de lista, bloques desplegables, regiones desplazables y marcos de vista."
                    />
                    {matchComp("Pestañas") && (
                      <Both name="Pestañas" description="Pestañas con subrayado de acento, flechas y desvanecimiento lateral." fileRef="controls/Tabs.tsx" specs={["border-b --c-border", "activa border-b-2 accent"]} code={`<Tabs label="Vistas" value={tab} onChange={setTab} tabs={[{ value: "table", label: "Tabla" }, { value: "board", label: "Tablero" }]} />`} palette={palette}><Tabs label="Vistas" value={tab} onChange={setTab} tabs={[{ value: "table", label: "Tabla" }, { value: "board", label: "Tablero" }]} /></Both>
                    )}
                    {matchComp("Pestañas con cambios") && (
                      <Both name="Pestañas con cambios" description="Variante con indicador de cambios sin guardar y F2/doble clic." fileRef="controls/Tabs.tsx" specs={["punto accent + sr-only", "aria-keyshortcuts=F2"]} code={`<Tabs label="Archivos" value={tab} onChange={setTab} onEdit={onRename} tabs={[{ value: "table", label: "main.py", changed: "con cambios" }]} />`} palette={palette}><Tabs label="Archivos" value={tab} onChange={setTab} onEdit={() => {}} tabs={[{ value: "table", label: "main.py", changed: "con cambios" }, { value: "board", label: "util.js" }]} /></Both>
                    )}
                    {matchComp("Tarjeta") && (
                      <Both name="Tarjeta" description="Superficie agrupadora con borde suave y elevación 2; incluye CountBadge." fileRef="controls/Card.tsx" specs={["border --c-border", "bg --c-card", "elevation-2", "tope 99+"]} code={`<Card>\n  Contenido de tarjeta <CountBadge value={120} />\n</Card>`} palette={palette}><Card>{sample("Contenido de tarjeta")}<span className="ml-2"><CountBadge value={120} /></span></Card></Both>
                    )}
                    {matchComp("Fila de lista") && (
                      <Both name="Fila de lista" description="32 px normal / 28 px compacta; seleccionada con barra lateral de acento." fileRef="controls/Card.tsx" specs={["h-8 / h-7 compacta", "border-l-2 accent", "aria-current"]} code={`<ListRow>Normal</ListRow>\n<ListRow selected>Seleccionada</ListRow>`} palette={palette}><div><ListRow>Normal</ListRow><ListRow selected>Seleccionada</ListRow></div></Both>
                    )}
                    {matchComp("Desplegable") && (
                      <Both name="Desplegable" description="Bloque details/summary nativo con chevron animado." fileRef="controls/Disclosure.tsx" specs={["border --c-border", "radius-md", "motion-reduce"]} code={`<Disclosure summary="Más opciones">\n  <p>Contenido oculto por defecto.</p>\n</Disclosure>`} palette={palette}><Disclosure summary="Más opciones"><p className="text-[length:var(--text-ui-size)]">Contenido oculto por defecto.</p></Disclosure></Both>
                    )}
                    {matchComp("Sección de ajustes") && (
                      <Both name="Sección de ajustes" description="Agrupa controles de configuración con título y descripción." fileRef="controls/SettingsSection.tsx" specs={["border-b --c-border", "last:border-b-0"]} code={`<SettingsSection title="Ligas" description="Cómo se muestran las ligas web.">\n  <Switch label="Obtener vista previa" checked={on} onChange={setOn} />\n</SettingsSection>`} palette={palette}><SettingsSection title="Ligas" description="Cómo se muestran las ligas web."><Switch label="Obtener vista previa" checked={on} onChange={setOn} /></SettingsSection></Both>
                    )}
                    {matchComp("Región desplazable") && (
                      <Both name="Región desplazable" description="Desplazamiento horizontal propio con desvanecimiento si desborda." fileRef="controls/ScrollRegion.tsx" specs={["ResizeObserver", "role=region", "fade canvas"]} code={`<ScrollRegion label="Tabla ancha">\n  <div className="flex w-max gap-2">{/* columnas */}</div>\n</ScrollRegion>`} palette={palette}><ScrollRegion label="Tabla ancha de ejemplo"><div className="flex w-max gap-2">{Array.from({ length: 12 }, (_, i) => <Card key={i}>{sample(`Columna ${i + 1}`)}</Card>)}</div></ScrollRegion></Both>
                    )}
                    {matchComp("Vista y sección") && (
                      <Both name="Vista y sección" description="Marco estándar de vistas secundarias (ajustes, papelera, respaldo)." fileRef="controls/ViewLayout.tsx" specs={["max 960 px", "radius-lg", "border --c-border"]} code={`<ViewLayout title="Tareas" description="Vista de ejemplo." actions={<Button size="sm">Nueva</Button>}>\n  <ViewSection title="Hoy" hint="2 pendientes">\n    <ListRow>Repasar redes</ListRow>\n  </ViewSection>\n</ViewLayout>`} palette={palette}><ViewLayout title="Tareas" description="Vista de ejemplo." actions={<Button size="sm">Nueva</Button>} className="!p-0"><ViewSection title="Hoy" hint="2 pendientes"><ListRow>Repasar redes</ListRow></ViewSection></ViewLayout></Both>
                    )}
                  </div>
                )}

                {showCat("status") && (
                  <div className="mb-10">
                    <SubSectionHeader
                      eyebrow="9 piezas"
                      title="Estado y realimentación"
                      description="Etiquetas semánticas, barras e indicadores de progreso, esqueletos, alertas persistentes, estados vacíos e ilustraciones."
                    />
                    {matchComp("Etiqueta") && (
                      <Both name="Etiqueta" description="Chip semántico con quitar opcional y ChipList con desbordamiento +N." fileRef="controls/Chip.tsx" specs={["h-5 (20 px)", "sin borde", "5 tonos semánticos"]} code={`<Chip tone="info">Info</Chip>\n<Chip tone="success" onRemove={onRemove} removeLabel="Quitar">Éxito</Chip>\n<ChipList chips={chips} max={1} moreLabel={(n) => "+" + n} />`} palette={palette}><div className="flex flex-wrap gap-2"><Chip>Neutra</Chip><Chip tone="info">Info</Chip><Chip tone="success" onRemove={() => {}} removeLabel="Quitar éxito">Éxito</Chip><ChipList chips={[{ id: "1", label: "Uno" }, { id: "2", label: "Dos" }, { id: "3", label: "Tres" }]} max={1} moreLabel={(n) => `+${n}`} /></div></Both>
                    )}
                    {matchComp("Progreso") && (
                      <Both name="Progreso" description="Barra determinada o indeterminada con role='progressbar'." fileRef="controls/Card.tsx" specs={["h-2 rounded-full", "bg --c-accent"]} code={`<Progress label="Progreso conocido" value={40} />\n<Progress label="Progreso sin valor" />`} palette={palette}><div className="flex flex-col gap-2"><Progress label="Progreso conocido" value={40} /><Progress label="Progreso sin valor" /></div></Both>
                    )}
                    {matchComp("Indicador de progreso") && (
                      <Both name="Indicador de progreso" description="Porcentaje tabular y botón Cancelar; retardo de 300 ms por defecto." fileRef="controls/ProgressIndicator.tsx" specs={["PROGRESS_DELAY_MS=300", "tabular-nums"]} code={`<ProgressIndicator label="Exportando" done={3} total={10} cancelLabel="Cancelar" onCancel={onCancel} />`} palette={palette}><div className="flex flex-col gap-2"><ProgressIndicator label="Exportando" done={3} total={10} cancelLabel="Cancelar" onCancel={() => {}} delayMs={0} /><ProgressIndicator label="Preparando" done={0} total={0} cancelLabel="Cancelar" delayMs={0} /></div></Both>
                    )}
                    {matchComp("Esqueleto") && (
                      <Both name="Esqueleto" description="Reserva el espacio de carga; estático con reducir movimiento." fileRef="controls/Skeleton.tsx" specs={["bg --c-raised", "motion-reduce"]} code={`<Skeleton height={20} width={160} />`} palette={palette}><Skeleton height={20} width={160} /></Both>
                    )}
                    {matchComp("Aviso en línea") && (
                      <Both name="Aviso en línea" description="Aviso persistente con ícono + texto + acción y cierre manual opcional." fileRef="controls/InlineAlert.tsx" specs={["role alert/status", "4 tonos", "sin borde"]} code={`<InlineAlert tone="error" title="No se pudo respaldar" action={{ label: "Reintentar", onClick: retry }}>\n  El token no es válido.\n</InlineAlert>`} palette={palette}><div className="flex flex-col gap-2"><InlineAlert tone="info">Solo lectura</InlineAlert><InlineAlert tone="error" title="No se pudo respaldar" action={{ label: "Reintentar", onClick: () => {} }}>El token no es válido.</InlineAlert></div></Both>
                    )}
                    {matchComp("Estado vacío") && (
                      <Both name="Estado vacío" description="Ícono, título, ayuda breve y acción resolutiva." fileRef="controls/EmptyState.tsx" specs={["role=status", "centrado", "max 360 px"]} code={`<EmptyState title="Sin resultados" description="Prueba con otra búsqueda." action={<Button>Limpiar</Button>} />`} palette={palette}><EmptyState title="Sin resultados" description="Prueba con otra búsqueda." action={<Button>Limpiar búsqueda</Button>} /></Both>
                    )}
                    {matchComp("Ilustraciones") && (
                      <Both name="Ilustraciones" description="6 ilustraciones vectoriales propias que heredan currentColor." fileRef="Illustration.tsx" specs={["viewBox 96×96", "strokeWidth 1.5"]} code={`<Illustration name="pages" size={64} />`} palette={palette}><div className="flex flex-wrap gap-4 text-[var(--c-text-muted)]">{(Object.keys(ILLUSTRATIONS) as IllustrationName[]).map((n) => <Illustration key={n} name={n} size={64} />)}</div></Both>
                    )}
                  </div>
                )}

                {showCat("overlays") && (
                  <div>
                    <SubSectionHeader
                      eyebrow="12 piezas"
                      title="Superficies emergentes y modales"
                      description="Menús, popovers, tooltips, diálogos modales, confirmaciones destructivas, paneles laterales, cajones, ventana de alerta, marco ampliable y visor de imágenes."
                    />
                    {matchComp("Menú") && (
                      <Both name="Menú" description="Menú no modal sobre paneles y modales con teclado completo." fileRef="controls/Menu.tsx" specs={["z dialog+10", "border --c-border", "elevation-3"]} code={`<Menu label="Más acciones" items={[{ label: "Renombrar", icon: "edit", onSelect }, { label: "Eliminar", icon: "delete", danger: true, onSelect }]} />`} palette={palette}><Menu label="Más acciones" items={[{ label: "Renombrar", icon: "edit", onSelect: () => {} }, { label: "Eliminar", icon: "delete", onSelect: () => {}, danger: true }]} /></Both>
                    )}
                    {matchComp("Menú con opciones") && (
                      <Both name="Menú con opciones" description="Variante con elementos marcables, atajos/hints y separadores." fileRef="controls/Menu.tsx" specs={["menuitemradio", "hint a la derecha"]} code={`<Menu label="Archivo" icon="collapse" items={[{ label: "main.py", hint: "Python", checked: true, onSelect }, "separator", { label: "Dividir", disabled: true, onSelect }]} />`} palette={palette}><Menu label="Archivo" icon="collapse" items={[{ label: "Independiente", checked: false, onSelect: () => {} }, "separator", { label: "main.py", hint: "Python · 3 fragmentos", checked: true, onSelect: () => {} }, { label: "util.js", hint: "JavaScript · 1 fragmento", checked: false, onSelect: () => {} }, "separator", { label: "Dividir en el cursor", disabled: true, onSelect: () => {} }]} /></Both>
                    )}
                    {matchComp("Menú contextual") && (
                      <Both name="Menú contextual" description="Clic derecho o tecla Menú/Mayús+F10; comparte fila con Menu." fileRef="controls/ContextMenu.tsx" specs={["z --z-menu", "elevation-3", "border --c-border"]} code={`<ContextMenu items={[{ label: "Copiar", icon: "edit", onSelect }, "separator", { label: "Eliminar", icon: "delete", danger: true, onSelect }]}>\n  <div>Clic derecho aquí</div>\n</ContextMenu>`} palette={palette}><ContextMenu items={[{ label: "Copiar", icon: "edit", onSelect: () => {} }, "separator", { label: "Eliminar", icon: "delete", onSelect: () => {}, danger: true }]}><div className="rounded-[var(--radius-md)] border border-dashed border-[var(--c-border)] p-4">Clic derecho aquí</div></ContextMenu></Both>
                    )}
                    {matchComp("Popover") && (
                      <Both name="Popover" description="Emergente anclado con detección de colisiones y devolución de foco." fileRef="controls/Popover.tsx" specs={["z dialog+5", "max 360 px", "elevation-3"]} code={`<Popover trigger={<Button>Abrir popover</Button>}>\n  <p>Contenido del popover</p>\n</Popover>`} palette={palette}><Popover trigger={<Button>Abrir popover</Button>}><p>Contenido del popover</p></Popover></Both>
                    )}
                    {matchComp("Tooltip") && (
                      <Both name="Tooltip" description="Descripción breve (500 ms con ratón, inmediata con teclado)." fileRef="controls/Tooltip.tsx" specs={["z dialog+8", "bg --c-text"]} code={`<Tooltip label="Ayuda breve">\n  <Button>Pasa el cursor</Button>\n</Tooltip>`} palette={palette}><Tooltip label="Ayuda breve"><Button>Pasa el cursor</Button></Tooltip></Both>
                    )}
                    {matchComp("Modal") && (
                      <Both name="Modal" description="Foco atrapado y devuelto, dirty guard, tamaños s/m/l y pie fijo." fileRef="controls/Dialog.tsx" specs={["400/520/720 px", "z --z-dialog", "elevation-4"]} code={`<Dialog open={open} onOpenChange={setOpen} title="Crear tarea" footer={<Button variant="primary">Guardar</Button>}>\n  <TextField label="Título" value={title} onChange={setTitle} />\n</Dialog>`} palette={palette}><ModalDemo /></Both>
                    )}
                    {matchComp("Confirmación destructiva") && (
                      <Both name="Confirmación destructiva" description="Foco inicial en botón seguro, velo no cerrable y acción de peligro." fileRef="controls/ConfirmDialog.tsx" specs={["400 px", "AlertDialog", "elevation-4"]} code={`<ConfirmDialog open={open} onOpenChange={setOpen} title="¿Eliminar?" description="No se puede deshacer." confirmLabel="Eliminar" cancelLabel="Cancelar" onConfirm={onConfirm} />`} palette={palette}><p className="text-[length:var(--text-ui-size)]">Se abre desde «Abrir confirmación» del modal.</p></Both>
                    )}
                    {matchComp("Panel lateral") && (
                      <Both name="Panel lateral" description="Panel NO modal; en ≥ 1 280 px desplaza la columna de lectura." fileRef="controls/SidePanel.tsx" specs={["380 px", "border-l --c-border", "elevation-3"]} code={`<SidePanel open={open} onClose={() => setOpen(false)} title="Detalle">\n  <p>Contenido del panel.</p>\n</SidePanel>`} palette={palette}><p className="text-[length:var(--text-ui-size)]">Se abre desde «Abrir panel» del modal.</p></Both>
                    )}
                    {matchComp("Cajón") && (
                      <Both name="Cajón" description="Panel deslizable desde la derecha; modal por defecto o no modal." fileRef="controls/Drawer.tsx" specs={["380/560 px", "border-l + border-b", "elevation-4"]} code={`<Drawer open={open} onOpenChange={setOpen} title="Propiedades">\n  <p>Contenido del cajón.</p>\n</Drawer>`} palette={palette}><p className="text-[length:var(--text-ui-size)]">Se abre desde «Abrir cajón» del modal.</p></Both>
                    )}
                    {matchComp("Vista a pantalla completa") && (
                      <Both name="Vista a pantalla completa" description="Editor modal a ventana completa; aísla atajos globales." fileRef="controls/FullScreenDialog.tsx" specs={["z --z-dialog", "bg --c-canvas", "Escape controlable"]} code={`<FullScreenDialog open={open} onOpenChange={setOpen} title="Vista de ejemplo">\n  <p>Contenido a pantalla completa.</p>\n</FullScreenDialog>`} palette={palette}><FullScreenDemo /></Both>
                    )}
                    {matchComp("Ventana de alerta") && (
                      <Both name="Ventana de alerta" description="Superficie independiente alertdialog con Escape, título, detalle, aviso opcional y acciones." fileRef="controls/AlertWindow.tsx" specs={["role=alertdialog", "useId accesible", "Escape cierra"]} code={`<AlertWindow\n  title="Recordatorio"\n  description="Hoy, 09:00"\n  actions={<Button onClick={onDone}>Hecho</Button>}\n/>`} palette={palette}><AlertWindow headingAs="p" className="!h-auto rounded-[var(--radius-md)] border border-[var(--c-border)]" title="Recordatorio de ejemplo" description="Hoy, 09:00" actions={<><Button size="sm">Abrir</Button><Button size="sm" variant="primary">Hecho</Button></>} /></Both>
                    )}
                    {matchComp("Marco ampliable") && (
                      <Both name="Marco ampliable" description="Contenedor que se amplía en fixed sin desmontar su contenido, con trampa de foco, inert y Escape." fileRef="controls/ExpandableFrame.tsx" specs={["role group/dialog", "sin desmontar", "z --z-sidebar-overlay"]} code={`<ExpandableFrame expanded={expanded} onExpandedChange={setExpanded} label="Lienzo" expandedLabel="Vista ampliada">\n  {children}\n</ExpandableFrame>`} palette={palette}><ExpandableDemo /></Both>
                    )}
                  </div>
                )}
              </section>

              <UiKitApiReferenceSection />
            </div>
          )}
        </main>

        <aside aria-label="En esta página" className="hidden 2xl:block 2xl:w-64 2xl:shrink-0">
          <div className="sticky top-28 flex max-h-[calc(100vh-8rem)] flex-col gap-5 overflow-y-auto border-l border-[var(--c-border)] pl-4">
            <div>
              <p className="mb-2 text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                En esta página
              </p>
              <ul className="flex flex-col gap-1">
                {visibleToc.map((item) => {
                  const active = activeAnchor === item.id;
                  return (
                    <li key={item.id}>
                      <a
                        href={`#${item.id}`}
                        onClick={() => setActiveAnchor(item.id)}
                        className={cx(
                          "-ml-4 block border-l-2 py-0.5 pl-3.5 text-[length:var(--text-note-size)] transition-colors duration-[var(--motion-fast)]",
                          active
                            ? "border-[var(--c-accent)] font-semibold text-[var(--c-accent)]"
                            : "border-transparent text-[var(--c-text-muted)] hover:border-[var(--c-border-control)] hover:text-[var(--c-text)]",
                        )}
                      >
                        {item.label}
                      </a>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="flex flex-col gap-1.5 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-3 shadow-[var(--elevation-1)]">
              <p className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                Estado activo
              </p>
              <dl className="grid grid-cols-2 gap-y-1 text-[length:var(--text-label-size)]">
                <dt className="text-[var(--c-text-muted)]">Tema</dt>
                <dd className="text-right font-semibold text-[var(--c-text)]">{globalTheme === "light" ? "Claro" : "Oscuro"}</dd>
                <dt className="text-[var(--c-text-muted)]">Paleta</dt>
                <dd className="text-right font-semibold text-[var(--c-text)]">{palette ?? "Base"}</dd>
                <dt className="text-[var(--c-text-muted)]">Densidad</dt>
                <dd className="text-right font-semibold text-[var(--c-text)]">{density === "compact" ? "Compacta" : "Cómoda"}</dd>
                <dt className="text-[var(--c-text-muted)]">Fuente</dt>
                <dd className="text-right font-semibold uppercase text-[var(--c-text)]">{contentFont}</dd>
              </dl>
            </div>

            <div className="flex flex-col gap-1.5 border-t border-[var(--c-border)] pt-3">
              <p className="flex items-center gap-1 text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                <Icon name="note" size={14} />
                <span>Documentos</span>
              </p>
              <CopyPill text="docs/design/design-tokens.md" display="design-tokens.md" />
              <CopyPill text="docs/design/style-guide.md" display="style-guide.md" />
              <CopyPill text="docs/design/ui-kit.md" display="ui-kit.md" />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
