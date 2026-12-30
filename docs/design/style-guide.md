# B. Style Guide — Guía de estilos y reglas de uso de v-note

> **Referencia prescriptiva y autosuficiente** de identidad, principios, doctrina visual, reglas Hacer/Evitar, bordes, interacción, overlays, layout, arquitectura, iconografía y gobernanza técnica, estructurada al estilo de la documentación de **Material UI**.
>
> - **Documentos hermanos:** [A. Design Tokens (`design-tokens.md`)](./design-tokens.md) · [C. UI Kit (`ui-kit.md`)](./ui-kit.md) · Guía autogenerada: [`guia-de-estilo.md`](./guia-de-estilo.md).
> - **Catálogo interactivo (solo desarrollo):** `apps/web/catalog.html` (`http://localhost:1440/catalog.html`).

---

## Tabla de contenidos

1. [Identidad de marca e ilustraciones](#1-identidad-de-marca-e-ilustraciones)
2. [Los 7 principios de diseño (con Hacer / Evitar)](#2-los-7-principios-de-diseño-con-hacer--evitar)
3. [Doctrina de color, degradados y tipografía](#3-doctrina-de-color-degradados-y-tipografía)
4. [Microcopy, tono e i18n](#4-microcopy-tono-e-i18n)
5. [Anatomía de bordes y superficies](#5-anatomía-de-bordes-y-superficies)
6. [Interacción, foco, objetivos y movimiento](#6-interacción-foco-objetivos-y-movimiento)
7. [Matriz de decisión de overlays y avisos](#7-matriz-de-decisión-de-overlays-y-avisos)
8. [Layout, breakpoints y Scream Architecture](#8-layout-breakpoints-y-scream-architecture)
9. [Iconografía (`iconMap.ts`)](#9-iconografía-iconmapts)
10. [Gobernanza automática y excepciones](#10-gobernanza-automática-y-excepciones)

---

## 1. Identidad de marca, logotipo e ilustraciones

- **Fuente única de verdad:** `brand.config.json`, exportado como `brand` (`@vnote/shared`). Ningún archivo de código debe escribir el nombre del producto a mano (verificado por `tests/brand-hardcode.test.ts`).
- **Nombre actual:** `v-note` · **App ID:** `dev.vnote.app`.
- **Emblema oficial:** búho sobre tres libros (fondo redondeado), exportado como componentes `Logo` y `Wordmark` desde `@vnote/modules/settings/ui` (`settings/ui/identity/Logo.tsx` + `logoData.ts` en WebP data URI para arranque instantáneo sin red).
- **Monograma de respaldo:** calculado dinámicamente por `monogram(brand.name)` (`packages/shared/src/design/monogram.ts`), inicial en mayúscula segura para Unicode multibyte.
- **Escala oficial del símbolo (`Logo`):**
  - `16px`: favicon / inline mínimo legible.
  - `24px`: barra lateral / menús (tamaño por defecto).
  - `32px`: cabecera / AppBar acompañado de `Wordmark`.
  - `48px`: tarjetas, modales y «Acerca de».
  - `64px`: pantalla de bienvenida y portada Hero del catálogo.
  - `96px`: splash / instalador / alta densidad HiDPI.
- **Zona de respeto y uso correcto (Do / Don't):**
  - **Hacer:** mantener proporción cuadrada `1:1`, dejar un margen libre mínimo del **25 %** alrededor del símbolo y leer siempre el nombre desde `brand.config.json`.
  - **Evitar:** estirar o recortar el emblema, alterar su color con filtros CSS, reducir su opacidad o escribir el nombre del producto a mano.
- **Activos empaquetados:**
  - Web / PWA (`apps/web/public/icons/`): `favicon.ico`, `favicon-16.png`, `favicon-32.png`, `favicon-48.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `logo-32..1024.png` y `logo-32..256.webp`.
  - Escritorio (`apps/desktop/src-tauri/icons/`): `icon.png`, `icon.icns`, `icon.ico` y variantes Windows/Linux.
- **Logos de terceros (`BrandLogo.tsx`):** SVG en línea únicamente para `google-drive`, `dropbox` (colores centralizados en `brandColors` de `tokens.ts`) y `github` (`currentColor`). Decorativos salvo que reciban `title`.
- **Ilustraciones (`Illustration.tsx`):** 6 ilustraciones de trazo propias (`pages`, `trash`, `table`, `calendar`, `reminders`, `search`), `viewBox="0 0 96 96"`, `strokeWidth="1.5"`, heredan `currentColor` para claro y oscuro.

---

## 2. Los 7 principios de diseño (con Hacer / Evitar)

| # | Principio | Hacer (Do) | Evitar (Don't) |
|---|---|---|---|
| **01** | **El contenido es el protagonista** | Barras discretas y acciones secundarias al pasar el cursor. | Saturar cada bloque con barras persistentes de colores. |
| **02** | **Calidez sobria** | Papel cálido (`#FCF9F5`), carbón neutro (`#131313`), un solo acento azul (`#0B6BCB` / `#5CA6D6`). | Degradados decorativos o múltiples acentos compitiendo. |
| **03** | **Orientación constante** | Barra lateral (`240px`) y cabecera (`44px`) siempre en la misma posición. | Mover o esconder la navegación entre vistas. |
| **04** | **Nunca temer perder algo** | Ofrecer «Deshacer» en `ToastViewport`; confirmar modalmente solo lo irreversible. | Pedir confirmación antes de cada acción reversible. |
| **05** | **Accesible por defecto** | Contraste AA en ambos temas, teclado completo, íconos con nombre accesible. | Indicadores que dependen únicamente del color. |
| **06** | **Honestidad** | Mostrar solo funciones reales y operativas. | Botones decorativos o estados falsos de sincronización. |
| **07** | **Local y privado** | 14 fuentes SIL OFL, íconos e ilustraciones empaquetados localmente. | Cargar Google Fonts, CDN externos o telemetría. |

---

## 3. Doctrina de color, degradados y tipografía

### Jerarquía de 4 superficies anidadas
1. `--c-canvas` (`#FCF9F5` / `#131313`) — fondo base de lectura.
2. `--c-sidebar` (`#F7F6F3` / `#1B1C1C`) — barra lateral y `SidePanel`.
3. `--c-card` (`#FFFFFF` / `#222323`) — tarjetas, campos, modales, popovers y menús.
4. `--c-raised` (`#EFEDE8` / `#2A2B2B`) — hover, filas activas, botones secundarios y chips neutros.

### Una sola acción primaria por vista
- **Hacer:** reservar `<Button variant="primary">` para la acción principal de cada pantalla o pie de diálogo; acompañar con `secondary` o `ghost`.
- **Evitar:** colocar dos o tres botones `primary` juntos compitiendo por atención.

### Nunca solo color
- **Hacer:** combinar siempre tono semántico con ícono y texto (`InlineAlert`, `Chip`, `aria-invalid`, `role="alert"`, subrayado `border-b-2` en `Tabs`, barra `border-l-2` en `ListRow`).
- **Evitar:** indicar un error o estado con un punto rojo o borde sin explicación textual.

### Ajustes WCAG respecto al mockup original (RF-1.8)

| Valor del mockup | Problema (contraste calculado) | Estándar actual |
|---|---|---|
| Texto secundario `#787774` | `4.27:1` (< `4.5:1`) sobre marfil | `--c-text-muted` (`#65635F`, **5.7:1**) |
| Acento `#2383E2` como texto | `3.7:1` sobre marfil | `--c-accent` (`#0B6BCB`, **5.0:1**) |
| Advertencia `#D9730D` como texto | `3.1:1` sobre marfil | `--c-warning` (`#9A4F08`, **5.7:1**) |
| Peligro `#DF5452` como texto | `3.6:1` sobre marfil | `--c-danger` (`#C0312F`, **5.4:1**) |
| Éxito `#4DAB9A` como texto | `2.6:1` sobre marfil | `--c-success` (`#1B7F6E`, **4.6:1**) |
| Textos de `10px` | Por debajo del mínimo legible | Mínimo **11 px** solo en etiquetas y **12 px** en el resto |

### Únicos 4 usos permitidos de degradados
1. Portadas decorativas de página (`--cover-*`).
2. Logotipo e ícono de la aplicación.
3. Esqueleto de carga (`Skeleton`, estático con `prefers-reduced-motion`).
4. Desvanecimiento de desbordamiento (`ScrollRegion` y `Tabs`).

### Reglas tipográficas
- Interfaz ≥ `12px`; etiquetas/rótulos ≥ `11px`; lectura ≥ `15px`.
- Números tabulares (`tabular-nums`) en tablas, fechas, porcentajes y contadores.
- Cambio de fuente de lectura vía `data-font="sans|serif|mono"` y densidad vía `data-density="compact"`.

---

## 4. Microcopy, tono e i18n

- **Idioma:** identificadores y código en inglés; interfaz, mensajes y documentación de usuario en **español de México**, con paridad estricta **es/en** en `i18n/` de cada módulo.
- **Tono:** directo, sobrio y respetuoso. Sin signos de exclamación innecesarios ni jerga técnica expuesta al usuario.
- **Botones (CTA):** verbo en infinitivo y específico: «Guardar cambios», «Exportar PDF», «Eliminar definitivamente».
- **Estados vacíos y errores:** explicar brevemente qué sucede y cuál es el siguiente paso accionable.
- **Marca:** prohibido escribir `v-note` a mano en componentes; usar `brand.name`.

---

## 5. Anatomía de bordes y superficies

### Capa base (`@layer base` en `tokens.css`)
- `*, ::before, ::after, ::backdrop` heredan `border-color: var(--c-border)`.
- `button, input, select, textarea, ::file-selector-button` heredan `border-color: var(--c-border-control)`.

### Las 6 familias de borde en v-note

| Familia | Token / Clase | Valores (Claro / Oscuro) | Dónde se usa |
|---|---|---|---|
| **1. Estructural suave** | `border-[var(--c-border)]` | `#E9E8E4` / `#282828` (1 px) | `Card`, `Dialog`, `ConfirmDialog`, `Drawer`, `SidePanel`, `Popover`, `Menu`, `ContextMenu`, `FloatingToolbar`, `Disclosure`, `ActionBar`, `SettingsSection`, `ViewSection`, `VIEW_ROW`, `ToastViewport`, `AppShell` |
| **2. Interactivo de control** | `border-[var(--c-border-control)]` | `#8A8884` / `#807F7B` (1 px, AA ≥ 3:1) | `TextField`, `TextArea`, `Input`, `AreaInput`, `Select`, `ChoiceMenu`, `Checkbox`, `Radio`, `Switch`, `Segmented`, `ColorInput`, `AccentPicker`, `DateInput`, `CommandPalette` chips, checklists y citas |
| **3. Indicador activo / acento** | `border-[var(--c-accent)]` | `#0B6BCB` / `#5CA6D6` (2 px habitual) | `Tabs` (`border-b-2`), `ListRow` seleccionada (`border-l-2`), `CommandPalette` ítem activo (`border-l-2`), `ThemePicker` seleccionada (`border-2`), `SpotlightTour` |
| **4. Semánticos de estado** | `--c-danger` / `--c-warning` / `--c-success` | `#C0312F`/`#EC6A67` · `#9A4F08`/`#E08A3C` · `#1B7F6E`/`#4DAB9A` | Validación de errores (`Select`, `FileNameField`), `ConflictNotice`, `SyncStatusBadge` |
| **5. Discontinuos** | `border-dashed` | sobre `--c-border` o `--c-border-control` | `PageTags` («Agregar etiqueta»), zonas de soltar/vacías en `AttachmentViewer`, `ListGalleryViews`, `ContextMenu` demo, `ConflictReviewDialog` |
| **6. Sin borde** | `border-0` / omitido | — | `Button` (todas sus variantes), `IconButton`, `Chip`, `InlineAlert`, `CountBadge` |

### Auditoría de inconsistencias actuales
1. **Contraste entre bordes:** `--c-border` (`#E9E8E4` / `#282828`) es sutil mientras `--c-border-control` (`#8A8884` / `#807F7B`) es más marcado para cumplir AA ≥ 3:1 en controles.
2. **Errores de formulario unificados (corregido):** `TextField`, `TextArea`, `Select`, `ColorInput` y `FileNameField` usan `border-[var(--c-danger)]`, y `tokens.css` preserva ese borde en foco mediante `:not([aria-invalid="true"]):focus-visible`.
3. **Hover discreto en campos de texto (corregido):** `INPUT`, `TextField`, `TextArea` y `ColorInput` refuerzan el borde a `--c-text-muted` con `--motion-fast` en vez de cambiar el fondo con `hover:bg-[var(--c-raised)]`.
4. **Radios y duraciones tokenizados (corregido):** los controles de `shared/design` y `ToastViewport` usan tokens `var(--radius-*)` y `var(--motion-fast)` en lugar de utilidades por defecto de Tailwind.
5. **Foco neutro en `Input inline` (corregido):** `fields.tsx` aplica `focus:border-[var(--c-text-muted)]` en modo `inline`, respetando la regla global de foco neutro.
6. **Bug menor en `AppShell.tsx` (corregido):** se separó `overscroll-containborder-r` en `overscroll-contain` y `border-r` usando `cx()` cuando la barra lateral está acoplada.

---

## 6. Interacción, foco, objetivos y movimiento

- **Política de foco neutro:** `*:focus, *:focus-visible { outline: none; }` (decisión explícita del usuario). Ningún control dibuja anillo, contorno ni borde de acento al enfocarse.
- **Únicas señales de foco/selección permitidas:**
  - Campos de texto (`input`, `textarea`, `select`): borde neutro reforzado `border-color: var(--c-text-muted)`.
  - Opción activa en menús y listas: fondo `--c-raised` / barra `--c-accent`.
  - Selección discreta de objetos: `.vn-selected` (`--selection-halo`).
  - Contraste forzado del SO (`@media (forced-colors: active)`): restaura `outline: 2px solid Highlight` y bordes `CanvasText`.
- **Objetivos de clic:** mínimo accesible `24×24px`; estándar `32px` (`h-8`); compacto `28px` (`h-7`); puntero grueso táctil (`@media (pointer: coarse)`) sube a `44px`.
- **Clases de cursor (`tokens.css`):** `.vn-clickable`, `.vn-grab` / `:active`, `.vn-move`, `.vn-crosshair`, `.vn-resize-ns`, `.vn-resize-ew`, `.vn-resize-nwse`, `.vn-resize-nesw`, y `cursor: not-allowed` en `:disabled` / `[aria-disabled="true"]`.
- **Movimiento reducido:** `@media (prefers-reduced-motion: reduce)` reduce animaciones y transiciones a `0.01ms` y elimina desplazamientos y escalas.

---

## 7. Matriz de decisión de overlays y avisos

| Pieza | Cuándo usarla | Modal | Escape | Velo / Clic fuera | Foco |
|---|---|---|---|---|---|
| `ToastViewport` | Confirmación breve («Guardado», «Deshacer») | No | Cierra | Sin velo (no bloquea clics) | No roba foco |
| `InlineAlert` | Error/advertencia accionable persistente | No | No | Sin velo | En el flujo de la vista |
| `Popover` | Controles contextuales anclados a un botón | No | Cierra | Clic fuera cierra | Devuelve al disparador |
| `Menu` / `ContextMenu` | Lista de acciones o clic derecho | No | Cierra | Clic fuera cierra | Devuelve al disparador |
| `Dialog` | Formulario modal de creación/edición | Sí | Cierra (con `dirty` guard) | Cierra (con `dirty` guard) | Primer campo / atrapado |
| `ConfirmDialog` | Acción destructiva irreversible | Sí | Cierra | **NO cierra** | Botón seguro (`Cancelar`) |
| `Drawer` | Ajustes (modal) u opciones en vivo (no modal) | Opcional | Cierra | Cierra | Primer control |
| `SidePanel` | Inspector/detalle paralelo al documento | No | Cierra | Sin velo | No atrapa foco |
| `FullScreenDialog` | Editor completo a ventana entera | Sí | Controlable | Sin velo | Aísla atajos globales |
| `Lightbox` | Visor de imágenes con zoom 1×–8× | Sí | Cierra | Clic en fondo cierra | Flechas / `+` / `-` / `0` |

---

## 8. Layout, breakpoints y Scream Architecture

### Puntos de corte de ventana

| Rango | Ancho | Barra lateral | `SidePanel` (380 px) | Lectura |
|---|---|---|---|---|
| **Amplio** (`wide`) | `≥ 1 280 px` | Acoplada (`240px`) | Desplaza `#contenido` (`margin-right`) | `960px` centrada |
| **Normal** (`normal`) | `1 040–1 279 px` | Acoplada (`240px`) | Superpuesto encima | Fluida `≤ 960px` |
| **Estrecho** (`narrow`) | `900–1 039 px` | Plegada; superpuesta con velo y Escape | Superpuesto | Fluida |
| **Mínimo** (`scroll`) | `< 900 px` | Solo desplazamiento horizontal | Sin diseño móvil ni tableta | Scroll |

### Capas Scream Architecture (`docs/architecture.md`)
- `apps/*` (`desktop`, `web`, `mobile`) → ensamblan adaptadores e inyectan dependencias.
- `packages/platform-*` y `packages/modules` → módulos verticales con `domain/`, `application/`, `ports/`, `ui/`, `i18n/`, `index.ts`.
- `packages/shared` → kernel puro, marca, feedback y sistema de diseño (`@vnote/shared/design`).
- Regla estricta: un módulo solo importa a otro por su `index.ts`; `domain/` y `application/` nunca importan React, DOM, Tauri ni `platform-*`.

### Mapa de módulos verticales
`shell`, `editor`, `content`, `settings`, `backup`, `stickies`, `diagrams`, `charts`, `flashcards`, `graph`, `tags`, `palette`, `spellcheck`, `capture`, `reminders`, `guide`, `import` / `export`, `runner` / `assistant` / `unsplash` / `workspaces`.

---

## 9. Iconografía (`iconMap.ts`)

- **Biblioteca única:** `lucide-react` importada **únicamente** en `packages/shared/src/design/iconMap.ts`.
- **Trazo:** `1.75` hasta `20px`; `1.5` desde `24px`. Heredan `currentColor`.
- **Reglas:** un significado = un ícono; nunca `<svg>` sueltos; todo ícono solo lleva `IconButton` con `label` y `Tooltip`.

| Categoría | Claves en `iconMap.ts` |
|---|---|
| **Acciones** | `create`, `edit`, `delete`, `duplicate`, `copy`, `paste`, `undo`, `redo`, `restore`, `applyBranch` |
| **Contenido** | `note`, `subpage`, `database`, `board`, `graph`, `code`, `equation`, `flashcard`, `stickyNote`, `file`, `folder`, `image`, `link`, `tag`, `comment`, `emoji`, `highlighter`, `palette` |
| **Navegación y vista** | `sidebar`, `collapse`, `expand`, `more`, `toc`, `search`, `filter`, `zoomIn`, `zoomOut`, `fitView`, `grid`, `fullscreen`, `exitFullscreen`, `fold`, `unfold`, `reflow`, `wider`, `narrower`, `taller`, `shorter`, `addChild`, `drag`, `snap` |
| **Estado y sistema** | `warning`, `error`, `success`, `info`, `loading`, `check`, `close`, `lock`, `reminder`, `calendar`, `time`, `task`, `taskDone`, `favorite`, `settings`, `export`, `import`, `backup`, `inbox`, `tip`, `keyboard` |

---

## 10. Gobernanza automática y excepciones

- `packages/shared/src/design/coherence.test.ts`: prohíbe `undefinedVar`, `twScale`, `rawControl`, `ownOverlay`, `rawZIndex`, `inlineVisual`, `titleTooltip`.
- `packages/shared/src/design/looseValues.test.ts`: prohíbe hexadecimales literales, valores arbitrarios en `px`/color sin `var(...)` y `<svg>` en línea.
- `packages/shared/src/design/cssAllowlist.json`: congela las hojas `.css` permitidas (no se pueden crear nuevas).
- `tests/architecture.test.ts`: protege el aislamiento del kernel y la frontera de módulos.
- **Líneas base:** `coherence.baseline.json` = `{}` y `looseValues.baseline.json` = `{}` (**0 excepciones**); `cssAllowlist.json` solo puede encogerse (4 archivos del motor de edición sin colores literales: `editor.css`, `code.css`, `underline.css` y `pageStyle.css`; las apps importan `@vnote/shared/design/app.css`).
- **Componentes y tokens centralizados en el sistema:** `AlertWindow` (antes excepción en `ReminderPopup.tsx`) y `ExpandableFrame` (antes excepción en `CanvasFrame.tsx`); textos sobre portada usan `--c-on-media` y `--text-shadow-on-media`; nodos de grafo usan `--graph-*`; colores de marca viven en `brandColors` (`tokens.ts`) y paletas de sintaxis de código en `codeThemes.ts` (emitidas en `tokens.css`).
