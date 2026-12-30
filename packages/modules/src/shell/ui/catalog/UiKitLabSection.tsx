import { useEffect, useRef, useState } from "react";
import {
  ActionBar,
  Button,
  Card,
  Checkbox,
  Chip,
  ChoiceMenu,
  ColorInput,
  FilePicker,
  Icon,
  InlineAlert,
  Input,
  PlainButton,
  Radio,
  Segmented,
  Select,
  Slider,
  Switch,
  Tabs,
  TextArea,
  TextField,
  ViewSection,
  colors,
  cx,
  type ButtonVariant,
  type IconName,
  type PaletteId,
} from "@vnote/shared/design";
import {
  Both,
  CopyPill,
  SectionHeader,
  SpecTable,
  SpecTd,
  SpecTh,
  SubSectionHeader,
  Surface,
} from "./CatalogPrimitives";

function safeCopy(text: string) {
  try {
    void navigator.clipboard?.writeText(text)?.catch(() => {});
  } catch {
    /* Entorno sin portapapeles */
  }
}

const KIT_STATS: { label: string; value: string; note: string; icon: IconName }[] = [
  { label: "Categorías", value: "5", note: "Acciones, formularios, navegación, estado, emergentes", icon: "grid" },
  { label: "Controles de diseño", value: "49", note: "Piezas públicas en @vnote/shared/design", icon: "board" },
  { label: "Estados cubiertos", value: "7", note: "Reposo, hover, activo, deshabilitado, error, carga, vacío", icon: "check" },
  { label: "Temas por pieza", value: "2 + 10", note: "Claro, oscuro y 10 paletas activables en vivo", icon: "palette" },
];

const QUICK_DECISIONS = [
  { need: "Acción principal o secundaria", comp: "Button", file: "controls/Button.tsx" },
  { need: "Acción solo con ícono", comp: "IconButton", file: "controls/IconButton.tsx" },
  { need: "Elegir entre 2–4 opciones", comp: "Segmented", file: "controls/controls.tsx" },
  { need: "Elegir entre muchas opciones", comp: "Select / ChoiceMenu", file: "controls/ChoiceMenu.tsx" },
  { need: "Texto corto o largo con etiqueta", comp: "TextField / TextArea", file: "controls/fields.tsx" },
  { need: "Ajuste inmediato binario", comp: "Switch", file: "controls/controls.tsx" },
  { need: "Confirmación en formulario", comp: "Checkbox", file: "controls/controls.tsx" },
  { need: "Modal de formulario / destructivo", comp: "Dialog / ConfirmDialog", file: "controls/Dialog.tsx" },
  { need: "Panel paralelo no modal / cajón", comp: "SidePanel / Drawer", file: "controls/SidePanel.tsx" },
  { need: "Error persistente / aviso breve", comp: "InlineAlert / ToastViewport", file: "controls/InlineAlert.tsx" },
] as const;

type ApiGroup = "actions" | "forms" | "nav" | "status" | "overlays" | "modules";

interface ApiRow {
  comp: string;
  props: string;
  defaults: string;
  contract: string;
}

const API_DATA: Record<ApiGroup, readonly ApiRow[]> = {
  actions: [
    { comp: "Button", props: "variant, size, loading, disabled, onClick", defaults: 'variant="secondary", size="md"', contract: "Máx. 1 primary por vista; aria-busy en carga; h-8 / h-7" },
    { comp: "PlainButton", props: "className, onClick, aria-*", defaults: 'type="button"', contract: "Base sin estilo visual para muestras y miniaturas" },
    { comp: "IconButton", props: "icon, label (obligatorio), disabled, aria-pressed", defaults: "32×32 px", contract: "Lanza error si label está vacío; envuelto en Tooltip" },
    { comp: "SplitButton", props: "label, menuLabel, items, variant, onClick", defaults: 'size="sm"', contract: "Botón principal + flecha Menu unidos con gap-px" },
    { comp: "ActionBar", props: "children (izq.), end (der.)", defaults: "flex-wrap", contract: "Pie con border-t --c-border y fondo --c-raised" },
    { comp: "FloatingToolbar", props: "x, y, label, role, above, offset", defaults: 'role="toolbar"', contract: "No roba el foco del editor; z --z-menu; --elevation-3" },
  ],
  forms: [
    { comp: "TextField", props: "label, value, onChange, error, type, placeholder, disabled", defaults: 'type="text"', contract: "aria-invalid + aria-describedby + role=alert; border danger" },
    { comp: "TextArea", props: "label, value, onChange, error, placeholder", defaults: "3–12 filas auto", contract: "Mismo contrato de error (border danger + mensaje)" },
    { comp: "Input", props: "inline, bare, aria-label, className", defaults: "inline=false", contract: "inline: celdas; bare: solo envolturas (SpellField, código)" },
    { comp: "AreaInput", props: "bare, rows, aria-label", defaults: "resize-y", contract: "Sin etiqueta propia; exige aria-label" },
    { comp: "Select", props: "label, value, onChange, options, error", defaults: "h-8", contract: "Envuelve Dropdown; error con !border-[var(--c-danger)]" },
    { comp: "ChoiceMenu", props: "label, value, onChange, options, size, combobox", defaults: 'size="md"', contract: "Radix DropdownMenu no modal; flechas + RadioGroup" },
    { comp: "FilePicker", props: "label, onFiles, accept, multiple, directory, size", defaults: "accept=todos", contract: "Limpia input value para permitir re-elegir archivo" },
    { comp: "Checkbox", props: "label, ariaLabel, checked, onChange, disabled", defaults: "18×18 px", contract: "Ícono check (forma + color); 44 px en puntero táctil" },
    { comp: "Radio", props: "name, checked, onChange, disabled, ariaLabel", defaults: "18×18 px", contract: "Punto interior + círculo; 44 px en puntero táctil" },
    { comp: "Switch", props: "label, checked, onChange, disabled, describedBy", defaults: "h-5 w-9", contract: "Radix Switch para ajustes de efecto inmediato" },
    { comp: "Segmented", props: "label, value, onChange, options, compact", defaults: "compact=false", contract: "radiogroup; flechas mueven selección; check en activo" },
    { comp: "Slider", props: "value, onChange, min, max, step, ariaLabel", defaults: "step=1", contract: "Teclado con flechas nativas; accent --c-accent" },
    { comp: "ColorInput", props: "label, value, onChange", defaults: "size-8", contract: "Popover con 16 presets + hex validado de 6 dígitos" },
    { comp: "SwatchGrid", props: "label, value, onChange, items, columns", defaults: "columns=12", contract: "radiogroup en cuadrícula con navegación 4 flechas" },
    { comp: "AccentPicker", props: "value, onChange, allowDefault, colorStyle", defaults: "máx. 64 guardados", contract: "4 paletas de 84 (vivos/pastel/degradados/grises) + propios" },
  ],
  nav: [
    { comp: "Tabs", props: "label, value, onChange, tabs, onEdit", defaults: "horizontal", contract: "Radix Tabs; flechas; F2/doble clic para renombrar" },
    { comp: "Card", props: "children, className", defaults: "p-4", contract: "border --c-border + --c-card + --elevation-2" },
    { comp: "ListRow", props: "children, selected, onClick", defaults: "h-8 (28 compact)", contract: "selected usa border-l-2 --c-accent + aria-current; Enter/Espacio" },
    { comp: "Disclosure", props: "summary, children", defaults: "cerrado", contract: "Nativo details/summary; chevron gira 90°" },
    { comp: "SettingsSection", props: "title, description, children", defaults: "py-4", contract: "section aria-labelledby con divisor inferior" },
    { comp: "ScrollRegion", props: "label, children", defaults: "ResizeObserver", contract: "role=region tabIndex=0; fade al desbordar" },
    { comp: "ViewLayout", props: "title, description, actions, width", defaults: 'width="reading"', contract: "Marco 960 px / wide para vistas secundarias" },
    { comp: "ViewSection", props: "title, hint, actions, flush, children", defaults: "flush=false", contract: "Tarjeta de sección; exportar VIEW_ROW para listas" },
  ],
  status: [
    { comp: "Chip", props: "tone, children, onRemove, removeLabel", defaults: 'tone="neutral"', contract: "5 tonos semánticos; h-5; botón quitar opcional" },
    { comp: "ChipList", props: "chips, max, moreLabel, tone", defaults: "—", contract: "Botón +N abre Popover con chips restantes" },
    { comp: "CountBadge", props: "value", defaults: "tope 99+", contract: "tabular-nums sobre --c-raised" },
    { comp: "Progress", props: "label, value, max", defaults: "max=100", contract: "role=progressbar determinado o indeterminado" },
    { comp: "ProgressIndicator", props: "label, done, total, cancelLabel, onCancel, delayMs", defaults: "delayMs=300", contract: "Porcentaje tabular y Cancelar; evita parpadeos" },
    { comp: "Skeleton", props: "height, width", defaults: "aria-hidden", contract: "animate-pulse motion-reduce:animate-none" },
    { comp: "InlineAlert", props: "tone, title, children, action, onDismiss", defaults: "persistente", contract: "role=alert (error/warning) o status; nunca auto-cierra" },
    { comp: "EmptyState", props: "icon, title, description, action", defaults: "role=status", contract: "Centrado, máx. 360 px; ícono + guía + acción" },
    { comp: "ToastViewport", props: "store", defaults: "z --z-toast", contract: "Abajo al centro; pointer-events-none; Escape cierra" },
  ],
  overlays: [
    { comp: "Menu", props: "label, items, icon, triggerClassName", defaults: 'icon="more"', contract: "No modal; flechas, búsqueda por letra; z dialog+10" },
    { comp: "ContextMenu", props: "items, children", defaults: "z --z-menu", contract: "Clic derecho, Menú o Mayús+F10" },
    { comp: "Popover", props: "trigger, children, align, open, wide", defaults: 'align="start"', contract: "Colisiones, Escape, devuelve foco; z dialog+5" },
    { comp: "Tooltip", props: "label, children", defaults: "delay 500 ms", contract: "Inmediato por teclado; oculto en arrastre; z dialog+8" },
    { comp: "Dialog", props: "open, onOpenChange, title, description, footer, size, dirty, tall", defaults: 'size="m" (520)', contract: "Foco atrapado y devuelto; dirty abre ConfirmDialog" },
    { comp: "ConfirmDialog", props: "open, title, description, confirmLabel, cancelLabel, onConfirm, tone", defaults: 'tone="danger"', contract: "Foco inicial en Cancelar; velo NO cierra" },
    { comp: "Drawer", props: "open, onOpenChange, title, size, modal, keepOpenOn", defaults: 'size="l", modal=true', contract: "Entra/sale desde derecha; respeta data-handles-escape" },
    { comp: "SidePanel", props: "open, onClose, title, closeLabel, restoreFocus", defaults: "380 px", contract: "NO modal; desplaza #contenido en ≥ 1 280 px" },
    { comp: "FullScreenDialog", props: "open, onOpenChange, title, children", defaults: "100 % ventana", contract: "Aísla atajos globales (stopPropagation)" },
    { comp: "Lightbox", props: "open, onOpenChange, items, index", defaults: "zoom 1×–8×", contract: "Arrastre, flechas, +/-/0, Escape o clic en fondo" },
    { comp: "AlertWindow", props: "title, description, alert, actions, onClose, headingAs", defaults: 'headingAs="h1"', contract: "role=alertdialog con useId y cierre con Escape" },
    { comp: "ExpandableFrame", props: "expanded, onExpandedChange, label, expandedLabel, height", defaults: "inline / fixed", contract: "Amplía sin desmontar; inert, bloqueo de scroll y foco atrapado" },
  ],
  modules: [
    { comp: "DateInput", props: "value, onChange, mode, size", defaults: "editor/page/ui", contract: "Fecha nativa + Popover mensual + ChoiceMenu hora" },
    { comp: "SpellField", props: "Input/AreaInput bare + capa espejo", defaults: "spellcheck/ui", contract: "Subrayados ortográficos + menú contextual Ctrl+." },
    { comp: "CommandPalette", props: "cmdk + SCRIM + chips de filtro", defaults: "palette/ui", contract: "Ítem activo con border-l-2 --c-accent" },
    { comp: "AppShell", props: "sidebar, header, main#contenido, overlay", defaults: "settings/ui", contract: "240 px sidebar, 44 px header, 960 px lectura" },
  ],
};

/** Resumen de cobertura y matriz rápida de decisión de componentes. */
export function UiKitOverviewCard() {
  return (
    <div className="mb-12 flex flex-col gap-7">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {KIT_STATS.map((s) => (
          <Card key={s.label} className="flex flex-col gap-1.5 p-4 shadow-[var(--elevation-1)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                {s.label}
              </span>
              <span className="text-[var(--c-accent)]">
                <Icon name={s.icon} size={16} />
              </span>
            </div>
            <span className="text-[length:var(--text-h2-size)] font-bold tabular-nums text-[var(--c-text)]">
              {s.value}
            </span>
            <span className="text-[length:var(--text-note-size)] leading-snug text-[var(--c-text-muted)]">{s.note}</span>
          </Card>
        ))}
      </div>

      <div>
        <SubSectionHeader
          eyebrow="Selección rápida"
          title="Guía rápida: ¿qué componente necesito?"
          description="Elige la pieza estándar correcta antes de crear cualquier interfaz nueva."
        />
        <SpecTable>
          <thead>
            <tr>
              <SpecTh>Necesidad</SpecTh>
              <SpecTh>Componente</SpecTh>
              <SpecTh>Importación / archivo</SpecTh>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--c-border)]">
            {QUICK_DECISIONS.map((d) => (
              <tr key={d.need} className="hover:bg-[var(--c-raised)]">
                <SpecTd className="text-[var(--c-text)]">{d.need}</SpecTd>
                <SpecTd>
                  <code className="font-[family-name:var(--font-mono)] font-semibold text-[var(--c-accent)]">
                    {d.comp}
                  </code>
                </SpecTd>
                <SpecTd>
                  <CopyPill text={d.file} />
                </SpecTd>
              </tr>
            ))}
          </tbody>
        </SpecTable>
      </div>
    </div>
  );
}

/** Playground interactivo estilo MUI Docs para probar props de Button en vivo y copiar su JSX. */
export function ButtonPlayground({ palette }: { palette: PaletteId | null }) {
  const [variant, setVariant] = useState<ButtonVariant>("primary");
  const [size, setSize] = useState<"md" | "sm">("md");
  const [loading, setLoading] = useState(false);
  const [disabled, setDisabled] = useState(false);
  const [label, setLabel] = useState("Guardar cambios");
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  const propParts = [
    variant !== "secondary" ? `variant="${variant}"` : null,
    size !== "md" ? `size="${size}"` : null,
    loading ? "loading" : null,
    disabled ? "disabled" : null,
  ].filter(Boolean);

  const jsx = `<Button${propParts.length ? ` ${propParts.join(" ")}` : ""}>${label || "Acción"}</Button>`;

  const handleCopy = () => {
    safeCopy(jsx);
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1400);
  };

  return (
    <section aria-label="Playground interactivo" className="mb-14">
      <SectionHeader
        id="playground"
        eyebrow="C.0 · Playground interactivo"
        title="Playground de Button"
        description="Ajusta las propiedades en vivo para inspeccionar el resultado en tema claro y oscuro y copiar el JSX exacto."
      />

      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] shadow-[var(--elevation-1)]">
        <div className="grid divide-y divide-[var(--c-border)] lg:grid-cols-12 lg:divide-x lg:divide-y-0">
          <div className="flex flex-col lg:col-span-6">
            <div className="border-b border-[var(--c-border)] bg-[var(--c-sidebar)] px-4 py-2 text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
              Vista en vivo (Claro / Oscuro)
            </div>
            <div className="grid flex-1 divide-y divide-[var(--c-border)] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
              {(["light", "dark"] as const).map((t) => (
                <Surface key={t} theme={t} framed={false} {...(palette ? { palette } : {})}>
                  <div className="flex min-h-36 items-center justify-center">
                    <Button variant={variant} size={size} loading={loading} disabled={disabled}>
                      {label || "Acción"}
                    </Button>
                  </div>
                </Surface>
              ))}
            </div>
          </div>

          <div className="flex flex-col bg-[var(--c-sidebar)] lg:col-span-6">
            <div className="border-b border-[var(--c-border)] px-4 py-2 text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
              Propiedades
            </div>
            <div className="flex flex-col gap-4 p-4">
              <div className="flex flex-col gap-1.5">
                <span className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] font-semibold text-[var(--c-text-muted)]">
                  variant
                </span>
                <Segmented
                  compact
                  label="Variante de botón"
                  value={variant}
                  onChange={(v) => setVariant(v as ButtonVariant)}
                  options={[
                    { value: "primary", label: "primary" },
                    { value: "secondary", label: "secondary" },
                    { value: "ghost", label: "ghost" },
                    { value: "danger", label: "danger" },
                  ]}
                />
              </div>

              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex flex-col gap-1.5">
                  <span className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] font-semibold text-[var(--c-text-muted)]">
                    size
                  </span>
                  <Segmented
                    compact
                    label="Tamaño de botón"
                    value={size}
                    onChange={(v) => setSize(v as "md" | "sm")}
                    options={[
                      { value: "md", label: "md" },
                      { value: "sm", label: "sm" },
                    ]}
                  />
                </div>

                <div className="flex flex-col gap-2">
                  <Switch label="loading" checked={loading} onChange={setLoading} />
                  <Switch label="disabled" checked={disabled} onChange={setDisabled} />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] font-semibold text-[var(--c-text-muted)]">
                  children
                </span>
                <Input
                  aria-label="Texto del botón"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="Texto visible…"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="border-t border-[var(--c-border)] bg-[var(--c-raised)]">
          <div className="flex items-center justify-between border-b border-[var(--c-border)] px-4 py-1.5 text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
            <span>Código generado</span>
            <span className="font-[family-name:var(--font-mono)]">@vnote/shared/design</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <code className="min-w-0 flex-1 overflow-x-auto font-[family-name:var(--font-mono)] text-[length:var(--text-note-size)] text-[var(--c-text)]">
              {jsx}
            </code>
            <PlainButton
              onClick={handleCopy}
              aria-label={copied ? "JSX copiado" : "Copiar JSX del playground"}
              className={cx(
                "inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-base)] border px-2.5 py-1 text-[length:var(--text-label-size)] font-medium transition-colors duration-[var(--motion-fast)]",
                copied
                  ? "border-[var(--c-success)] bg-[var(--chip-success-bg)] text-[var(--chip-success-fg)]"
                  : "border-[var(--c-border)] bg-[var(--c-card)] text-[var(--c-text)] hover:bg-[var(--c-canvas)]",
              )}
            >
              <Icon name={copied ? "check" : "copy"} size={14} />
              <span>{copied ? "Copiado" : "Copiar JSX"}</span>
            </PlainButton>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Matriz de estados de formularios y formulario interactivo de prueba con validación real. */
export function FormsLabSection({ palette }: { palette: PaletteId | null }) {
  const [title, setTitle] = useState("Arquitectura de sistemas");
  const [category, setCategory] = useState("estudio");
  const [notes, setNotes] = useState("Resumen de apuntes con bloques, tablas y diagramas.");
  const [reminder, setReminder] = useState(true);
  const [accent, setAccent] = useState(colors.accent.light);
  const [priority, setPriority] = useState("media");
  const [level, setLevel] = useState(60);
  const [agree, setAgree] = useState(true);
  const [submitted, setSubmitted] = useState(false);

  const titleError = submitted && title.trim().length < 3 ? "Escribe al menos 3 caracteres." : undefined;

  return (
    <section aria-label="Laboratorio de formularios" className="mb-14">
      <SectionHeader
        id="formularios"
        eyebrow="C.1 · Matriz y validación de formularios"
        title="Laboratorio de formularios"
        description="Comparativa de todos los estados de formulario en claro y oscuro más un formulario interactivo que simula un diálogo real de creación con validación y ActionBar."
      />

      <Both
        name="Matriz de estados de campos de texto"
        description="Reposo, placeholder, deshabilitado, error con border-[var(--c-danger)] en TextField y Select, y edición en celda inline."
        fileRef="packages/shared/src/design/controls/fields.tsx"
        specs={["h-8 (32 px)", "border-control 1 px", "radius-md (6 px)", "hover:border-text-muted"]}
        code={`<TextField label="Reposo" value={value} onChange={setValue} />\n<TextField label="Con error" value="x" onChange={() => {}} error="Este campo es obligatorio" />\n<Select label="Tipo" value="a" onChange={() => {}} error="Elige otra opción" options={options} />`}
        palette={palette}
      >
        <div className="flex flex-col gap-3">
          <TextField label="Reposo con valor" value="Valor escrito" onChange={() => {}} />
          <TextField label="Con placeholder" value="" onChange={() => {}} placeholder="Escribe un título…" />
          <TextField label="Deshabilitado" value="Solo lectura" onChange={() => {}} disabled />
          <TextField label="Con error (border)" value="x" onChange={() => {}} error="Este campo es obligatorio" />
          <Select
            label="Select con error (border)"
            value="a"
            onChange={() => {}}
            error="Elige otra opción"
            options={[
              { value: "a", label: "Opción inválida" },
              { value: "b", label: "Opción válida" },
            ]}
          />
          <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] px-2 py-1">
            <span className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">Inline:</span>
            <Input inline aria-label="Edición en celda" value="Clic para editar celda" onChange={() => {}} />
          </div>
        </div>
      </Both>

      <Both
        name="Controles de selección y ajuste"
        description="ChoiceMenu (md/sm), Checkbox, Radio, Switch, Segmented, Slider, ColorInput y FilePicker."
        fileRef="controls.tsx · ChoiceMenu.tsx · fields.tsx"
        specs={["teclado completo", "forma + color", "táctil 44 px"]}
        code={`<ChoiceMenu label="Orden" value={sort} onChange={setSort} options={options} />\n<Checkbox label="Opción marcada" checked={on} onChange={setOn} />\n<Switch label="Notificar" checked={on} onChange={setOn} />\n<Segmented label="Densidad" value={density} onChange={setDensity} options={densities} />`}
        palette={palette}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <ChoiceMenu
              label="Orden"
              value="fecha"
              onChange={() => {}}
              options={[
                { value: "nombre", label: "Por nombre" },
                { value: "fecha", label: "Por fecha" },
              ]}
            />
            <ChoiceMenu
              size="sm"
              label="Compacto"
              value="fecha"
              onChange={() => {}}
              options={[
                { value: "nombre", label: "Nombre" },
                { value: "fecha", label: "Fecha" },
              ]}
            />
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Checkbox label="Opción marcada" checked onChange={() => {}} />
            <Checkbox label="Deshabilitada" checked={false} disabled onChange={() => {}} />
            <Switch label="Notificar" checked onChange={() => {}} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented
              label="Densidad demo"
              value="comoda"
              onChange={() => {}}
              options={[
                { value: "comoda", label: "Cómoda" },
                { value: "compacta", label: "Compacta" },
              ]}
            />
            <ColorInput label="Color demo" value={colors.accent.light} onChange={() => {}} />
            <FilePicker label="Adjuntar" size="sm" onFiles={() => {}} />
          </div>
        </div>
      </Both>

      <ViewSection
        title="Formulario interactivo realista"
        hint="Simula la composición de un diálogo de creación con cuerpo + ActionBar al pie y validación en vivo"
        actions={<Chip tone="info">Interactivo</Chip>}
        flush
      >
        <div className="flex flex-col gap-4 p-5">
          <div className="grid gap-4 md:grid-cols-2">
            <TextField
              label="Título de la nota"
              value={title}
              onChange={setTitle}
              placeholder="Ej. Algoritmos de grafos"
              {...(titleError ? { error: titleError } : {})}
            />
            <Select
              label="Categoría"
              value={category}
              onChange={setCategory}
              options={[
                { value: "estudio", label: "Apuntes de estudio" },
                { value: "proyecto", label: "Proyecto técnico" },
                { value: "referencia", label: "Referencia rápida" },
              ]}
            />
          </div>

          <TextArea
            label="Descripción"
            value={notes}
            onChange={setNotes}
            placeholder="Anota el alcance o los objetivos…"
          />

          <div className="grid gap-4 md:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <span className="text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text)]">Prioridad</span>
              <Segmented
                compact
                label="Prioridad de la nota"
                value={priority}
                onChange={setPriority}
                options={[
                  { value: "baja", label: "Baja" },
                  { value: "media", label: "Media" },
                  { value: "alta", label: "Alta" },
                ]}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text)]">
                Avance estimado ({level}%)
              </span>
              <Slider ariaLabel="Avance estimado" min={0} max={100} value={level} onChange={setLevel} />
            </div>

            <div className="flex items-center gap-3">
              <ColorInput label="Color de acento de prueba" value={accent} onChange={setAccent} />
              <div className="min-w-0">
                <p className="text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text)]">Acento</p>
                <code className="font-[family-name:var(--font-mono)] text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                  {accent}
                </code>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-1">
            <Switch label="Activar recordatorio" checked={reminder} onChange={setReminder} />
            <Checkbox label="Incluir en respaldo" checked={agree} onChange={setAgree} />
            <span className="inline-flex items-center gap-2 text-[length:var(--text-ui-small-size)] text-[var(--c-text)]">
              <Radio name="lab-mode" checked={category === "estudio"} onChange={() => setCategory("estudio")} ariaLabel="Modo estudio" />
              Estudio
            </span>
            <span className="inline-flex items-center gap-2 text-[length:var(--text-ui-small-size)] text-[var(--c-text)]">
              <Radio name="lab-mode" checked={category !== "estudio"} onChange={() => setCategory("proyecto")} ariaLabel="Modo proyecto" />
              Proyecto
            </span>
          </div>

          {submitted && !titleError && (
            <InlineAlert tone="success" title="Formulario válido" onDismiss={() => setSubmitted(false)}>
              Guardado simulado: «{title}» ({category}, prioridad {priority}).
            </InlineAlert>
          )}
        </div>
        <ActionBar
          end={
            <>
              <Button
                variant="ghost"
                onClick={() => {
                  setTitle("");
                  setSubmitted(false);
                }}
              >
                Vaciar título (ver error)
              </Button>
              <Button variant="primary" onClick={() => setSubmitted(true)}>
                Validar y guardar
              </Button>
            </>
          }
        >
          <span className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
            {titleError ? "Corrige el error antes de continuar." : "Listo para enviar."}
          </span>
        </ActionBar>
      </ViewSection>
    </section>
  );
}

/** Referencia tabular de API, Props, valores por defecto y contratos ARIA/teclado estilo MUI Docs. */
export function UiKitApiReferenceSection() {
  const [group, setGroup] = useState<ApiGroup>("actions");
  const rows = API_DATA[group];

  return (
    <section aria-label="Referencia de API" className="mb-14">
      <SectionHeader
        id="api-uikit"
        eyebrow="C.4 · Referencia técnica"
        title="Referencia de API y contratos"
        description="Props principales, valores por defecto y contrato de accesibilidad/teclado para cada pieza pública del UI Kit y los controles especializados de módulos."
      />

      <div className="mb-4">
        <Tabs
          label="Categoría de API"
          value={group}
          onChange={(v) => setGroup(v as ApiGroup)}
          tabs={[
            { value: "actions", label: "Acciones (6)" },
            { value: "forms", label: "Formularios (15)" },
            { value: "nav", label: "Navegación (8)" },
            { value: "status", label: "Estado (9)" },
            { value: "overlays", label: "Emergentes (12)" },
            { value: "modules", label: "Módulos (4)" },
          ]}
        />
      </div>

      <SpecTable>
        <thead>
          <tr>
            <SpecTh>Componente</SpecTh>
            <SpecTh>Props clave</SpecTh>
            <SpecTh>Por defecto</SpecTh>
            <SpecTh>Contrato ARIA / Teclado</SpecTh>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--c-border)]">
          {rows.map((r) => (
            <tr key={r.comp} className="hover:bg-[var(--c-raised)]">
              <SpecTd>
                <CopyPill text={`import { ${r.comp} } from "@vnote/shared/design";`} display={r.comp} />
              </SpecTd>
              <SpecTd className="min-w-0 break-words font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text)]">
                {r.props}
              </SpecTd>
              <SpecTd className="min-w-0 break-words font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
                {r.defaults}
              </SpecTd>
              <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                {r.contract}
              </SpecTd>
            </tr>
          ))}
        </tbody>
      </SpecTable>
    </section>
  );
}
