# Propuesta de diseño UI/UX — Spec 018 §6: Sticky notes (grupos y colores)

**Alcance:** RF-72 a RF-93 (`packages/modules/src/stickies/ui/*`, `packages/shared/src/design/` y `AccentPicker`).  
**Principios aplicados:** `@vnote/shared/design`, sin valores sueltos (`coherence.test.ts`, `looseValues.test.ts`), sin indicador de foco con acento (`pointerFocus.test.ts`), contraste AA en ambos temas (RF-87, RF-93) y soporte de `prefers-reduced-motion`.

---

## Evaluación de la interfaz actual

| Gravedad | Hallazgo | Archivo |
|---|---|---|
| **Alta** | Los grupos en el lienzo son rectángulos estáticos con fondo `--block-*-bg` y borde punteado; no tienen tirador de redimensión, contador ni colapso, y no encapsulan ni reciben notas al soltar. | `packages/modules/src/stickies/ui/StickyCanvas.tsx` |
| **Alta** | Las paletas usan solo 7 colores apagados (`--block-*-bg`) renderizados inline; no permiten elegir paletas vivas/pastel/degradados ni colores propios, ni distinguir contraste AA sobre colores saturados. | `packages/modules/src/stickies/ui/StickyColorPicker.tsx` |
| **Media** | `StickyGrid` solo agrupa por «Fijadas» y «Otras»; ignora por completo los grupos del tablero. | `packages/modules/src/stickies/ui/StickyGrid.tsx` |
| **Media** | `AccentPicker` permite guardar y borrar un color en «Míos», pero no permite nombrarlo ni editar/renombrar los ya guardados. | `packages/modules/src/content/pages/ui/options/AccentPicker.tsx` |
| **Baja** | No existe selección múltiple de notas en el lienzo para agruparlas en un paso (RF-80). | `packages/modules/src/stickies/ui/StickyCanvas.tsx` |

---

## 1. Contenedor de grupo en lienzo (`StickyCanvas.tsx`)

### Estructura y tokens
Contenedor `<section data-testid={`sticky-group-${g.id}`}>` posicionado absolutamente con `rounded-[var(--radius-lg)] border border-[var(--c-border-control)] bg-[var(--c-card)] shadow-[var(--elevation-1)]`.

- **Cabecera (`header`):** fondo ligeramente teñido con el color del grupo (`color-mix(in srgb, <stop1> 18%, var(--c-card))`, o gradiente suave si es degradado) y borde inferior `border-b border-[var(--c-border)]` cuando está expandido:
  - **Asa de arrastre:** `<span className="vn-grab inline-flex h-6 w-6 items-center justify-center text-[var(--c-text-muted)]" ...><Icon name="drag" size={14} /></span>` (mueve el grupo junto con todas sus notas, RF-73).
  - **Botón colapsar/expandir:** `IconButton` con `icon={g.collapsed ? "expand" : "collapse"}` y `aria-expanded={!g.collapsed}` (`label` accesible «Expandir grupo» / «Colapsar grupo»).
  - **Título editable:** `Input bare` con `aria-label={t("stickies.canvas.groupTitle")}` y tipografía `text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text)]`.
  - **Contador:** `<CountBadge value={groupNotes.length} />` (de `@vnote/shared/design`, tope visual `99+`).
  - **Popover de color:** `Popover` anclado a un `PlainButton` circular (24 × 24 px, `rounded-full border border-[var(--c-border-control)]`) que muestra el color actual del grupo y abre el selector compartido (sin interruptor de estilo «Lleno/Con panel», RF-86).
  - **Botón borrar:** `IconButton` (`icon="close"` o `"delete"`, `label={t("stickies.canvas.deleteGroup")}`). Al borrar, libera las notas en su posición actual (RF-79) sin modal de confirmación.
- **Cuerpo (solo visible si `!g.collapsed`):**
  - Tinte suave sobre `--c-card`: `color-mix(in srgb, <stop1> 8%, var(--c-card))` para mantener legibilidad de las notas encima en tema claro y oscuro.
  - **Tirador de redimensión (esquina inferior derecha):** `<span role="separator" aria-label={t("stickies.canvas.resize")} className="vn-resize-nwse absolute bottom-1 right-1 flex h-6 w-6 items-center justify-center rounded-[var(--radius-xs)] text-[var(--c-text-muted)] opacity-0 transition-opacity duration-[var(--motion-fast)] motion-reduce:transition-none group-hover:opacity-100 group-focus-within:opacity-100">` con `<Icon name="expand" size={14} />`. Objetivo ≥ 24 × 24 px.
- **Estado colapsado (`g.collapsed === true`):**
  - El contenedor adopta altura automática (`height: "auto"`), oculta el cuerpo y el tirador de redimensión, y oculta las notas con `note.groupId === g.id`.

### Teclado y lector de pantalla
- Menú de la nota (`Menu` en `StickyCard.tsx`): agrega submenú o acciones «Mover a grupo…» (lista de grupos del tablero) y «Quitar del grupo» (si `note.groupId !== null`), cumpliendo RF-75 y RF-84.
- En el grupo, Tab recorre: botón colapsar/expandir → campo título → muestra de color → botón borrar.

---

## 2. Retroalimentación al arrastrar una nota (`StickyCanvas.tsx`)

Cuando `dragRef.current.kind === "note-move"` y el puntero cruza el área de un grupo expandido (`targetGroupId`):

- **Grupo destino:** borde sólido `border-2 border-[var(--c-accent)]`, elevación `shadow-[var(--elevation-2)]` y fondo del cuerpo reforzado (`color-mix(in srgb, <stop1> 16%, var(--c-card))`).
- **Píldora indicadora:** centrada en la parte superior del cuerpo del grupo destino:
  - Contenedor `pointer-events-none inline-flex items-center gap-1.5 rounded-full border border-[var(--c-border-control)] bg-[var(--c-card)] px-3 py-1 text-[length:var(--text-note-size)] font-medium text-[var(--c-text)] shadow-[var(--elevation-2)]`.
  - Texto: `t("stickies.canvas.dropToAdd", { group: g.title || t("stickies.canvas.groupTitle") })` («Soltar para agregar a <grupo>»).
- **Grupos no destino:** reciben `opacity-55` mientras dure el arrastre de la nota (tanto si hay un grupo destino como si se arrastra sobre fondo vacío, para distinguir claramente dónde caerá).
- **Transiciones:** `transition-[opacity,border-color,background-color,box-shadow] duration-[var(--motion-base)] motion-reduce:transition-none`. Al entrar/salir una nota de un grupo al soltar, las notas reacomodadas usan `transition-[left,top,width,height] duration-[var(--motion-base)] motion-reduce:transition-none` (desactivada durante el arrastre activo para no retrasar el puntero).

---

## 3. Selección múltiple en lienzo (`StickyCanvas.tsx` + `StickyCard.tsx`)

Para cumplir RF-80 sin violar `pointerFocus.test.ts` (prohibido usar anillo/contorno/borde de acento al enfocar o seleccionar con ring):

- **Estilo de tarjeta seleccionada:** clase `.vn-selected` de `tokens.css` (aplica `--selection-halo` neutro basado en `--c-text`, sin `--c-accent` ni `outline`).
- **Disparadores de selección:**
  1. **Botón de selección por tarjeta** (solo en modo lienzo): `PlainButton` de `24 × 24 px` (`h-6 w-6 rounded-full border`) en la cabecera de `StickyCard` con `aria-pressed={selected}` y `aria-label={t("stickies.canvas.selectNote")}`; visible en `group-hover`, `group-focus-within`, o permanentemente cuando `selected === true` o cuando existe al menos 1 nota seleccionada en el lienzo. Cuando `selected`, muestra fondo `bg-[var(--c-text)] text-[var(--c-card)]` e `<Icon name="check" size={14} />`.
  2. **Atajos con puntero:** `Shift+clic` o `Ctrl/Cmd+clic` sobre la tarjeta alterna su estado en `selectedIds` sin abrir `StickyDetailDialog`. Clic en el fondo del lienzo limpia `selectedIds`.
- **Barra flotante (`[data-canvas-toolbar]`):**
  - Cuando `selectedIds.size >= 1`, muestra un separador vertical y el botón primario compacto:
    `<Button size="sm" variant="primary" onClick={() => onGroupSelection([...selectedIds])}><Icon name="folder" size={14} /> {t("stickies.canvas.groupSelection", { count: selectedIds.size })}</Button>` («Agrupar (N)»), más un `IconButton` `close` («Limpiar selección»).
  - El botón «Nuevo grupo» (`t("stickies.newGroup")`) permanece siempre disponible para crear un grupo vacío.

---

## 4. Estilos de nota («Lleno» vs «Con panel»), popover de color y filtro

### Estilo de nota (`StickyNote.style`: `"filled"` | `"panel"`)
- **«Lleno» (`filled`, predeterminado):**
  - Toda la superficie de `StickyCard`, `StickyComposer` (expandido), `QuickStickyDialog` y `StickyDetailDialog` usa el fondo del acento (`background: accentBackground(color)`).
  - El color del texto principal y de los iconos se calcula con contraste AA automático (`accentOnColor(color)` evaluado sobre el extremo más desfavorable si es degradado, RF-87, RF-93), garantizando ≥ 4.5:1 tanto en tema claro como en tema oscuro.
  - Los chips/enlaces internos usan superficie `bg-[var(--c-card)] text-[var(--c-text)]` para mantener legibilidad constante.
- **«Con panel» (`panel`):**
  - El contenedor exterior usa el color/degradado como marco (`p-2` o `p-2.5` con `background: accentBackground(color)`).
  - Dentro lleva un panel interior `rounded-[var(--radius-md)] bg-[var(--c-card)] p-3 text-[var(--c-text)] shadow-[var(--elevation-1)]`. En este estilo, el texto siempre es `--c-text` sobre `--c-card` (oscuro en claro, claro en oscuro; o panel claro fijo si la nota fuerza fondo claro, garantizando contraste ≥ 4.5:1).
- **Interruptor de estilo:** dentro del selector de color de notas (no en grupos ni páginas), se muestra un `Segmented` compacto (`Lleno` / `Con panel`) encima o debajo de las pestañas de color.

### Popover compacto de color
Para no saturar las barras de herramientas con 66+ muestras inline:
- `StickyColorPicker` (cuando edita el color de una nota o grupo) se convierte en un **botón de muestra circular** (`PlainButton` de `24 × 24 px`, o `IconButton` `palette` en la barra de acciones de `StickyCard`) que abre un `<Popover wide>` de `@vnote/shared/design`.
- Dentro del `Popover` vive el selector compartido `AccentPicker` (promovido a `@vnote/shared/design`, RF-92), con sus 4 pestañas (`Vivos`, `Pastel`, `Degradados`, `Míos`) y, en notas, el `Segmented` de estilo (`Lleno` / `Con panel`).
- **Lugares donde aplica (RF-90):** `StickyComposer`, `QuickStickyDialog`, `StickyDetailDialog`, `StickyCard` (barra inferior), cabecera de grupo en `StickyCanvas` y tarjetas de `PageRelatedStickies` (muestra el borde/marco del nuevo color con texto legible).

### Filtro por color en `StickiesView` (RF-91)
- En el nivel 2 de `StickiesView` (barra de búsqueda y filtros), en lugar de mostrar todas las paletas, se renderiza una tira compacta horizontal de muestras (`role="group"`):
  - Botón «Todos los colores» (`PlainButton` circular con icono `palette` o `check` si `colorFilter === ""`).
  - Solo las muestras únicas (`Set`) de los colores que realmente están en uso entre las notas del tablero actual (`notes`), cada una con `Tooltip` con el nombre legible del color (p. ej. «Vivo 3», «Mío: Estudio» o su código) y `aria-pressed={colorFilter === color}`.

---

## 5. Sección por grupo en `StickyGrid` (RF-83)

Cuando el tablero tiene al menos un grupo (`groups.length > 0`), `StickyGrid` organiza las notas en secciones `<section>`:
1. **Fijadas** (si hay notas fijadas, se mantiene la sección superior o se respeta el orden; si se agrupa por sección, cada grupo muestra su cabecera):
   - **Cabecera de sección de grupo:** `flex items-center gap-2 border-b border-[var(--c-border)] pb-1.5` con:
     - Muestra circular de color (`h-3.5 w-3.5 rounded-full border border-[var(--c-border-control)]` con `style={{ background: accentSwatch(g.color) }}`).
     - Título del grupo: `<h2 className="text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text)]">{g.title || t("stickies.canvas.groupTitle")}</h2>`.
     - Contador: `<CountBadge value={groupNotes.length} />`.
   - Si un grupo no tiene notas visibles (p. ej. por un filtro activo), la sección se oculta cuando hay filtros activos, o muestra un texto breve en `MUTED` si no hay filtros.
2. **Sección «Sin grupo»:** `<section aria-label={t("stickies.ungroupedSection")}>` con título `t("stickies.ungroupedSection")` y `<CountBadge value={ungrouped.length} />` para todas las notas con `groupId === null`.
3. Si el tablero no tiene grupos creados (`groups.length === 0`), `StickyGrid` conserva el comportamiento actual (solo separa «Fijadas» / «Otras» si hay fijadas).

---

## 6. Gestión de «Míos» en `AccentPicker` (RF-88, RF-92)

`AccentPicker` se promueve a `@vnote/shared/design` conservando los atributos `data-accent`, `data-accent-tab`, `data-accent-creator` y `data-accent-preview`.

### Cambios en la pestaña «Míos» (`tab === "mine"`)
- **Modelo visual de cada muestra guardada:**
  - Conserva `<PlainButton role="radio" aria-checked={...} aria-label={entry.name || `${t("pageOptions.accent.mine")} ${i + 1}`} data-accent={entry.value} ... />`.
  - Si el usuario selecciona una muestra guardada de «Míos», debajo de la cuadrícula de muestras aparece una fila compacta de gestión para ese color seleccionado:
    - Nombre actual (o «Sin nombre»), botón `IconButton` `edit` («Renombrar o editar») y botón `IconButton` `delete` («Eliminar de Míos»).
- **Creador / Editor (`[data-accent-creator]`):**
  - Añade un `Input` compacto para **nombre opcional** (`aria-label={t("pageOptions.accent.nameLabel")}`, `placeholder={t("pageOptions.accent.namePlaceholder")}`).
  - Controles existentes: `ColorInput` (`color1`), `Checkbox` (`gradientOn`), `ColorInput` condicional (`color2`) y vista previa `[data-accent-preview]`.
  - **Modo edición:** al pulsar «Editar» sobre un color guardado, el creador precarga `name`, `c1`, `c2` y `gradient`, y el botón principal cambia de «Guardar y usar» a «Guardar cambios» (+ botón secundario `ghost` «Cancelar»).
  - **Comportamiento no destructivo (RF-88):** renombrar, editar el color o eliminar un elemento de la lista «Míos» actualiza únicamente la lista compartida guardada; **no** modifica las notas, grupos ni páginas que ya tenían ese valor guardado.
  - **Límite (RF-88):** si `saved.length >= 64` al intentar crear uno nuevo, se muestra un `InlineAlert` breve o se deshabilita «Guardar y usar» con texto de ayuda en `MUTED` («Máximo 64 colores propios»).

---

## Verificación de coherencia y accesibilidad
- **Componentes de `@vnote/shared/design` usados:** `Button`, `PlainButton`, `IconButton`, `Icon`, `Input`, `Popover`, `Tooltip`, `Segmented`, `Checkbox`, `ColorInput`, `CountBadge`, `Menu`, `InlineAlert`. Ningún `<button>`/`<input>` crudo ni modal propio.
- **Tokens y clases:** únicamente `--c-*`, `--text-*-size`, `--radius-*`, `--elevation-*`, `--motion-*`, `motion-reduce:transition-none`, `.vn-grab`, `.vn-resize-nwse`, `.vn-selected`. Sin `ring-*`, `focus:outline-*`, `text-sm`, `rounded-md`, `shadow-lg` ni hex literales en TSX.
- **i18n:** todas las etiquetas nuevas en `es-MX` y `en` con paridad.
