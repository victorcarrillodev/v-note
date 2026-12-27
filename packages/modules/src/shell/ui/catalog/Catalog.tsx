import { useState, type ReactNode } from "react";
import { colors, typography, spacing, radii, motion, layers, sizes, chips, themes } from "@vnote/shared/design";
import { iconMap, type IconName } from "@vnote/shared/design";
import { Icon } from "@vnote/shared/design";
import { Button } from "@vnote/shared/design";
import { IconButton } from "@vnote/shared/design";
import { TextField, TextArea, Select, Input, AreaInput, FilePicker, Slider, PlainButton } from "@vnote/shared/design";
import { AccentPicker, Checkbox, Switch, Segmented, SwatchGrid, VIVID_ACCENTS, accentSwatch } from "@vnote/shared/design";
import { Chip, ChipList } from "@vnote/shared/design";
import { Tabs } from "@vnote/shared/design";
import { Card, CountBadge, Progress, ListRow } from "@vnote/shared/design";
import { ILLUSTRATIONS, Illustration, type IllustrationName } from "@vnote/shared/design";
import { Skeleton } from "@vnote/shared/design";
import { InlineAlert } from "@vnote/shared/design";
import { Menu } from "@vnote/shared/design";
import { Popover } from "@vnote/shared/design";
import { ActionBar, ColorInput, Disclosure, EmptyState, FloatingToolbar, Radio, SettingsSection, Tooltip } from "@vnote/shared/design";
import { Dialog, FullScreenDialog, Lightbox } from "@vnote/shared/design";
import { ConfirmDialog } from "@vnote/shared/design";
import { SidePanel, SplitButton } from "@vnote/shared/design";
import { ChoiceMenu, ContextMenu, Drawer, ProgressIndicator, ScrollRegion, ViewLayout, ViewSection } from "@vnote/shared/design";
import { createToastStore } from "@vnote/shared/feedback";
import { ToastViewport } from "@vnote/shared/feedback";

/** Superficie con el tema indicado: muestra el mismo contenido en claro y en oscuro (los selectores de tema también aplican a elementos anidados). */
function Surface({ theme, children }: { theme: (typeof themes)[number]; children: ReactNode }) {
  return <div data-theme={theme} className="rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-canvas)] p-4 text-[var(--c-text)]"><p className="mb-2 text-[length:var(--text-label-size)] font-semibold uppercase text-[var(--c-text-muted)]">{theme === "light" ? "Claro" : "Oscuro"}</p>{children}</div>;
}
function Both({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="mb-6">
      <h3 className="mb-2 text-[length:var(--text-component-size)] font-semibold">{name}</h3>
      <div className="grid gap-4 md:grid-cols-2">{themes.map((t) => <Surface key={t} theme={t}>{children}</Surface>)}</div>
    </div>
  );
}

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

export function Catalog() {
  const [seg, setSeg] = useState("a");
  const [on, setOn] = useState(true);
  const [tab, setTab] = useState("table");
  const [text, setText] = useState("");
  return (
    <main id="contenido" className="mx-auto max-w-6xl p-8 text-[var(--c-text)]">
      <h1 className="mb-6 text-[length:var(--text-page-title-size)] font-bold">Catálogo de componentes</h1>

      <section aria-label="Colores" className="mb-10">
        <h2 className="mb-3 text-[length:var(--text-h2-size)] font-semibold">Colores</h2>
        <ul className="grid gap-2 md:grid-cols-2">
          {Object.entries(colors).map(([name, v]) => (
            <li key={name} className="flex items-center gap-3 text-[length:var(--text-ui-small-size)]">
              <span className="flex w-52 shrink-0 gap-1">
                <span aria-hidden="true" style={{ background: v.light }} className="h-6 w-6 rounded border border-[var(--c-border)]" />
                <span aria-hidden="true" style={{ background: v.dark }} className="h-6 w-6 rounded border border-[var(--c-border)]" />
              </span>
              <span className="font-medium">{name}</span>
              <code className="text-[var(--c-text-muted)]">{v.light}</code>
              <code className="text-[var(--c-text-muted)]">{v.dark}</code>
            </li>
          ))}
        </ul>
        <h3 className="mb-1 mt-4 font-semibold">Chips semánticos</h3>
        <div className="flex flex-wrap gap-2">{(Object.keys(chips) as (keyof typeof chips)[]).map((k) => <Chip key={k} tone={k}>{k}</Chip>)}</div>
      </section>

      <section aria-label="Tipografía" className="mb-10">
        <h2 className="mb-3 text-[length:var(--text-h2-size)] font-semibold">Tipografía</h2>
        {Object.entries(typography).map(([n, l]) => (
          <p key={n} className="mb-1 flex items-baseline gap-3">
            <code className="w-28 shrink-0 text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{n}</code>
            <span style={{ fontSize: l.size, lineHeight: `${l.line}px`, fontWeight: l.weight }}>{`${n} ${l.size}/${l.line}`}</span>
          </p>
        ))}
      </section>

      <section aria-label="Espaciado, radios y capas" className="mb-10">
        <h2 className="mb-3 text-[length:var(--text-h2-size)] font-semibold">Espaciado, radios y capas</h2>
        <p>Espaciado: {spacing.join(" · ")} px</p>
        <ul className="my-2 flex flex-wrap gap-3">{Object.entries(radii).map(([n, r]) => <li key={n} className="flex items-center gap-1"><span aria-hidden="true" style={{ borderRadius: Math.min(r, 20) }} className="inline-block h-6 w-6 border border-[var(--c-border-control)]" /><code>{n}</code> {r}px</li>)}</ul>
        <ul className="my-2 flex flex-wrap gap-3">{Object.entries(motion).map(([n, ms]) => <li key={n}><code>{n}</code> {ms} ms</li>)}</ul>
        <ul className="my-2 flex flex-wrap gap-3">{Object.entries(layers).map(([n, z]) => <li key={n}><code>{n}</code> {z}</li>)}</ul>
        <ul className="my-2 flex flex-wrap gap-3">{Object.entries(sizes).map(([n, v]) => <li key={n}><code>{n}</code> {v}px</li>)}</ul>
      </section>

      <section aria-label="Íconos" className="mb-10">
        <h2 className="mb-3 text-[length:var(--text-h2-size)] font-semibold">Íconos</h2>
        <ul className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {(Object.keys(iconMap) as IconName[]).map((n) => <li key={n} className="flex items-center gap-2"><Icon name={n} size={20} /><code>{n}</code></li>)}
        </ul>
      </section>

      <section aria-label="Avisos temporales" className="mb-10">
        <h2 className="mb-3 text-[length:var(--text-h2-size)] font-semibold">Avisos temporales</h2>
        <ToastDemo />
      </section>

      <section aria-label="Componentes" className="mb-10">
        <h2 className="mb-3 text-[length:var(--text-h2-size)] font-semibold">Componentes</h2>
        <Both name="Botón">
          <div className="flex flex-wrap gap-2">
            <Button variant="primary">Principal</Button><Button>Secundario</Button><Button variant="ghost">Fantasma</Button><Button variant="danger">Peligro</Button>
            <Button disabled>Deshabilitado</Button><Button variant="primary" loading>Guardando</Button><Button size="sm">Pequeño</Button>
          </div>
          <p className="mt-1 text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">estado: carga</p>
        </Both>
        <Both name="Botón de ícono"><div className="flex gap-2"><IconButton icon="settings" label="Ajustes" /><IconButton icon="delete" label="Eliminar" disabled /></div></Both>
        <Both name="Campo de texto"><div className="flex flex-col gap-2"><TextField label="Nombre" value={text} onChange={setText} /><TextField label="Con error" value="x" onChange={() => {}} error="Este campo no es válido" /></div></Both>
        <Both name="Área de texto"><TextArea label="Notas" value="" onChange={() => {}} /></Both>
        <Both name="Campo sin etiqueta"><div className="flex flex-col gap-2"><Input aria-label="Buscar" placeholder="Buscar…" value="" onChange={() => {}} /><Input inline aria-label="Celda" value="En celda" onChange={() => {}} /><AreaInput aria-label="Nota rápida" rows={2} value="" onChange={() => {}} /></div></Both>
        <Both name="Selector de archivo"><FilePicker label="Elegir archivo" accept=".txt" onFiles={() => {}} /></Both>
        <Both name="Deslizador"><Slider ariaLabel="Altura" min={0} max={100} value={40} onChange={() => {}} /></Both>
        <Both name="Botón sin estilo"><PlainButton className="rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] px-3 py-1">Miniatura clicable</PlainButton></Both>
        <Both name="Selector"><Select label="Tipo" value="a" onChange={() => {}} options={[{ value: "a", label: "Uno" }, { value: "b", label: "Dos" }]} /></Both>
        <Both name="Casilla"><div className="flex flex-col gap-1"><Checkbox label="Marcada" checked onChange={() => {}} /><Checkbox label="Sin marcar" checked={false} onChange={() => {}} /></div></Both>
        <Both name="Interruptor"><Switch label="Ancho completo" checked={on} onChange={setOn} /></Both>
        <Both name="Cuadrícula de muestras"><div className="w-72"><SwatchGrid label="Color" value={VIVID_ACCENTS[0]} onChange={() => {}} items={VIVID_ACCENTS.slice(0, 22).map((v, i) => ({ value: v, label: `Vivo ${i + 1}`, color: accentSwatch(v) }))} /></div></Both>
        <Both name="Selector de acento"><div className="w-80 max-w-full"><AccentPicker value={VIVID_ACCENTS[0]} onChange={() => {}} /></div></Both>
        <Both name="Control segmentado"><Segmented label="Densidad" value={seg} onChange={setSeg} options={[{ value: "a", label: "Cómoda" }, { value: "b", label: "Compacta" }]} /></Both>
        <Both name="Etiqueta"><div className="flex flex-wrap gap-2"><Chip>Neutra</Chip><Chip tone="info">Info</Chip><Chip tone="success" onRemove={() => {}} removeLabel="Quitar éxito">Éxito</Chip><ChipList chips={[{ id: "1", label: "Uno" }, { id: "2", label: "Dos" }, { id: "3", label: "Tres" }]} max={1} moreLabel={(n) => `+${n}`} /></div></Both>
        <Both name="Pestañas"><Tabs label="Vistas" value={tab} onChange={setTab} tabs={[{ value: "table", label: "Tabla" }, { value: "board", label: "Tablero" }]} /></Both>
        <Both name="Tarjeta"><Card>{sample("Contenido de tarjeta")}<span className="ml-2"><CountBadge value={120} /></span></Card></Both>
        <Both name="Progreso"><div className="flex flex-col gap-2"><Progress label="Progreso conocido" value={40} /><Progress label="Progreso sin valor" /></div></Both>
        <Both name="Fila de lista"><div><ListRow>Normal</ListRow><ListRow selected>Seleccionada</ListRow></div></Both>
        <Both name="Ilustraciones"><div className="flex gap-4 text-[var(--c-text-muted)]">{(Object.keys(ILLUSTRATIONS) as IllustrationName[]).map((n) => <Illustration key={n} name={n} size={64} />)}</div></Both>
        <Both name="Esqueleto"><Skeleton height={20} width={160} /></Both>
        <Both name="Aviso en línea"><div className="flex flex-col gap-2"><InlineAlert tone="info">Solo lectura</InlineAlert><InlineAlert tone="error" title="No se pudo respaldar" action={{ label: "Reintentar", onClick: () => {} }}>El token no es válido.</InlineAlert></div></Both>
        <Both name="Menú"><Menu label="Más acciones" items={[{ label: "Renombrar", icon: "edit", onSelect: () => {} }, { label: "Eliminar", icon: "delete", onSelect: () => {}, danger: true }]} /></Both>
        <Both name="Botón dividido"><SplitButton label="Agregar" onClick={() => {}} menuLabel="Elegir dónde agregar" items={[{ label: "Esta página", onSelect: () => {} }, { label: "Global", onSelect: () => {} }]} /></Both>
        <Both name="Popover"><Popover trigger={<Button>Abrir popover</Button>}><p>Contenido del popover</p></Popover></Both>
        <Both name="Modal"><ModalDemo /></Both>
        <Both name="Confirmación destructiva"><p className="text-[length:var(--text-ui-size)]">Se abre desde «Abrir confirmación» del modal.</p></Both>
        <Both name="Panel lateral"><p className="text-[length:var(--text-ui-size)]">Se abre desde «Abrir panel» del modal.</p></Both>
        <Both name="Barra de acciones"><div className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)]"><ActionBar end={<Button size="sm">Editar</Button>}><Segmented compact label="Forma" value={seg} onChange={setSeg} options={[{ value: "a", label: "Texto" }, { value: "b", label: "Tarjeta" }]} /></ActionBar></div></Both>
        <Both name="Barra flotante"><div className="relative h-28 [transform:translateZ(0)]"><FloatingToolbar x={8} y={0} label="Opciones de la liga"><Segmented compact label="Forma" value={seg} onChange={setSeg} options={[{ value: "a", label: "Texto" }, { value: "b", label: "Mención" }]} /><Button size="sm">Abrir</Button></FloatingToolbar></div></Both>
        <Both name="Estado vacío"><EmptyState title="Sin resultados" description="Prueba con otra búsqueda." action={<Button>Limpiar búsqueda</Button>} /></Both>
        <Both name="Sección de ajustes"><SettingsSection title="Ligas" description="Cómo se muestran las ligas web."><Switch label="Obtener vista previa" checked={on} onChange={setOn} /></SettingsSection></Both>
        <Both name="Desplegable"><Disclosure summary="Más opciones"><p className="text-[length:var(--text-ui-size)]">Contenido oculto por defecto.</p></Disclosure></Both>
        <Both name="Botón de opción"><div className="flex gap-3"><Radio name="catalogo-radio" checked onChange={() => {}} ariaLabel="Opción marcada" /><Radio name="catalogo-radio" checked={false} onChange={() => {}} ariaLabel="Opción sin marcar" /></div></Both>
        <Both name="Selector de color"><ColorInput label="Acento" value={colors.accent.light} onChange={() => {}} /></Both>
        <Both name="Menú de opción"><ChoiceMenu label="Orden" value={seg} onChange={setSeg} options={[{ value: "a", label: "Por nombre" }, { value: "b", label: "Por fecha" }]} /></Both>
        <Both name="Menú contextual"><ContextMenu items={[{ label: "Copiar", icon: "edit", onSelect: () => {} }, "separator", { label: "Eliminar", icon: "delete", onSelect: () => {}, danger: true }]}><div className="rounded-[var(--radius-md)] border border-dashed border-[var(--c-border)] p-4">Clic derecho aquí</div></ContextMenu></Both>
        <Both name="Cajón"><p className="text-[length:var(--text-ui-size)]">Se abre desde «Abrir cajón» del modal.</p></Both>
        <Both name="Indicador de progreso"><div className="flex flex-col gap-2"><ProgressIndicator label="Exportando" done={3} total={10} cancelLabel="Cancelar" onCancel={() => {}} delayMs={0} /><ProgressIndicator label="Preparando" done={0} total={0} cancelLabel="Cancelar" delayMs={0} /></div></Both>
        <Both name="Región desplazable"><ScrollRegion label="Tabla ancha de ejemplo"><div className="flex w-max gap-2">{Array.from({ length: 12 }, (_, i) => <Card key={i}>{sample(`Columna ${i + 1}`)}</Card>)}</div></ScrollRegion></Both>
        <Both name="Vista y sección"><ViewLayout title="Tareas" description="Vista de ejemplo." actions={<Button size="sm">Nueva</Button>} className="!p-0"><ViewSection title="Hoy" hint="2 pendientes"><ListRow>Repasar redes</ListRow></ViewSection></ViewLayout></Both>
        <Both name="Menú con opciones"><Menu label="Archivo" icon="collapse" items={[{ label: "Independiente", checked: false, onSelect: () => {} }, "separator", { label: "main.py", hint: "Python · 3 fragmentos", checked: true, onSelect: () => {} }, { label: "util.js", hint: "JavaScript · 1 fragmento", checked: false, onSelect: () => {} }, "separator", { label: "Dividir en el cursor", disabled: true, onSelect: () => {} }]} /></Both>
        <Both name="Pestañas con cambios"><Tabs label="Archivos" value={tab} onChange={setTab} onEdit={() => {}} tabs={[{ value: "table", label: "main.py", changed: "con cambios" }, { value: "board", label: "util.js" }]} /></Both>
        <Both name="Vista a pantalla completa"><FullScreenDemo /></Both>
        <Both name="Tooltip"><Tooltip label="Ayuda breve"><Button>Pasa el cursor</Button></Tooltip></Both>
      </section>
    </main>
  );
}
