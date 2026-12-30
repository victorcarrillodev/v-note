# C. UI Kit — Biblioteca de componentes de v-note

> **Referencia técnica completa y autosuficiente** de los **49 controles públicos** de `@vnote/shared/design/controls/*`, más `ToastViewport`, `Icon`, `BrandLogo`, `Illustration` y 4 controles especializados de módulos, estructurada al estilo de la documentación de **Material UI**.
>
> - **Documentos hermanos:** [A. Design Tokens (`design-tokens.md`)](./design-tokens.md) · [B. Style Guide (`style-guide.md`)](./style-guide.md).
> - **Catálogo interactivo (solo desarrollo):** `apps/web/catalog.html` (`http://localhost:1440/catalog.html`).

---

## Tabla de contenidos

1. [Guía rápida: ¿qué componente necesito?](#1-guía-rápida-qué-componente-necesito)
2. [Contratos transversales y constantes de formulario](#2-contratos-transversales-y-constantes-de-formulario)
3. [Acciones (6)](#3-acciones-6)
4. [Formularios y entradas (15)](#4-formularios-y-entradas-15)
5. [Navegación y contenedores (8)](#5-navegación-y-contenedores-8)
6. [Estado y realimentación (9)](#6-estado-y-realimentación-9)
7. [Superficies emergentes y modales (12)](#7-superficies-emergentes-y-modales-12)
8. [Primitivos visuales (`Icon`, `BrandLogo`, `Illustration`)](#8-primitivos-visuales-icon-brandlogo-illustration)
9. [Controles especializados en módulos (4)](#9-controles-especializados-en-módulos-4)

---

## 1. Guía rápida: ¿qué componente necesito?

| Necesidad | Componente recomendado | Archivo |
|---|---|---|
| Acción estándar (máx. 1 primaria por vista) | `Button` | `controls/Button.tsx` |
| Acción solo con ícono | `IconButton` | `controls/IconButton.tsx` |
| Acción principal + variantes | `SplitButton` | `controls/SplitButton.tsx` |
| Pie de tarjeta o bloque | `ActionBar` | `controls/ActionBar.tsx` |
| Elegir entre 2–4 opciones | `Segmented` | `controls/controls.tsx` |
| Elegir entre muchas opciones | `Select` / `ChoiceMenu` | `controls/ChoiceMenu.tsx` |
| Texto corto o párrafo con etiqueta | `TextField` / `TextArea` | `controls/fields.tsx` |
| Ajuste inmediato binario | `Switch` | `controls/controls.tsx` |
| Confirmación dentro de formulario | `Checkbox` | `controls/controls.tsx` |
| Modal de formulario / confirmación destructiva | `Dialog` / `ConfirmDialog` | `controls/Dialog.tsx` |
| Panel paralelo no modal / cajón deslizable | `SidePanel` / `Drawer` | `controls/SidePanel.tsx` |
| Error persistente / aviso breve | `InlineAlert` / `ToastViewport` | `controls/InlineAlert.tsx` |

```tsx
import { Button, TextField, Dialog, InlineAlert, Icon } from "@vnote/shared/design";
import { ToastViewport, createToastStore } from "@vnote/shared/feedback";
```

---

## 2. Contratos transversales y constantes de formulario

- **7 estados obligatorios:** reposo, hover, activo, deshabilitado, error, carga y vacío (cuando aplique).
- **Foco neutro global:** ningún componente dibuja anillo ni contorno de acento (`outline: none`). Los campos de texto refuerzan su borde neutro a `--c-text-muted`; el contraste forzado del SO se respeta.
- **Temas y densidad:** cada componente funciona automáticamente en `light`, `dark`, las 10 paletas `data-palette` y `data-density="compact"`.
- **Coordinación de capas (`controls/modalStack.ts`):** los modales y cajones se apilan sobre `--z-dialog` (`60`); `Popover` (`+5`), `Tooltip` (`+8`) y `Menu`/`ChoiceMenu` (`+10`) quedan siempre por encima del modal activo.

### Constantes compartidas (`controls/formStyles.ts`)
- `SCRIM`: `"fixed inset-0 z-[var(--z-scrim)] bg-[var(--c-scrim)]"`
- `FIELD`: `"flex flex-col gap-1 text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text)]"`
- `INPUT`: `"h-8 w-full rounded-[var(--radius-md)] border border-[var(--c-border-control)] bg-[var(--c-card)] px-2.5 outline-none transition-colors duration-[var(--motion-fast)] hover:border-[var(--c-text-muted)] ..."`
- `INPUT_INLINE`: variante flexible de `INPUT` (`min-w-0 flex-1 basis-40`)
- `MUTED`: `"text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]"`

---

## 3. Acciones (6)

| Componente | Archivo | Props clave y valores por defecto | Anatomía (borde / radio / alto) | Estados y contrato ARIA / Teclado |
|---|---|---|---|---|
| `Button` | `controls/Button.tsx` | `variant="secondary"` (`primary`/`secondary`/`ghost`/`danger`), `size="md"` (`md`/`sm`), `loading=false`, `disabled` | Sin borde · `rounded-[var(--radius-base)]` (`4px`) · `h-8` (`32px`) / `h-7` (`28px`) | `loading` conserva texto oculto y superpone spinner con `aria-busy="true"`; `disabled` con `opacity-50` y `cursor-not-allowed`. Máx. 1 `primary` por vista. |
| `PlainButton` | `controls/Button.tsx` | `className`, `onClick`, atributos HTML de botón | Sin estilo propio (`type="button"`) | Base para miniaturas, muestras de color, píldoras y filas interactivas estilizadas con tokens. |
| `IconButton` | `controls/IconButton.tsx` | `icon`, `label` (obligatorio), `disabled`, `aria-pressed` | Sin borde · `rounded-[var(--radius-base)]` · `32×32 px` | Lanza error si `label` está vacío. Envuelto automáticamente en `Tooltip`. |
| `SplitButton` | `controls/SplitButton.tsx` | `label`, `menuLabel`, `items`, `variant="secondary"`, `className`, `onClick` | `Button size="sm"` + `Menu` con estilo por variante unidos con `gap-px` | Acción principal inmediata + flecha con menú de variantes. |
| `ActionBar` | `controls/ActionBar.tsx` | `children` (izq.), `end` (der.) | `border-t --c-border`, `bg --c-raised`, `px-3 py-2` | Pie de tarjeta o bloque con ajuste `flex-wrap`. |
| `FloatingToolbar` | `controls/FloatingToolbar.tsx` | `x`, `y`, `label`, `role="toolbar"`, `above`, `offset` | `border --c-border`, `rounded-[var(--radius-lg)]`, `--elevation-3`, `z --z-menu` | `onMouseDown` evita robar foco del editor salvo en controles de texto. Ancho máx. `360px`. |

```tsx
<Button variant="primary" loading={saving} onClick={save}>
  Guardar cambios
</Button>
<IconButton icon="settings" label="Ajustes" onClick={openSettings} />
<ActionBar end={<Button size="sm">Editar</Button>}>
  <Segmented compact label="Forma" value={mode} onChange={setMode} options={options} />
</ActionBar>
```

---

## 4. Formularios y entradas (15)

| Componente | Archivo | Props clave y valores por defecto | Anatomía (borde / radio / alto) | Estados y contrato ARIA / Teclado |
|---|---|---|---|---|
| `TextField` | `controls/fields.tsx` | `label`, `value`, `onChange`, `error`, `type="text"`, `placeholder`, `disabled`, `spellCheck` | `border --c-border-control`, `rounded-[var(--radius-md)]`, `h-8`, `bg --c-card` | Hover: `border --c-text-muted`. Focus: `border --c-text-muted` (si no es inválido). Error: `border-[var(--c-danger)]`, `aria-invalid`, `aria-describedby` y `<p role="alert">`. |
| `TextArea` | `controls/fields.tsx` | `label`, `value`, `onChange`, `error`, `placeholder` | Igual que `TextField`, `py-1`, 3–12 filas auto | Mismo contrato de error (`border-[var(--c-danger)]`, `aria-invalid`, `role="alert"`). |
| `Input` | `controls/fields.tsx` | `inline=false`, `bare=false`, `aria-label` | Estándar: igual a `INPUT`. `inline`: `h-7`, `rounded-[var(--radius-xs)]`, `border-transparent` | En `inline`: hover `border --c-border`, focus `border --c-text-muted`. `bare`: solo para envolturas (`SpellField`, código, LaTeX). |
| `AreaInput` | `controls/fields.tsx` | `bare=false`, `rows`, `aria-label` | Igual a `TextArea`, `resize-y` | Sin etiqueta propia; exige `aria-label`. |
| `Select` | `controls/fields.tsx` | `label`, `value`, `onChange`, `options`, `error` | Usa `Dropdown` (`ChoiceMenu`), `h-8`, `rounded-[var(--radius-md)]` | Error: `!border-[var(--c-danger)]`. |
| `ChoiceMenu` | `controls/ChoiceMenu.tsx` | `label`, `value`, `onChange`, `options`, `size="md"` (`md`/`sm`), `combobox`, `exactLabel` | Trigger: `border-control`, `h-8` (`sm`: `h-6`). Popup: `border --c-border`, `--elevation-3`, `z dialog+10` | Radix DropdownMenu no modal. Teclado completo, `RadioGroup` con `check`. |
| `Dropdown` *(interno)* | `controls/ChoiceMenu.tsx` | Wrapper de `<option>` → `ChoiceMenu` | Heredado de `ChoiceMenu` | Exento en `catalog.test.tsx` (sustituto drop-in de `<select>`). |
| `FilePicker` | `controls/fields.tsx` | `label`, `onFiles`, `accept`, `multiple`, `directory`, `size` | `Button` + `<input type="file" hidden tabIndex={-1}>` | Resetea `value` tras seleccionar para permitir elegir el mismo archivo dos veces. |
| `Checkbox` | `controls/controls.tsx` | `label`, `ariaLabel`, `checked`, `onChange`, `disabled=false` | `18×18 px` (`24 px` táctil), `rounded-[var(--radius-base)]`, `border-control` / `accent` | Forma + color (ícono `check` de 14 px). Área táctil `min-h-6` (`44 px` en táctil). |
| `Radio` | `controls/controls.tsx` | `name`, `checked`, `onChange`, `disabled=false`, `ariaLabel` | `18×18 px` (`24 px` táctil), `rounded-full`, `border-control` / `accent` | Círculo + punto central `size-2` cuando está marcado. |
| `Switch` | `controls/controls.tsx` | `label`, `checked`, `onChange`, `disabled=false`, `describedBy` | Píldora `h-5 w-9 rounded-full`, `border-control` / `accent` | Radix Switch para ajustes de efecto inmediato. |
| `Segmented` | `controls/controls.tsx` | `label`, `value`, `onChange`, `options`, `compact=false` | Contenedor `rounded-[var(--radius-base)] border-control p-0.5`; ítems `h-7` (`rounded-[var(--radius-xs)]`) | `role="radiogroup"`; flechas mueven selección; activo con `check` + peso. |
| `Slider` | `controls/controls.tsx` | `value`, `onChange`, `min`, `max`, `step=1`, `ariaLabel` | `<input type="range">` con `accent-[var(--c-accent)]` | Teclado con flechas nativas. |
| `ColorInput` | `controls/controls.tsx` | `label`, `value`, `onChange` | Muestra `size-8` (`44 px` táctil) `rounded-full border-control` + `Popover` | 16 `colorPresets` + campo hex validado de 6 dígitos (`border-[var(--c-danger)]` + `role="alert"`). |
| `SwatchGrid` | `controls/SwatchGrid.tsx` | `label`, `value`, `onChange`, `items`, `columns=12` | Muestras `rounded-full` con `aria-checked:outline` | `role="radiogroup"` con navegación por las 4 flechas y `Tooltip`. |
| `AccentPicker` | `controls/AccentPicker.tsx` | `value`, `onChange`, `allowDefault`, `colorStyle`, `onColorStyleChange` | Pestañas (`vivid`/`pastel`/`gradient`/`neutral`/`mine`) de 84 tonos | Máx. 64 guardados; soporta sólido y degradado (`#rrggbb~#rrggbb`). |

```tsx
<TextField
  label="Título de la página"
  value={title}
  onChange={setTitle}
  error={title.length < 3 ? "Escribe al menos 3 caracteres" : undefined}
/>
<ChoiceMenu
  label="Orden"
  value={sort}
  onChange={setSort}
  options={[{ value: "name", label: "Por nombre" }, { value: "date", label: "Por fecha" }]}
/>
```

---

## 5. Navegación y contenedores (8)

| Componente | Archivo | Props clave y valores por defecto | Borde / Radio / Elevación | Comportamiento y contrato |
|---|---|---|---|---|
| `Tabs` | `controls/Tabs.tsx` | `label`, `value`, `onChange`, `tabs`, `onEdit` | Lista `border-b --c-border`; activa `border-b-2 --c-accent` | Radix Tabs, flechas, auto-scroll horizontal, desvanecimiento lateral, `changed` y `F2`/doble clic. |
| `Card` | `controls/Card.tsx` | `children`, `className` | `border --c-border`, `rounded-[var(--radius-md)]`, `bg --c-card`, `p-4`, `--elevation-2` | Superficie agrupadora con transición suave. |
| `ListRow` | `controls/Card.tsx` | `children`, `selected=false`, `onClick` | `border-l-2` (`--c-accent` si `selected`), `rounded-[var(--radius-base)]`, `h-8` (`h-7` compacta) | Con `onClick` añade `role="button" tabIndex={0}` y activación con Enter/Espacio; seleccionada marca `aria-current="true"`. |
| `Disclosure` | `controls/Disclosure.tsx` | `summary`, `children` | `border --c-border`, `rounded-[var(--radius-md)]`, cuerpo con `border-t` | `<details>`/`<summary>` nativo; chevron gira 90° respetando `motion-reduce`. |
| `SettingsSection` | `controls/SettingsSection.tsx` | `title`, `description`, `children` | `border-b --c-border last:border-b-0`, `py-4` | `<section aria-labelledby>` con título y pila de controles. |
| `ScrollRegion` | `controls/ScrollRegion.tsx` | `label`, `children` | Sin borde | `ResizeObserver` + fade derecho; `role="region" tabIndex={0}`. |
| `ViewLayout` | `controls/ViewLayout.tsx` | `title`, `description`, `actions`, `width="reading"` | Sin borde; `max-w-[var(--size-reading-width)]` (`960px`) | Marco estándar de vistas secundarias. |
| `ViewSection` | `controls/ViewLayout.tsx` | `title`, `hint`, `actions`, `flush=false`, `children` | `border --c-border`, `rounded-[var(--radius-lg)]`, `bg --c-card` | Tarjeta de sección. Exporta `VIEW_ROW` (`border-b last:border-b-0`). |

---

## 6. Estado y realimentación (9)

| Componente | Archivo | Tonos / Props clave | Borde / Radio / Fondo | Accesibilidad y contrato |
|---|---|---|---|---|
| `Chip` | `controls/Chip.tsx` | `tone="neutral"` (`neutral`/`info`/`success`/`warning`/`error`), `onRemove`, `removeLabel` | Sin borde · `rounded-[var(--radius-xs)]` · `h-5` | Texto truncado; botón opcional «quitar» con `aria-label`. |
| `ChipList` | `controls/Chip.tsx` | `chips`, `max`, `moreLabel`, `tone` | Lista de `Chip` + botón `+N` | El botón `+N` abre un `Popover` con los chips restantes. |
| `CountBadge` | `controls/Card.tsx` | `value` (tope `99+`) | Sin borde · `rounded-full` · `bg --c-raised` | `min-w-5 px-1.5` con `tabular-nums`. |
| `Progress` | `controls/Card.tsx` | `label`, `value`, `max=100` | Sin borde · `h-2 rounded-full` · `bg --c-accent` | `role="progressbar"` determinado o indeterminado (`motion-reduce`). |
| `ProgressIndicator` | `controls/ProgressIndicator.tsx` | `label`, `done`, `total`, `cancelLabel`, `onCancel`, `delayMs=300` | Barra + `% tabular-nums` + `Button size="sm"` | Evita parpadeos en operaciones rápidas. |
| `Skeleton` | `controls/Skeleton.tsx` | `height`, `width` | Sin borde · `rounded-[var(--radius-base)]` · `bg --c-raised` | `aria-hidden="true"`, `animate-pulse motion-reduce:animate-none`. |
| `InlineAlert` | `controls/InlineAlert.tsx` | `tone` (`info`/`success`/`warning`/`error`), `title`, `action`, `onDismiss` | Sin borde · `rounded-[var(--radius-md)]` · `p-3` | Ícono + texto; `role="alert"` (`error`/`warning`) o `"status"`. Persistente. |
| `EmptyState` | `controls/EmptyState.tsx` | `icon`, `title`, `description`, `action` | Sin borde · centrado · máx. `360px` | `role="status"`; ícono de 24 px + guía + acción resolutiva. |
| `ToastViewport` | `packages/shared/src/feedback/ToastViewport.tsx` | `store` (`createToastStore`) | `border --c-border`, `rounded-[var(--radius-md)]`, `--elevation-3`, `z --z-toast` | Radix Toast abajo al centro; `pointer-events-none` en contenedor para no bloquear clics. |

---

## 7. Superficies emergentes y modales (12)

| Componente | Archivo | Anchos / Capas | Borde / Radio / Elevación | Foco y comportamiento |
|---|---|---|---|---|
| `Menu` | `controls/Menu.tsx` | `min-w-44` a `360px` · `z dialog+10` | `border --c-border`, `rounded-[var(--radius-md)]`, `--elevation-3` | No modal. Comparte `menuRow.tsx` (`separator`, `checked`, `hint`). |
| `ContextMenu` | `controls/ContextMenu.tsx` | `min-w-52` a `360px` · `z --z-menu` | `border --c-border`, `rounded-[var(--radius-md)]`, `--elevation-3` | Clic derecho, tecla Menú o `Mayús+F10`. |
| `Popover` | `controls/Popover.tsx` | Máx. `360px` (`wide`) · `z dialog+5` | `border --c-border`, `rounded-[var(--radius-md)]`, `--elevation-3` | Detección de colisiones, `Escape` devuelve foco sin reabrir tooltip. |
| `Tooltip` | `controls/Tooltip.tsx` | `z dialog+8` | Sin borde · `rounded-[var(--radius-base)]` · `bg --c-text text --c-canvas` | 500 ms con ratón; instantáneo con teclado; oculto durante arrastre. |
| `TooltipProvider` *(interno)* | `controls/Tooltip.tsx` | Compatibilidad | — | Exento en `catalog.test.tsx`; cada `Tooltip` ya incluye su proveedor. |
| `Dialog` | `controls/Dialog.tsx` | `s` (`400`), `m` (`520`), `l` (`720`) · `z --z-dialog` | `border --c-border`, footer `border-t`, `rounded-[var(--radius-lg)]`, `--elevation-4` | Foco inicial en primer campo; atrapado y devuelto; `dirty` abre `ConfirmDialog`. |
| `ConfirmDialog` | `controls/ConfirmDialog.tsx` | `400px` · `z --z-dialog` | `border --c-border`, `rounded-[var(--radius-lg)]`, `--elevation-4` | Radix AlertDialog (`data-dialog-content` con `v-dialog-in`). Foco inicial en **Cancelar**; clic en velo NO cierra. |
| `Drawer` | `controls/Drawer.tsx` | `m` (`380`), `l` (`560`) · `z --z-dialog` | `border-l` + cabecera `border-b`, `--elevation-4` | Desliza desde derecha; `modal={true}` o `{false}`; respeta `data-handles-escape`. |
| `SidePanel` | `controls/SidePanel.tsx` | `380px` · `z --z-dialog` | `border-l --c-border`, `bg --c-sidebar`, `--elevation-3` | NO modal (`role="complementary"`); en `≥ 1 280 px` desplaza `#contenido`. |
| `FullScreenDialog` | `controls/FullScreenDialog.tsx` | `100 %` ventana · `z --z-dialog` | Sin borde · `bg --c-canvas` | Aísla atajos globales (`stopPropagation`), título `sr-only`. |
| `Lightbox` | `controls/Lightbox.tsx` | `100 %` ventana · `z --z-dialog` | Toolbar `rounded-[var(--radius-md)]` `--elevation-2`; imagen `--elevation-4` | Zoom `1×–8×`, arrastre, flechas izq./der., `+`/`-`/`0`, Escape o clic fondo. |
| `AlertWindow` | `controls/AlertWindow.tsx` | `100 %` ventana nativa · `bg --c-canvas` | Sin borde · `p-3` | `role="alertdialog"`, `useId()`, título/descripción/aviso/acciones y cierre con Escape. |
| `ExpandableFrame` | `controls/ExpandableFrame.tsx` | En línea / `fixed inset-0` · `z --z-sidebar-overlay` | `rounded-[var(--radius-lg)]`, `border --c-border` | Amplía sin desmontar su contenido; `inert`, bloqueo de scroll, trampa de foco y Escape. |

```tsx
<Dialog
  open={open}
  onOpenChange={setOpen}
  title="Crear tarea"
  dirty={isDirty}
  footer={<Button variant="primary" onClick={save}>Guardar</Button>}
>
  <TextField label="Título" value={title} onChange={setTitle} />
</Dialog>

<ConfirmDialog
  open={confirmOpen}
  onOpenChange={setConfirmOpen}
  title="¿Eliminar definitivamente?"
  description="Esta acción no se puede deshacer."
  confirmLabel="Eliminar"
  cancelLabel="Cancelar"
  onConfirm={remove}
/>
```

---

## 8. Primitivos visuales (`Icon`, `BrandLogo`, `Illustration`)

| Primitivo | Archivo | Props | Notas |
|---|---|---|---|
| `Icon` | `Icon.tsx` | `name: IconName`, `size=16..24` | Trazo `1.75` ≤ `20px`, `1.5` ≥ `24px`; hereda `currentColor`. Mapa único en `iconMap.ts`. |
| `BrandLogo` | `BrandLogo.tsx` | `brand: "google-drive" \| "dropbox" \| "github"`, `size`, `title` | Único lugar autorizado con SVG de terceros. |
| `Illustration` | `Illustration.tsx` | `name: IllustrationName`, `size` | 6 ilustraciones (`pages`, `trash`, `table`, `calendar`, `reminders`, `search`), `viewBox="0 0 96 96"`. |

---

## 9. Controles especializados en módulos (4)

| Control | Ubicación | Descripción y tokens |
|---|---|---|
| `DateInput` | `packages/modules/src/editor/page/ui/DateInput.tsx` | `<input type="date\|datetime-local\|time">` nativo unido a botón calendario/reloj (`border border-l-0 --c-border-control`) con `Popover` mensual (`monthGrid`) y `ChoiceMenu` de horas/minutos. Variantes `md`, `sm` (`h-6`) y `compact`. |
| `SpellField` | `packages/modules/src/spellcheck/ui/SpellField.tsx` | Envuelve `Input`/`AreaInput` con `bare` + capa espejo transparente (`vn-spellfield-mirror`) para dibujar subrayados ortográficos y abrir `SpellMenu` con clic derecho o `Ctrl+.`. |
| `CommandPalette` | `packages/modules/src/palette/ui/CommandPalette.tsx` | Sobre `cmdk` usando `SCRIM`, chips de filtro (`border --c-border-control` / activo `border --c-accent`) e ítems activos con `border-l-2 --c-accent`. |
| `AppShell` | `packages/modules/src/settings/ui/layout/AppShell.tsx` | Marco persistente (`aside` `240px`, `header` `44px`, `main#contenido`, overlay `< 1 040 px`). |
