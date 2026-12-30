import { useEffect, useMemo, useRef, useState } from "react";
import { brand } from "@vnote/shared";
import { Logo, Wordmark } from "@vnote/modules/settings/ui";
import {
  BrandLogo,
  Button,
  Card,
  Checkbox,
  Chip,
  ILLUSTRATIONS,
  Icon,
  Illustration,
  InlineAlert,
  Input,
  ListRow,
  PlainButton,
  Segmented,
  Switch,
  VIEW_ROW,
  ViewSection,
  colors,
  cx,
  iconMap,
  monogram,
  sizes,
  type BrandName,
  type IconName,
  type IllustrationName,
  type PaletteId,
} from "@vnote/shared/design";
import {
  Both,
  CopyPill,
  DoDontGrid,
  DocCallout,
  PillarBanner,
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

const LOGO_SCALE = [
  { size: 16, place: "Favicon / inline", note: "Mínimo legible en pestañas" },
  { size: 24, place: "Barra lateral / menú", note: "Tamaño por defecto de Logo" },
  { size: 32, place: "Cabecera / AppBar", note: "Acompañado de Wordmark" },
  { size: 48, place: "Tarjetas / modales", note: "Acerca de y estados vacíos" },
  { size: 64, place: "Bienvenida / Hero", note: "Portada principal del catálogo" },
  { size: 96, place: "Splash / instalador", note: "Alta densidad Retina/HiDPI" },
] as const;

const LOGO_ASSETS = [
  { format: "WebP embebido (data URI)", path: "settings/ui/identity/logoData.ts", role: "Renderizado instantáneo sin red (Logo / Wordmark)" },
  { format: "Favicons web", path: "apps/web/public/icons/favicon.ico · favicon-16/32/48.png", role: "Pestaña del navegador y marcadores" },
  { format: "Iconos PWA y marca", path: "apps/web/public/icons/logo-32..1024.png · logo-*.webp", role: "Manifest, pantalla de inicio y apple-touch-icon" },
  { format: "Iconos de escritorio", path: "apps/desktop/src-tauri/icons/icon.png · .icns · .ico", role: "Empaquetado Linux, Windows y macOS" },
] as const;

const PRINCIPLES = [
  { num: "01", title: "El contenido es el protagonista", body: "Barras y menús discretos; las acciones secundarias aparecen al pasar el cursor." },
  { num: "02", title: "Calidez sobria", body: "Papel cálido en claro, carbón neutro en oscuro y un solo acento azul; sin degradados decorativos en la UI." },
  { num: "03", title: "Orientación constante", body: "La barra lateral y la cabecera permanecen siempre en el mismo lugar en todas las vistas." },
  { num: "04", title: "Nunca temer perder algo", body: "Deshacer antes que preguntar; confirmación modal únicamente para acciones irreversibles." },
  { num: "05", title: "Accesible por defecto", body: "Contraste AA en ambos temas, navegación completa por teclado y soporte para reducir movimiento." },
  { num: "06", title: "Honestidad", body: "La interfaz muestra únicamente las capacidades reales y disponibles en el producto." },
  { num: "07", title: "Local y privado", body: "Tipografías, íconos e ilustraciones empaquetados dentro de la aplicación, sin depender de internet." },
] as const;

const CURSORS = [
  { cls: "vn-clickable", label: "Clicable", note: "Botones, enlaces, opciones" },
  { cls: "vn-grab", label: "Agarrar", note: "Bloques y tarjetas arrastrables" },
  { cls: "vn-move", label: "Mover", note: "Elementos en lienzo libre" },
  { cls: "vn-crosshair", label: "Mira", note: "Dibujo y selección de área" },
  { cls: "vn-resize-ns", label: "Alto", note: "Redimensionado vertical" },
  { cls: "vn-resize-ew", label: "Ancho", note: "Columnas y divisores" },
] as const;

const GRADIENT_USES = [
  "Portadas decorativas de página (coverGradients)",
  "Logotipo e ícono oficial de la aplicación",
  "Esqueleto de carga animado (estático con reducir movimiento)",
  "Desvanecimiento de desbordamiento (ScrollRegion y Tabs)",
] as const;

const BRANDS: { id: BrandName; label: string; usage: string }[] = [
  { id: "google-drive", label: "Google Drive", usage: "Respaldo OAuth en nube" },
  { id: "dropbox", label: "Dropbox", usage: "Respaldo OAuth en nube" },
  { id: "github", label: "GitHub", usage: "Respaldo en repositorio" },
];

const MOCKUP_ADJUSTMENTS = [
  { oldVal: "Texto secundario gris (4.27:1)", issue: "Por debajo de AA (4.5:1) sobre marfil", fixed: `--c-text-muted (${colors.textMuted.light}, 5.7:1)` },
  { oldVal: "Acento azul claro como texto (3.7:1)", issue: "Contraste insuficiente para texto normal", fixed: `--c-accent (${colors.accent.light}, 5.0:1)` },
  { oldVal: "Advertencia naranja claro (3.1:1)", issue: "Contraste insuficiente sobre fondo claro", fixed: `--c-warning (${colors.warning.light}, 5.7:1)` },
  { oldVal: "Peligro rojo coral claro (3.6:1)", issue: "Contraste insuficiente sobre fondo claro", fixed: `--c-danger (${colors.danger.light}, 5.4:1)` },
  { oldVal: "Éxito verde agua claro (2.6:1)", issue: "Contraste insuficiente sobre fondo claro", fixed: `--c-success (${colors.success.light}, 4.6:1)` },
  { oldVal: "Textos de 10 px", issue: "Por debajo del mínimo legible", fixed: "Mínimo 11 px (etiquetas) y 12 px (resto)" },
] as const;

const OVERLAY_MATRIX = [
  { piece: "ToastViewport", use: "Confirmación breve (Guardado, Deshacer)", modal: "No", esc: "Cierra", scrim: "Sin velo", focus: "No roba foco" },
  { piece: "InlineAlert", use: "Error/advertencia accionable persistente", modal: "No", esc: "No", scrim: "Sin velo", focus: "Permanece en flujo" },
  { piece: "Popover", use: "Opciones contextuales ancladas", modal: "No", esc: "Cierra", scrim: "Clic fuera cierra", focus: "Devuelve a disparador" },
  { piece: "Menu / ContextMenu", use: "Lista de acciones o clic derecho", modal: "No", esc: "Cierra", scrim: "Clic fuera cierra", focus: "Devuelve a disparador" },
  { piece: "Dialog", use: "Formulario modal de creación/edición", modal: "Sí", esc: "Cierra (con dirty guard)", scrim: "Cierra (con dirty guard)", focus: "Primer campo / atrapado" },
  { piece: "ConfirmDialog", use: "Acción destructiva irreversible", modal: "Sí", esc: "Cierra", scrim: "NO cierra", focus: "Botón seguro (Cancelar)" },
  { piece: "Drawer", use: "Ajustes (modal) u opciones vivas (no modal)", modal: "Opcional", esc: "Cierra", scrim: "Cierra", focus: "Primer control" },
  { piece: "SidePanel", use: "Inspector/detalle paralelo al editor", modal: "No", esc: "Cierra", scrim: "Sin velo", focus: "No atrapa foco" },
  { piece: "FullScreenDialog", use: "Editor completo de archivo/recurso", modal: "Sí", esc: "Controlable", scrim: "Sin velo", focus: "Aísla atajos globales" },
  { piece: "Lightbox", use: "Visor de imagen con zoom 1×–8×", modal: "Sí", esc: "Cierra", scrim: "Clic fondo cierra", focus: "Flechas / +/- / 0" },
] as const;

const MODULES_MAP = [
  { name: "shell", role: "Composición de la app, navegación, barra lateral y este catálogo" },
  { name: "editor", role: "Superficie BlockNote, páginas, columnas, bloques propios, bases y diagramas" },
  { name: "content", role: "Dominio de páginas, bloques, búsqueda, adjuntos, historial y horarios" },
  { name: "settings", role: "AppShell, identidad/Logo, tema, apariencia, bienvenida y preferencias" },
  { name: "backup", role: "Respaldo determinista multi-destino, cifrado y resolución de conflictos" },
  { name: "stickies", role: "Tablero y lienzo de notas adhesivas con colores y vínculos" },
  { name: "diagrams", role: "Galería y editor de diagramas Mermaid y esquemas visuales" },
  { name: "charts", role: "Bloque de gráficas, hoja de datos y galería de tipos" },
  { name: "flashcards", role: "Repaso espaciado y tarjetas de estudio" },
  { name: "graph", role: "Grafo interactivo de relaciones entre páginas" },
  { name: "tags", role: "Etiquetas de página y filtros en la paleta" },
  { name: "palette", role: "Paleta de comandos (cmdk) con búsqueda y chips" },
  { name: "spellcheck", role: "Corrector ortográfico y panel de revisión" },
  { name: "capture", role: "Ventana de captura rápida y bandeja de entrada" },
  { name: "reminders", role: "Centro y ventana emergente de recordatorios" },
  { name: "guide", role: "Bienvenida, tour interactivo y panel de guía" },
  { name: "import / export", role: "Importación y exportación determinista (HTML, Markdown, PDF)" },
  { name: "runner / assistant / unsplash / workspaces", role: "Ejecución de código, asistente IA, portadas Unsplash y espacios" },
] as const;

const GOVERNANCE_RULES = [
  { rule: "coherence.test.ts", target: "packages/shared/src/design/", desc: "Bloquea variables CSS indefinidas, escalas por defecto de Tailwind, controles crudos, z-index numérico, estilos literales, modales propios y colores hex/rgb literales en TSX de diseño y CSS de módulos." },
  { rule: "looseValues.test.ts", target: "packages/shared/src/design/", desc: "Prohíbe hexadecimales literales, valores arbitrarios en píxeles y etiquetas SVG sueltas fuera de shared/design." },
  { rule: "cssAllowlist.json", target: "packages/shared/src/design/", desc: "Congela las 4 hojas .css del motor de edición (sin colores literales): editor.css, code.css, underline.css y pageStyle.css. Solo puede encogerse." },
  { rule: "architecture.test.ts", target: "tests/", desc: "Verifica que dominio y aplicación no importan React, DOM ni Tauri; los módulos se importan solo por index.ts." },
] as const;

const EXCEPTIONS_REF = [
  { file: "coherence.baseline.json", rule: "{}", reason: "0 excepciones de controles, tokens u overlays propios (ReminderPopup usa AlertWindow y CanvasFrame usa ExpandableFrame)." },
  { file: "looseValues.baseline.json", rule: "{}", reason: "0 valores sueltos fuera del sistema de diseño." },
  { file: "cssAllowlist.json", rule: "4 archivos", reason: "Solo hojas irreductibles del motor BlockNote/ProseMirror (editor.css, code.css, underline.css, pageStyle.css) con 0 colores literales." },
  { file: "Input / AreaInput bare", rule: "aspecto propio", reason: "Editores de código, LaTeX, SpellField, combobox y selectores de archivo ocultos." },
] as const;

const BREAKPOINTS_TABLE = [
  { tier: "Amplio", range: "≥ 1 280 px", sidebar: `Acoplada (${sizes.sidebarWidth} px)`, panel: "Desplaza #contenido (margin-right)", reading: `${sizes.readingWidth} px` },
  { tier: "Normal", range: "1 040–1 279 px", sidebar: `Acoplada (${sizes.sidebarWidth} px)`, panel: "Superpuesto encima de la columna", reading: "Fluida ≤ 960 px" },
  { tier: "Estrecho", range: `${sizes.windowMin}–1 039 px`, sidebar: "Plegada; superpuesta con velo y Escape", panel: "Superpuesto", reading: "Fluida" },
  { tier: "Mínimo", range: `< ${sizes.windowMin} px`, sidebar: "Solo desplazamiento horizontal", panel: "Sin diseño móvil ni tableta", reading: "Scroll" },
] as const;

const INTERACTION_POLICIES = [
  { topic: "Foco global", spec: "outline: none", detail: "Decisión explícita del usuario: ningún anillo ni contorno de acento. Solo campos refuerzan borde neutro a --c-text-muted." },
  { topic: "Objetivos de clic", spec: "≥ 24×24 px", detail: "Controles estándar 32 px (h-8), compactos 28 px (h-7); puntero táctil grueso sube a 44 px." },
  { topic: "Reducir movimiento", spec: "prefers-reduced-motion", detail: "Duraciones a 0.01 ms; elimina desplazamientos y escalas manteniendo opacidad." },
  { topic: "Contraste forzado", spec: "forced-colors: active", detail: "Restaura outline 2 px Highlight y bordes CanvasText del sistema operativo." },
] as const;

/** Pilar B: Style Guide (identidad y logo oficial, principios, doctrina Do/Don't, bordes, interacción, layout, arquitectura e iconografía). */
export function StyleGuidePillar({ palette }: { palette: PaletteId | null }) {
  const [iconQuery, setIconQuery] = useState("");
  const [copiedIcon, setCopiedIcon] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(copyTimer.current), []);

  const iconEntries = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    const all = Object.keys(iconMap) as IconName[];
    return q ? all.filter((n) => n.toLowerCase().includes(q)) : all;
  }, [iconQuery]);

  const handleCopyIcon = (name: IconName) => {
    safeCopy(`<Icon name="${name}" />`);
    setCopiedIcon(name);
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedIcon(null), 1300);
  };

  const auditNotes = [
    {
      severity: "info" as const,
      title: "Contraste entre bordes estructurales y de control",
      detail: `--c-border (${colors.border.light} / ${colors.border.dark}) es muy tenue frente a --c-border-control (${colors.borderControl.light} / ${colors.borderControl.dark}), que cumple AA 3:1 en controles.`,
    },
    {
      severity: "success" as const,
      title: "Errores de formulario unificados",
      detail: "Corregido: TextField, TextArea, Select y ColorInput usan ahora border-[var(--c-danger)] de forma uniforme, conservando el borde en foco sin doble ring-1.",
    },
    {
      severity: "success" as const,
      title: "Hover discreto en campos de texto",
      detail: "Corregido: INPUT, TextField, TextArea y ColorInput refuerzan suavemente el borde a --c-text-muted con --motion-fast en lugar de cambiar todo el fondo.",
    },
    {
      severity: "success" as const,
      title: "Radios y duraciones tokenizados",
      detail: "Corregido: los controles de shared/design y ToastViewport usan var(--radius-*) y var(--motion-fast) en vez de utilidades por defecto de Tailwind.",
    },
    {
      severity: "success" as const,
      title: "Foco neutro en Input inline",
      detail: "Corregido: fields.tsx usa focus:border-[var(--c-text-muted)] en modo inline, alineado con la política global de foco neutro sin acento.",
    },
    {
      severity: "success" as const,
      title: "Clase concatenada en AppShell.tsx",
      detail: "Corregido: se separó overscroll-contain border-r mediante cx() cuando la barra lateral está acoplada.",
    },
  ];

  return (
    <div className="mb-16">
      <PillarBanner
        id="pilar-guide"
        code="B. Style Guide"
        tone="warning"
        docPath="docs/design/style-guide.md"
        subtitle="docs/design/style-guide.md · docs/design/guia-de-estilo.md · settings/ui/identity/Logo.tsx"
        title="Guía de estilos, marca y reglas de uso"
        summary="Criterios prescriptivos sobre cómo aplicar la identidad visual y el logotipo oficial del búho sobre libros, los 7 principios rectores, las comparativas Hacer/Evitar, las 6 familias de bordes, el foco neutro, los cursores, la matriz de overlays, la arquitectura modular y la iconografía."
        links={[
          { id: "identidad", label: "Marca y logotipo" },
          { id: "doctrina", label: "Doctrina y Do / Don't" },
          { id: "interaccion", label: "Interacción y overlays" },
          { id: "bordes", label: "6 familias de bordes" },
          { id: "arquitectura", label: "Layout y arquitectura" },
          { id: "iconos", label: "Íconos" },
        ]}
      />

      <section aria-label="Identidad y principios" className="mb-14">
        <SectionHeader
          id="identidad"
          eyebrow="B.1 · Identidad de marca y doctrina"
          title="Identidad y principios"
          description="El emblema oficial (búho sobre libros), sus variantes Logo y Wordmark, la escala oficial de tamaños, las reglas de zona de respeto, los activos empaquetados y los 7 principios que guían cada pantalla."
        />

        <Both
          name="Logotipo oficial y bloque de marca"
          description={`Símbolo principal de ${brand.name} (búho sobre tres libros empaquetado sin red como WebP data URI), logotipo completo Wordmark y monograma de respaldo para espacios mínimos.`}
          fileRef="packages/modules/src/settings/ui/identity/Logo.tsx"
          specs={["relación 1:1", "WebP embebido (offline)", "alt accesible o aria-hidden", "marca desde brand.config.json"]}
          code={`import { Logo, Wordmark } from "@vnote/modules/settings/ui";\n\n<Logo size={64} label="Logotipo de la aplicación" />\n<Wordmark size={32} />`}
          palette={palette}
        >
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center gap-6">
              <div className="flex flex-col items-center gap-2">
                <div className="flex h-20 w-20 items-center justify-center rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] p-2 shadow-[var(--elevation-1)]">
                  <Logo size={64} label={`Símbolo oficial de ${brand.name}`} />
                </div>
                <span className="text-[length:var(--text-label-size)] font-medium text-[var(--c-text-muted)]">
                  Símbolo (Logo)
                </span>
              </div>

              <div className="flex flex-col items-start gap-2">
                <div className="rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] px-4 py-3 shadow-[var(--elevation-1)]">
                  <Wordmark size={32} />
                </div>
                <span className="text-[length:var(--text-label-size)] font-medium text-[var(--c-text-muted)]">
                  Logotipo completo (Wordmark)
                </span>
              </div>

              <div className="flex flex-col items-center gap-2">
                <div
                  aria-hidden="true"
                  className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-lg)] bg-[var(--c-accent)] text-[length:var(--text-h2-size)] font-bold text-[var(--c-on-accent)] shadow-[var(--elevation-1)]"
                >
                  {monogram(brand.name)}
                </div>
                <span className="text-[length:var(--text-label-size)] font-medium text-[var(--c-text-muted)]">
                  Monograma (respaldo)
                </span>
              </div>
            </div>
          </div>
        </Both>

        <div className="mb-8">
          <SubSectionHeader
            eyebrow="Escala del emblema"
            title="Tamaños oficiales de Logo"
            description="Mantén siempre proporción cuadrada 1:1 y elige el tamaño exacto según el contexto de interfaz."
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {LOGO_SCALE.map((item) => (
              <Card key={item.size} className="flex items-center gap-4 p-4">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-[var(--radius-md)] border border-dashed border-[var(--c-border-control)] bg-[var(--c-canvas)]">
                  <Logo size={item.size} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <code className="font-[family-name:var(--font-mono)] text-[length:var(--text-ui-small-size)] font-bold tabular-nums text-[var(--c-accent)]">
                      {item.size} px
                    </code>
                  </div>
                  <p className="mt-0.5 text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text)]">
                    {item.place}
                  </p>
                  <p className="mt-0.5 text-[length:var(--text-note-size)] leading-snug text-[var(--c-text-muted)]">
                    {item.note}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        </div>

        <div className="mb-8">
          <SubSectionHeader
            eyebrow="Uso correcto de la marca"
            title="Zona de respeto y reglas del logotipo"
            description="Deja un margen libre mínimo equivalente al 25 % del ancho del símbolo y nunca manipules su forma ni su paleta."
          />
          <DoDontGrid
            doTitle="Hacer: proporción 1:1 y margen libre"
            doNote={`Usa <Logo /> o <Wordmark /> desde @vnote/modules/settings/ui con área de respiro (25 % mínimo) y nombre dinámico desde brand.config.json (${brand.name}).`}
            doContent={
              <div className="inline-flex items-center rounded-[var(--radius-lg)] border border-dashed border-[var(--c-success)] bg-[var(--c-card)] p-4">
                <Wordmark size={40} />
              </div>
            }
            dontTitle="Evitar: deformación, recorte o marca escrita a mano"
            dontNote="No estires ni comprimas el símbolo, no le apliques filtros de color y no escribas el nombre del producto como texto literal en componentes."
            dontContent={
              <div className="flex flex-wrap items-center gap-4">
                <div className="inline-flex overflow-hidden rounded-[var(--radius-md)] border border-dashed border-[var(--c-danger)] opacity-55">
                  <Logo size={40} />
                </div>
                <span className="text-[length:var(--text-note-size)] font-medium text-[var(--c-danger)]">
                  Sin margen libre · baja opacidad · distorsión
                </span>
              </div>
            }
          />
        </div>

        <div className="mb-10 flex flex-col gap-6">
          <div>
            <SubSectionHeader
              title="Ficha técnica y activos empaquetados"
              description={`Identificador único en brand.config.json (${brand.appId}).`}
            />
            <SpecTable>
              <thead>
                <tr>
                  <SpecTh>Activo / Formato</SpecTh>
                  <SpecTh>Ubicación</SpecTh>
                  <SpecTh>Uso</SpecTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--c-border)]">
                {LOGO_ASSETS.map((a) => (
                  <tr key={a.format} className="hover:bg-[var(--c-raised)]">
                    <SpecTd className="font-semibold">{a.format}</SpecTd>
                    <SpecTd>
                      <CopyPill text={a.path} />
                    </SpecTd>
                    <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                      {a.role}
                    </SpecTd>
                  </tr>
                ))}
              </tbody>
            </SpecTable>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card className="flex flex-col gap-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                  Marcas de integración (BrandLogo)
                </p>
                <CopyPill text="BrandLogo.tsx" />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {BRANDS.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-col items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-canvas)] p-3 text-center"
                  >
                    <BrandLogo brand={b.id} size={24} title={b.label} />
                    <span className="text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text)]">{b.label}</span>
                    <span className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{b.usage}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="flex flex-col gap-3 p-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wider text-[var(--c-text-muted)]">
                  6 ilustraciones vectoriales de producto (currentColor)
                </p>
                <CopyPill text="Illustration.tsx" />
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(ILLUSTRATIONS) as IllustrationName[]).map((n) => (
                  <div
                    key={n}
                    className="flex flex-col items-center gap-1 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-canvas)] p-2 text-[var(--c-text-muted)]"
                  >
                    <Illustration name={n} size={40} />
                    <code className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)]">{n}</code>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>

        <SubSectionHeader
          eyebrow="Filosofía de diseño"
          title="Los 7 principios del estándar"
          description="Criterios rectores para evaluar cada nueva vista, flujo interactivo o componente del producto."
        />
        <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PRINCIPLES.map((p) => (
            <Card key={p.num} className="flex flex-col gap-1.5 p-5 shadow-[var(--elevation-1)]">
              <span className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] font-semibold text-[var(--c-accent)]">
                {p.num}
              </span>
              <p className="text-[length:var(--text-ui-size)] font-semibold text-[var(--c-text)]">{p.title}</p>
              <p className="text-[length:var(--text-ui-small-size)] leading-relaxed text-[var(--c-text-muted)]">{p.body}</p>
            </Card>
          ))}
        </div>

        <div id="doctrina" className="mb-10 flex scroll-mt-28 flex-col gap-7">
          <div>
            <SubSectionHeader
              eyebrow="Profundidad y capas tonales"
              title="Jerarquía de 4 superficies anidadas"
              description="La profundidad visual en claro y oscuro siempre respeta este orden: canvas → sidebar → card → raised."
            />
            <div className="grid gap-4 md:grid-cols-2">
              {(["light", "dark"] as const).map((t) => (
                <Surface key={t} theme={t}>
                  <div className="rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-canvas)] p-3">
                    <span className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
                      1 · --c-canvas
                    </span>
                    <div className="mt-2 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-sidebar)] p-3">
                      <span className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
                        2 · --c-sidebar
                      </span>
                      <div className="mt-2 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-3">
                        <span className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text-muted)]">
                          3 · --c-card
                        </span>
                        <div className="mt-2 rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-raised)] px-3 py-2">
                          <span className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-text)]">
                            4 · --c-raised (hover / controles secundarios)
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </Surface>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <SubSectionHeader
              eyebrow="Patrones recomendados"
              title="Reglas Hacer / Evitar (Do & Don't)"
              description="Ejemplos concretos de qué aplicar y qué evitar al construir nuevas interfaces."
            />

            <DoDontGrid
              doNote="Reserva Button variant='primary' para una sola acción principal por vista o diálogo; las demás van en secondary o ghost."
              doContent={
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="ghost" size="sm">Cancelar</Button>
                  <Button size="sm">Guardar borrador</Button>
                  <Button variant="primary" size="sm">Publicar</Button>
                </div>
              }
              dontNote="No compitas con múltiples botones primarios en la misma barra: diluye la jerarquía y confunde el flujo."
              dontContent={
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="primary" size="sm">Cancelar</Button>
                  <Button variant="primary" size="sm">Borrador</Button>
                  <Button variant="primary" size="sm">Publicar</Button>
                </div>
              }
            />

            <DoDontGrid
              doNote="Combina siempre color semántico con ícono y texto explícito (InlineAlert, Chip, aria-invalid y mensaje role='alert')."
              doContent={
                <InlineAlert tone="error" title="No se pudo sincronizar">
                  Revisa tu token antes de reintentar.
                </InlineAlert>
              }
              dontNote="Nunca dependas solo de un punto o texto de color sin explicación ni ícono; falla accesibilidad para daltonismo."
              dontContent={
                <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] px-3 py-2.5">
                  <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full bg-[var(--c-danger)]" />
                  <span className="text-[length:var(--text-ui-small-size)] text-[var(--c-danger)]">Estado</span>
                </div>
              }
            />

            <DoDontGrid
              doNote="Respeta la política global de foco neutro: sin anillos ni bordes de acento. Solo el campo de texto refuerza su borde a --c-text-muted."
              doContent={
                <div className="h-8 rounded-[var(--radius-md)] border border-[var(--c-text-muted)] bg-[var(--c-card)] px-2.5 text-[length:var(--text-ui-small-size)] leading-8 text-[var(--c-text)]">
                  Campo enfocado (borde neutro)
                </div>
              }
              dontNote="Evita anillos o sombras de acento alrededor de botones o campos; rompe la estética calma y la decisión de producto."
              dontContent={
                <div className="h-8 rounded-[var(--radius-md)] border-2 border-[var(--c-accent)] bg-[var(--c-card)] px-2.5 text-[length:var(--text-ui-small-size)] leading-8 text-[var(--c-text)]">
                  Anillo de acento no permitido
                </div>
              }
            />

            <DoDontGrid
              doNote="Usa degradados únicamente en los 4 casos permitidos: portadas, logotipo, esqueleto de carga y desvanecimiento de desbordamiento."
              doContent={
                <div
                  style={{ background: "var(--cover-sky)" }}
                  className="flex h-16 w-full items-end rounded-[var(--radius-md)] border border-[var(--c-border)] p-2.5"
                >
                  <span className="rounded-[var(--radius-xs)] bg-[var(--c-card)] px-2 py-0.5 text-[length:var(--text-label-size)] font-medium text-[var(--c-text)]">
                    Portada decorativa (--cover-sky)
                  </span>
                </div>
              }
              dontNote="No apliques degradados llamativos a botones, tarjetas, menús ni cabeceras de la interfaz."
              dontContent={
                <div className="flex flex-wrap gap-1.5">
                  {GRADIENT_USES.map((g) => (
                    <Chip key={g} tone="neutral">{g.split(" ")[0]}</Chip>
                  ))}
                  <span className="mt-1 block w-full text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                    Permitidos solo los 4 casos documentados arriba.
                  </span>
                </div>
              }
            />
          </div>

          <div className="flex flex-col gap-8">
            <div>
              <SubSectionHeader
                title="Ajustes de contraste respecto al mockup (RF-1.8)"
                description="Correcciones aplicadas para alcanzar WCAG AA en modo claro."
              />
              <SpecTable>
                <thead>
                  <tr>
                    <SpecTh>Mockup original</SpecTh>
                    <SpecTh>Problema</SpecTh>
                    <SpecTh>Estándar actual</SpecTh>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--c-border)]">
                  {MOCKUP_ADJUSTMENTS.map((a) => (
                    <tr key={a.oldVal} className="hover:bg-[var(--c-raised)]">
                      <SpecTd className="font-medium">{a.oldVal}</SpecTd>
                      <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{a.issue}</SpecTd>
                      <SpecTd>
                        <code className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-accent)]">
                          {a.fixed}
                        </code>
                      </SpecTd>
                    </tr>
                  ))}
                </tbody>
              </SpecTable>
            </div>

            <ViewSection title="Microcopy, tono e i18n" hint="Obligatorio en toda pantalla nueva">
              <ul className="flex flex-col gap-3 text-[length:var(--text-ui-small-size)]">
                <li className="flex items-start gap-2.5">
                  <Chip tone="info">Idioma</Chip>
                  <span className="leading-relaxed">Código e identificadores en inglés; textos visibles en español de México con paridad <strong>es/en</strong> en <code>i18n/</code>.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Chip tone="success">Botones</Chip>
                  <span className="leading-relaxed">Verbo en infinitivo y conciso: «Guardar», «Exportar PDF», «Eliminar definitivamente». Sin signos de exclamación.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Chip tone="warning">Errores</Chip>
                  <span className="leading-relaxed">Indican qué ocurrió y cómo resolverlo, persistentes con <code>InlineAlert</code> en el lugar del problema.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Chip tone="neutral">Números</Chip>
                  <span className="leading-relaxed">Usa <code>tabular-nums</code> en tablas, porcentajes, contadores y fechas para evitar saltos horizontales.</span>
                </li>
              </ul>
            </ViewSection>
          </div>
        </div>

        <div id="interaccion" className="flex scroll-mt-28 flex-col gap-7">
          <div className="flex flex-col gap-8">
            <div>
              <SubSectionHeader
                title="Políticas de foco, objetivos y movimiento"
                description="Reglas transversales de accesibilidad y ergonomía."
              />
              <SpecTable>
                <thead>
                  <tr>
                    <SpecTh>Política</SpecTh>
                    <SpecTh>Regla</SpecTh>
                    <SpecTh>Detalle</SpecTh>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--c-border)]">
                  {INTERACTION_POLICIES.map((p) => (
                    <tr key={p.topic} className="hover:bg-[var(--c-raised)]">
                      <SpecTd className="font-semibold">{p.topic}</SpecTd>
                      <SpecTd><code className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] text-[var(--c-accent)]">{p.spec}</code></SpecTd>
                      <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{p.detail}</SpecTd>
                    </tr>
                  ))}
                </tbody>
              </SpecTable>
            </div>

            <ViewSection title="Mapa de cursores del sistema" hint="Pasa el puntero sobre cada ficha para comprobar el cursor">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {CURSORS.map((c) => (
                  <div
                    key={c.cls}
                    className={cx(
                      c.cls,
                      "flex flex-col gap-0.5 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)] p-3",
                    )}
                  >
                    <span className="text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text)]">{c.label}</span>
                    <code className="font-[family-name:var(--font-mono)] text-[length:var(--text-note-size)] text-[var(--c-accent)]">
                      .{c.cls}
                    </code>
                    <span className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{c.note}</span>
                  </div>
                ))}
              </div>
            </ViewSection>
          </div>

          <div>
            <SubSectionHeader
              title="Matriz de decisión de overlays y avisos"
              description="Selecciona la superficie correcta según modalidad, cierre con Escape, comportamiento del velo y manejo de foco."
            />
            <SpecTable>
              <thead>
                <tr>
                  <SpecTh>Pieza</SpecTh>
                  <SpecTh>Cuándo usarla</SpecTh>
                  <SpecTh>Modal</SpecTh>
                  <SpecTh>Escape</SpecTh>
                  <SpecTh>Velo / Clic fuera</SpecTh>
                  <SpecTh>Foco</SpecTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--c-border)]">
                {OVERLAY_MATRIX.map((row) => (
                  <tr key={row.piece} className="hover:bg-[var(--c-raised)]">
                    <SpecTd><code className="font-[family-name:var(--font-mono)] font-semibold text-[var(--c-accent)]">{row.piece}</code></SpecTd>
                    <SpecTd className="text-[length:var(--text-note-size)]">{row.use}</SpecTd>
                    <SpecTd><Chip tone={row.modal === "Sí" ? "info" : row.modal === "No" ? "neutral" : "warning"}>{row.modal}</Chip></SpecTd>
                    <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{row.esc}</SpecTd>
                    <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{row.scrim}</SpecTd>
                    <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{row.focus}</SpecTd>
                  </tr>
                ))}
              </tbody>
            </SpecTable>
          </div>
        </div>
      </section>

      <section aria-label="Anatomía de bordes y superficies" className="mb-14">
        <SectionHeader
          id="bordes"
          eyebrow="B.2 · Reglas de bordes y auditoría"
          title="Anatomía de bordes y superficies"
          description={`Las 6 familias de borde que estructuran ${brand.name}, comparadas en tema claro y oscuro, junto con @layer base y la auditoría actual.`}
        />

        <DocCallout tone="info" title="Herencia global en @layer base (tokens.css)" className="mb-7">
          <p>
            Todos los elementos (<code>*, ::before, ::after, ::backdrop</code>) heredan{" "}
            <code>border-color: var(--c-border)</code>; los controles nativos heredan{" "}
            <code>border-color: var(--c-border-control)</code> para asegurar contraste AA ≥ 3:1 sin repetir clases.
          </p>
        </DocCallout>

        <Both
          name="1. Borde estructural suave (--c-border)"
          description="Contenedores principales, modales, menús emergentes, tarjetas y divisores internos (border-t / border-b / border-l / border-r)."
          fileRef="Card · Dialog · Popover · Menu · ViewSection"
          specs={[`${colors.border.light} / ${colors.border.dark}`, "1 px solid", "heredado en *, ::before, ::after"]}
          code={`<div className="rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] p-3 shadow-[var(--elevation-2)]">\n  <div className="border-b border-[var(--c-border)] pb-2">Cabecera</div>\n  <div className="pt-2 text-[var(--c-text-muted)]">Cuerpo</div>\n</div>`}
          palette={palette}
        >
          <div className="flex flex-col gap-2">
            <div className="rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] p-3 shadow-[var(--elevation-2)]">
              <div className="border-b border-[var(--c-border)] pb-2 text-[length:var(--text-ui-small-size)] font-semibold">
                Tarjeta con cabecera (border-b)
              </div>
              <div className="pt-2 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
                Superficie card sobre canvas con borde de 1 px.
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] px-3 py-2 text-[length:var(--text-note-size)]">
              <span className="border-r border-[var(--c-border)] pr-2">Sección A</span>
              <span>Sección B</span>
            </div>
          </div>
        </Both>

        <Both
          name="2. Borde interactivo de control (--c-border-control)"
          description="Mayor contraste (3.4 claro / 4.6 oscuro) para delimitar controles de entrada, selectores, casillas, radios y segmentados."
          fileRef="fields.tsx · controls.tsx · ChoiceMenu"
          specs={[`${colors.borderControl.light} / ${colors.borderControl.dark}`, "AA ≥ 3:1", "focus → --c-text-muted"]}
          code={`<Segmented\n  compact\n  label="Ejemplo"\n  value="a"\n  onChange={() => {}}\n  options={[{ value: "a", label: "Uno" }, { value: "b", label: "Dos" }]}\n/>`}
          palette={palette}
        >
          <div className="flex flex-wrap items-center gap-3">
            <div className="h-8 min-w-36 rounded-[var(--radius-md)] border border-[var(--c-border-control)] bg-[var(--c-card)] px-2.5 text-[length:var(--text-ui-small-size)] leading-8 text-[var(--c-text-placeholder)]">
              Campo 1 px
            </div>
            <Segmented
              compact
              label="Ejemplo de segmentado"
              value="a"
              onChange={() => {}}
              options={[
                { value: "a", label: "Uno" },
                { value: "b", label: "Dos" },
              ]}
            />
            <Checkbox label="Casilla" checked={false} onChange={() => {}} />
          </div>
        </Both>

        <Both
          name="3. Borde de acento e indicador activo (--c-accent)"
          description="Marca pestañas activas, filas seleccionadas, tarjetas de tema elegidas y filtros aplicados."
          fileRef="Tabs · ListRow · CommandPalette"
          specs={[`${colors.accent.light} / ${colors.accent.dark}`, "2 px en activo", "siempre + forma o peso"]}
          code={`<ListRow selected>Fila seleccionada (border-l-2)</ListRow>`}
          palette={palette}
        >
          <div className="flex flex-col gap-2">
            <div className="flex gap-3 border-b border-[var(--c-border)]">
              <span className="-mb-px border-b-2 border-[var(--c-accent)] pb-1.5 text-[length:var(--text-ui-small-size)] font-semibold">
                Pestaña activa
              </span>
              <span className="-mb-px border-b-2 border-transparent pb-1.5 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
                Inactiva
              </span>
            </div>
            <ListRow selected>Fila seleccionada (border-l-2)</ListRow>
            <div className="rounded-[var(--radius-md)] border-2 border-[var(--c-accent)] bg-[var(--c-card)] px-3 py-2 text-[length:var(--text-ui-small-size)] font-medium">
              Tarjeta seleccionada (border-2)
            </div>
          </div>
        </Both>

        <Both
          name="4. Bordes semánticos de estado"
          description="Usados en errores de validación, avisos de conflicto y confirmaciones de sincronización."
          fileRef="fields.tsx · ConflictNotice · SyncStatusBadge"
          specs={["--c-danger", "--c-warning", "--c-success"]}
          code={`<div className="rounded-[var(--radius-md)] border border-[var(--c-danger)] px-2.5 py-2 text-[var(--c-danger)]">\n  Peligro / error\n</div>`}
          palette={palette}
        >
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-[var(--radius-md)] border border-[var(--c-danger)] bg-[var(--c-card)] px-2.5 py-2 text-[length:var(--text-note-size)] font-medium text-[var(--c-danger)]">
              Peligro / error
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--c-warning)] bg-[var(--c-card)] px-2.5 py-2 text-[length:var(--text-note-size)] font-medium text-[var(--c-warning)]">
              Advertencia
            </div>
            <div className="rounded-[var(--radius-md)] border border-[var(--c-success)] bg-[var(--c-card)] px-2.5 py-2 text-[length:var(--text-note-size)] font-medium text-[var(--c-success)]">
              Éxito / listo
            </div>
          </div>
        </Both>

        <Both
          name="5. Bordes discontinuos (border-dashed)"
          description="Indican zonas interactivas vacías, adición rápida de etiquetas o superficies de clic derecho."
          fileRef="PageTags · AttachmentViewer"
          specs={["border-dashed", "vacíos / dropzone / acción aditiva"]}
          code={`<div className="rounded-[var(--radius-md)] border border-dashed border-[var(--c-border)] px-4 py-2">\n  Zona de soltar o vacío\n</div>`}
          palette={palette}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex h-7 items-center gap-1 rounded-full border border-dashed border-[var(--c-border-control)] px-3 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
              <Icon name="tag" size={14} /> Agregar etiqueta
            </span>
            <div className="rounded-[var(--radius-md)] border border-dashed border-[var(--c-border)] px-4 py-2 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
              Zona de soltar o vacío
            </div>
          </div>
        </Both>

        <Both
          name="6. Controles sin borde (diferenciados por superficie)"
          description="Los botones y avisos del estándar no llevan borde; se separan usando relleno de superficie y elevación."
          fileRef="Button · IconButton · Chip · InlineAlert"
          specs={["border: none", "contraste por superficie", "hover por cambio de fondo"]}
          code={`<Button variant="primary" size="sm">Principal</Button>\n<Button size="sm">Secundario</Button>\n<Button variant="ghost" size="sm">Fantasma</Button>\n<Button variant="danger" size="sm">Peligro</Button>\n<Chip tone="info">Chip info</Chip>`}
          palette={palette}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm">Principal</Button>
            <Button size="sm">Secundario</Button>
            <Button variant="ghost" size="sm">Fantasma</Button>
            <Button variant="danger" size="sm">Peligro</Button>
            <Chip tone="info">Chip info</Chip>
          </div>
        </Both>

        <ViewSection
          title="Hallazgos actuales sobre bordes y formularios"
          hint="Observaciones detectadas en la revisión de tokens y componentes"
        >
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {auditNotes.map((note) => (
              <InlineAlert key={note.title} tone={note.severity} title={note.title}>
                {note.detail}
              </InlineAlert>
            ))}
          </div>
        </ViewSection>
      </section>

      <section aria-label="Arquitectura de la aplicación" className="mb-14">
        <SectionHeader
          id="arquitectura"
          eyebrow="B.3 · Layout, arquitectura y gobernanza"
          title="Arquitectura de la aplicación"
          description="Puntos de corte de ventana, anatomía de AppShell, patrones reales de composición, Scream Architecture, puertas automáticas y excepciones registradas."
        />

        <div className="mb-7">
          <SubSectionHeader
            title="Puntos de corte de ventana"
            description="La aplicación está optimizada para escritorio a partir de 900 px; no existe diseño móvil ni tableta."
          />
          <SpecTable>
            <thead>
              <tr>
                <SpecTh>Rango</SpecTh>
                <SpecTh>Ancho de ventana</SpecTh>
                <SpecTh>Barra lateral</SpecTh>
                <SpecTh>SidePanel (380 px)</SpecTh>
                <SpecTh>Lectura</SpecTh>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--c-border)]">
              {BREAKPOINTS_TABLE.map((bp) => (
                <tr key={bp.tier} className="hover:bg-[var(--c-raised)]">
                  <SpecTd className="font-semibold">{bp.tier}</SpecTd>
                  <SpecTd><code className="font-[family-name:var(--font-mono)] text-[length:var(--text-note-size)]">{bp.range}</code></SpecTd>
                  <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{bp.sidebar}</SpecTd>
                  <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{bp.panel}</SpecTd>
                  <SpecTd className="tabular-nums text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{bp.reading}</SpecTd>
                </tr>
              ))}
            </tbody>
          </SpecTable>
        </div>

        <Both
          name="Anatomía de AppShell"
          description="Sidebar de 240 px (--c-sidebar, border-r), cabecera de 44 px (--c-canvas, border-b), columna de lectura de 960 px y SidePanel opcional de 380 px."
          fileRef="packages/modules/src/settings/ui/layout/AppShell.tsx"
          specs={["sidebar 240 px", "header 44 px", "reading 960 px", "panel 380 px"]}
          palette={palette}
        >
          <div className="flex h-44 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-canvas)]">
            <div className="flex w-24 shrink-0 flex-col gap-1.5 border-r border-[var(--c-border)] bg-[var(--c-sidebar)] p-2">
              <div className="flex items-center gap-1">
                <Logo size={16} />
                <span className="truncate text-[length:var(--text-label-size)] font-semibold text-[var(--c-text)]">
                  {brand.name}
                </span>
              </div>
              <div className="h-4 rounded-[var(--radius-base)] bg-[var(--c-raised)]" />
              <div className="h-4 rounded-[var(--radius-base)] border-l-2 border-[var(--c-accent)] bg-[var(--c-raised)]" />
              <div className="h-4 rounded-[var(--radius-base)] bg-transparent" />
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <div className="flex h-8 shrink-0 items-center justify-between border-b border-[var(--c-border)] bg-[var(--c-canvas)] px-2.5">
                <span className="text-[length:var(--text-note-size)] font-medium">Header · 44 px</span>
                <span className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">border-b</span>
              </div>
              <div className="flex min-h-0 flex-1 items-center justify-center p-3">
                <div className="flex h-full w-full flex-col justify-center gap-1.5 rounded-[var(--radius-md)] border border-dashed border-[var(--c-border)] p-3">
                  <span className="text-[length:var(--text-ui-small-size)] font-semibold">main#contenido</span>
                  <span className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                    Columna centrada max 960 px
                  </span>
                </div>
              </div>
            </div>
            <div className="hidden w-20 shrink-0 flex-col gap-1.5 border-l border-[var(--c-border)] bg-[var(--c-sidebar)] p-2 sm:flex">
              <span className="text-[length:var(--text-label-size)] font-semibold uppercase text-[var(--c-text-muted)]">
                Panel
              </span>
              <div className="h-4 rounded-[var(--radius-base)] bg-[var(--c-raised)]" />
              <div className="h-8 rounded-[var(--radius-base)] bg-[var(--c-card)]" />
            </div>
          </div>
        </Both>

        <div className="mb-7 grid gap-4 md:grid-cols-3">
          <Card className="flex flex-col gap-1.5 shadow-[var(--elevation-1)]">
            <Chip tone="info">Capa 1</Chip>
            <p className="text-[length:var(--text-component-size)] font-semibold">apps/*</p>
            <p className="text-[length:var(--text-ui-small-size)] leading-relaxed text-[var(--c-text-muted)]">
              <code>desktop</code>, <code>web</code> y <code>mobile</code> solo ensamblan adaptadores e inyectan dependencias al shell.
            </p>
          </Card>
          <Card className="flex flex-col gap-1.5 shadow-[var(--elevation-1)]">
            <Chip tone="success">Capa 2</Chip>
            <p className="text-[length:var(--text-component-size)] font-semibold">platform-* y modules</p>
            <p className="text-[length:var(--text-ui-small-size)] leading-relaxed text-[var(--c-text-muted)]">
              Módulos verticales con <code>domain/</code>, <code>application/</code>, <code>ports/</code>, <code>ui/</code> e <code>i18n/</code>.
            </p>
          </Card>
          <Card className="flex flex-col gap-1.5 shadow-[var(--elevation-1)]">
            <Chip>Capa 3</Chip>
            <p className="text-[length:var(--text-component-size)] font-semibold">packages/shared</p>
            <p className="text-[length:var(--text-ui-small-size)] leading-relaxed text-[var(--c-text-muted)]">
              Kernel puro, marca, feedback y el sistema de diseño (<code>@vnote/shared/design</code>).
            </p>
          </Card>
        </div>

        <Both
          name="Patrones reales de editor y ajustes"
          description="Bloque de cita, tarjeta de estudio y filas de ajuste ViewSection flush + VIEW_ROW."
          fileRef="editor.css · studyStyles.ts · ViewLayout.tsx"
          code={`<ViewSection title="Ajustes" flush>\n  <div className={VIEW_ROW}>\n    <span className="flex-1">Guardado automático</span>\n    <Switch label="Activo" checked onChange={() => {}} />\n  </div>\n</ViewSection>`}
          palette={palette}
        >
          <div className="flex flex-col gap-3">
            <blockquote className="border-l-2 border-[var(--c-border-control)] pl-3 text-[length:var(--text-ui-small-size)] italic text-[var(--c-text)]">
              Cita dentro del editor con barra lateral neutra sin caja.
            </blockquote>
            <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)]">
              <div className="flex items-center justify-between border-b border-[var(--c-border)] px-3 py-1.5 text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                <span className="font-semibold">Tarjeta de estudio</span>
                <span className="rounded-full bg-[var(--c-raised)] px-2 py-0.5 text-[var(--c-text)]">Repaso</span>
              </div>
              <div className="p-3 text-[length:var(--text-ui-small-size)]">
                Cuerpo con <code>--radius-lg</code> y cabecera separada por <code>border-b</code>.
              </div>
            </div>
            <div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)]">
              <div className={VIEW_ROW}>
                <span className="flex-1 text-[length:var(--text-ui-small-size)] font-medium">Guardado automático</span>
                <Switch label="Activo" checked onChange={() => {}} />
              </div>
              <div className={VIEW_ROW}>
                <span className="flex-1 text-[length:var(--text-ui-small-size)] font-medium">Tema por defecto</span>
                <Chip>Claro</Chip>
              </div>
            </div>
          </div>
        </Both>

        <div className="mb-7">
          <SubSectionHeader
            title="Mapa de módulos verticales"
            description="Scream Architecture: cada módulo expone únicamente su API pública en index.ts y su capa visual en /ui."
          />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {MODULES_MAP.map((m) => (
              <div
                key={m.name}
                className="flex flex-col gap-0.5 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-3 shadow-[var(--elevation-1)]"
              >
                <code className="font-[family-name:var(--font-mono)] text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-accent)]">
                  {m.name}
                </code>
                <span className="text-[length:var(--text-note-size)] leading-relaxed text-[var(--c-text-muted)]">{m.role}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-8">
          <div>
            <SubSectionHeader
              title="Puertas de gobernanza automática"
              description="Pruebas que impiden regresiones visuales o arquitectónicas."
            />
            <SpecTable>
              <thead>
                <tr>
                  <SpecTh>Prueba / Archivo</SpecTh>
                  <SpecTh>Alcance</SpecTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--c-border)]">
                {GOVERNANCE_RULES.map((g) => (
                  <tr key={g.rule} className="hover:bg-[var(--c-raised)]">
                    <SpecTd>
                      <CopyPill text={`${g.target}${g.rule}`} display={g.rule} />
                    </SpecTd>
                    <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{g.desc}</SpecTd>
                  </tr>
                ))}
              </tbody>
            </SpecTable>
          </div>

          <div>
            <SubSectionHeader
              title="Excepciones registradas"
              description="Documentadas en guia-de-estilo.md; las líneas base solo pueden encogerse."
            />
            <SpecTable>
              <thead>
                <tr>
                  <SpecTh>Archivo / Caso</SpecTh>
                  <SpecTh>Regla</SpecTh>
                  <SpecTh>Motivo</SpecTh>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--c-border)]">
                {EXCEPTIONS_REF.map((ex) => (
                  <tr key={ex.file} className="hover:bg-[var(--c-raised)]">
                    <SpecTd><code className="font-[family-name:var(--font-mono)] text-[length:var(--text-label-size)] font-semibold">{ex.file}</code></SpecTd>
                    <SpecTd><Chip tone="warning">{ex.rule}</Chip></SpecTd>
                    <SpecTd className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{ex.reason}</SpecTd>
                  </tr>
                ))}
              </tbody>
            </SpecTable>
          </div>
        </div>
      </section>

      <section aria-label="Íconos" className="mb-8">
        <SectionHeader
          id="iconos"
          eyebrow="B.4 · Guías de iconografía"
          title="Íconos"
          description="Un solo conjunto de trazo (1.75 hasta 20 px; 1.5 desde 24 px), heredan currentColor. Regla: un significado = un ícono. Haz clic en cualquier ícono para copiar su JSX."
          aside={
            <div className="w-60">
              <Input
                aria-label="Filtrar íconos"
                placeholder="Filtrar íconos…"
                value={iconQuery}
                onChange={(e) => setIconQuery(e.target.value)}
              />
            </div>
          }
        />
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {iconEntries.map((n) => {
            const isCopied = copiedIcon === n;
            return (
              <li key={n}>
                <PlainButton
                  onClick={() => handleCopyIcon(n)}
                  aria-label={`Copiar ícono ${n}`}
                  className={cx(
                    "flex w-full items-center gap-2.5 rounded-[var(--radius-md)] border px-3 py-2.5 text-left text-[length:var(--text-ui-small-size)] shadow-[var(--elevation-1)] transition-colors duration-[var(--motion-fast)]",
                    isCopied
                      ? "border-[var(--c-success)] bg-[var(--chip-success-bg)] text-[var(--chip-success-fg)]"
                      : "border-[var(--c-border)] bg-[var(--c-card)] text-[var(--c-text)] hover:border-[var(--c-border-control)] hover:bg-[var(--c-raised)]",
                  )}
                >
                  <Icon name={isCopied ? "check" : n} size={20} />
                  <code className="min-w-0 flex-1 truncate font-[family-name:var(--font-mono)]">{n}</code>
                </PlainButton>
              </li>
            );
          })}
        </ul>
        {iconEntries.length === 0 && (
          <p className="mt-4 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
            Ningún ícono coincide con «{iconQuery}».
          </p>
        )}
      </section>
    </div>
  );
}
