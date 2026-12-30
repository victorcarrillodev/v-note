# A. Design Tokens — Variables visuales de v-note

> **Referencia exhaustiva y autosuficiente** de las variables visuales del sistema de diseño de `v-note`, estructurada al estilo de la documentación de **Material UI**.
>
> - **Fuente única de verdad:** `packages/shared/src/design/tokens.ts` → compilado a `packages/shared/src/design/tokens.css` mediante `build-css.ts`.
> - **Documentos hermanos:** [B. Style Guide (`style-guide.md`)](./style-guide.md) · [C. UI Kit (`ui-kit.md`)](./ui-kit.md) · Guía autogenerada: [`guia-de-estilo.md`](./guia-de-estilo.md).
> - **Catálogo interactivo (solo desarrollo):** `apps/web/catalog.html` (`http://localhost:1440/catalog.html`).

---

## Tabla de contenidos

1. [Arquitectura y canalización de tokens](#1-arquitectura-y-canalización-de-tokens)
2. [Cómo consumir tokens en Tailwind v4 y CSS](#2-cómo-consumir-tokens-en-tailwind-v4-y-css)
3. [Colores semánticos base (`--c-*`)](#3-colores-semánticos-base---c-)
4. [Chips y avisos semánticos (`--chip-*-*`)](#4-chips-y-avisos-semánticos---chip--)
5. [Las 10 paletas de color (`data-palette`)](#5-las-10-paletas-de-color-data-palette)
6. [Colores de bloque (`--block-*-*`)](#6-colores-de-bloque---block--)
7. [Subrayados, portadas, acentos 4×84 y diagramas](#7-subrayados-portadas-acentos-484-y-diagramas)
8. [Tipografía, densidad y 14 fuentes locales](#8-tipografía-densidad-y-14-fuentes-locales)
9. [Espaciado y radios](#9-espaciado-y-radios)
10. [Elevación, movimiento y `@keyframes`](#10-elevación-movimiento-y-keyframes)
11. [Capas `z-index` y tamaños estructurales](#11-capas-z-index-y-tamaños-estructurales)

---

## 1. Arquitectura y canalización de tokens

El sistema sigue una jerarquía de tres capas sin valores mágicos en componentes:

```text
tokens.ts (catálogo TS puro, sin React ni DOM)
   ├── build-css.ts   ──► tokens.css (variables CSS en :root y data-*)
   ├── build-guide.ts ──► docs/design/guia-de-estilo.md
   └── tokens.test.ts ──► valida contraste WCAG AA/AAA y sincronía con tokens.css
```

### Selectores de contexto en el DOM

| Selector CSS | Propósito | Valores permitidos |
|---|---|---|
| `:root, [data-theme="light"]` | Variante clara base | predeterminado |
| `:root[data-theme="dark"], [data-theme="dark"]` | Variante oscura base | `dark` |
| `:root[data-palette="<id>"]` | Sobrescribe los 15 colores `--c-*` | `oceano`, `bosque`, `atardecer`, `lavanda`, `blanco-y-negro`, `medianoche`, `esmeralda`, `rosa-nocturna`, `ambar`, `grafito` |
| `:root[data-density="compact"]` | Ajusta relleno y lectura compacta | `compact` |
| `:root[data-font="<familia>"]` | Cambia `--font-content` y `--font-headings` | `sans` (def.), `serif`, `mono` |

> **Regla de gobernanza:** las pruebas `coherence.test.ts` y `looseValues.test.ts` prohíben escribir colores hexadecimales, tamaños arbitrarios en `px`, `z-index` numéricos o escalas por defecto de Tailwind (`text-sm`, `rounded-md`, `shadow-lg`, `bg-red-500`) fuera de `packages/shared/src/design/`.

---

## 2. Cómo consumir tokens en Tailwind v4 y CSS

| Necesidad | Expresión correcta (Tailwind v4) | Prohibido |
|---|---|---|
| Fondo de superficie | `bg-[var(--c-card)]`, `bg-[var(--c-canvas)]` | `bg-white`, `bg-[#131313]` |
| Color de texto | `text-[var(--c-text)]`, `text-[var(--c-text-muted)]` | `text-gray-600`, `text-black` |
| Borde | `border border-[var(--c-border)]` / `border-[var(--c-border-control)]` | `border-gray-300` |
| Tamaño de fuente | `text-[length:var(--text-ui-size)]` | `text-sm`, `text-[13px]` |
| Radio de esquina | `rounded-[var(--radius-md)]` / `rounded-full` | `rounded-md`, `rounded-[6px]` |
| Elevación / sombra | `shadow-[var(--elevation-2)]` | `shadow-md`, `shadow-lg` |
| Capa (`z-index`) | `z-[var(--z-menu)]`, `z-[calc(var(--z-dialog)+10)]` | `z-40`, `z-[60]` |
| Duración y curva | `duration-[var(--motion-fast)]` | `duration-[123ms]` |

---

## 3. Colores semánticos base (`--c-*`)

Definidos en `tokens.ts` (`colors`).

| Token JS | Variable CSS | Claro (`light`) | Oscuro (`dark`) | Contraste vs `canvas` (C / O) | Uso principal |
|---|---|---|---|---|---|
| `canvas` | `--c-canvas` | `#FCF9F5` | `#131313` | — | Superficie base de lectura |
| `sidebar` | `--c-sidebar` | `#F7F6F3` | `#1B1C1C` | — | Barra lateral y `SidePanel` |
| `card` | `--c-card` | `#FFFFFF` | `#222323` | — | Tarjetas, modales, campos, menús, popovers |
| `raised` | `--c-raised` | `#EFEDE8` | `#2A2B2B` | — | Superficie elevada, hover y botones secundarios |
| `border` | `--c-border` | `#E9E8E4` | `#282828` | — | Borde estructural suave (1 px) y divisores |
| `borderControl` | `--c-border-control` | `#8A8884` | `#807F7B` | **3.4:1** / **4.6:1** | Borde interactivo de controles (WCAG AA UI ≥ 3:1) |
| `text` | `--c-text` | `#37352F` | `#E3E2DE` | **11.7:1** / **14.3:1** | Texto principal |
| `textMuted` | `--c-text-muted` | `#65635F` | `#A3A29E` | **5.7:1** / **7.3:1** | Texto secundario, descripciones, íconos en reposo |
| `textPlaceholder` | `--c-text-placeholder` | `#6E6C68` | `#8C8B87` | **4.9:1** / **5.2:1** | Marcadores de posición (`::placeholder`) |
| `textDisabled` | `--c-text-disabled` | `#A8A6A1` | `#5F5E5B` | decorativo | Texto de controles deshabilitados |
| `accent` | `--c-accent` | `#0B6BCB` | `#5CA6D6` | **5.0:1** / **7.0:1** | Acción primaria y selección activa |
| `onAccent` | `--c-on-accent` | `#FFFFFF` | `#0B1B26` | sobre `accent` | Texto/íconos sobre `--c-accent` |
| `success` | `--c-success` | `#1B7F6E` | `#4DAB9A` | **4.6:1** / **6.8:1** | Confirmaciones y estado correcto |
| `warning` | `--c-warning` | `#9A4F08` | `#E08A3C` | **5.7:1** / **7.3:1** | Advertencias y conflictos |
| `danger` | `--c-danger` | `#C0312F` | `#EC6A67` | **5.4:1** / **6.0:1** | Errores de validación y acciones destructivas |
| `scrim` | `--c-scrim` | `rgba(0, 0, 0, 0.4)` | `rgba(0, 0, 0, 0.6)` | overlay | Velo detrás de modales, cajones y barra superpuesta |
| — | `--c-on-media` | `#FFFFFF` | `#FFFFFF` | sobre velo | Texto fijo sobre portada o velo oscuro en todos los temas |

### Alias heredados y utilidades (`tokens.css`)

| Variable CSS | Definición | Nota |
|---|---|---|
| `--bg` | `var(--c-canvas)` | Alias heredado en migración |
| `--fg` | `var(--c-text)` | Alias heredado en migración |
| `--border` | `var(--c-border)` | Alias heredado en migración |
| `--hover` | `var(--c-raised)` | Alias heredado en migración |
| `--selected` | `var(--c-raised)` | Alias heredado en migración |
| `--selection-halo` | `0 0 0 2px var(--c-text), 0 0 0 5px color-mix(in srgb, var(--c-text) 18%, transparent)` | Selección discreta (`.vn-selected`), sin acento azul |

---

## 4. Chips y avisos semánticos (`--chip-*-*`)

| Tono | Variables CSS | Claro (`fg` / `bg`, contraste) | Oscuro (`fg` / `bg`, contraste) |
|---|---|---|---|
| `info` | `--chip-info-fg` / `--chip-info-bg` | `#0B5CAD` / `#DCEBFA` (5.5:1) | `#8EC3E8` / `#1D3447` (6.8:1) |
| `success` | `--chip-success-fg` / `--chip-success-bg` | `#145E4F` / `#DDF1E5` (6.5:1) | `#7BD0AE` / `#1F3A2B` (6.8:1) |
| `warning` | `--chip-warning-fg` / `--chip-warning-bg` | `#7A3F06` / `#FCE8D3` (6.9:1) | `#F0AE72` / `#46301B` (6.5:1) |
| `error` | `--chip-error-fg` / `--chip-error-bg` | `#9E2523` / `#FBE3E1` (6.3:1) | `#F5A19E` / `#472624` (6.7:1) |

---

## 5. Las 10 paletas de color (`data-palette`)

Definidas en `tokens.ts` (`paletteColors`) y ordenadas en `themes.ts` (`THEMES`). Cada paleta sobrescribe **exactamente 15 tokens `--c-*`**; `scrim`, `--c-on-media`, elevaciones, chips, bloques, subrayados y portadas se heredan de la variante (`light` / `dark`).

### Paletas claras (`data-theme="light"`)

| `data-palette` | `canvas` | `sidebar` | `card` | `raised` | `border` | `borderControl` | `text` | `textMuted` | `textPlaceholder` | `textDisabled` | `accent` | `onAccent` | `success` | `warning` | `danger` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `oceano` | `#F3F8FB` | `#EAF2F7` | `#FFFFFF` | `#E1ECF3` | `#D5E3EC` | `#6F8797` | `#16303F` | `#486373` | `#52697A` | `#9DB0BC` | `#0A6E8C` | `#FFFFFF` | `#17745A` | `#9A4F08` | `#C0312F` |
| `bosque` | `#F5F8F1` | `#ECF2E6` | `#FFFFFF` | `#E3ECDA` | `#D8E3CD` | `#7A8A6E` | `#22301F` | `#52604B` | `#5B6955` | `#A4B09B` | `#2D7A3E` | `#FFFFFF` | `#17745A` | `#9A4F08` | `#C0312F` |
| `atardecer` | `#FFF8F2` | `#FBEEE3` | `#FFFFFF` | `#F6E4D4` | `#EFD9C7` | `#8E7766` | `#3A2518` | `#6A5242` | `#74594A` | `#B9A595` | `#BE3F0C` | `#FFFFFF` | `#17745A` | `#9A4F08` | `#C0312F` |
| `lavanda` | `#F9F7FD` | `#F0ECF9` | `#FFFFFF` | `#E7E1F5` | `#DDD5EF` | `#80779A` | `#2A2140` | `#5A5075` | `#645A80` | `#B1A9C6` | `#6B3FC2` | `#FFFFFF` | `#17745A` | `#9A4F08` | `#C0312F` |
| `blanco-y-negro` | `#FFFFFF` | `#F5F5F5` | `#FFFFFF` | `#EBEBEB` | `#C4C4C4` | `#000000` | `#000000` | `#333333` | `#4D4D4D` | `#8C8C8C` | `#000000` | `#FFFFFF` | `#17745A` | `#9A4F08` | `#C0312F` |

### Paletas oscuras (`data-theme="dark"`)

| `data-palette` | `canvas` | `sidebar` | `card` | `raised` | `border` | `borderControl` | `text` | `textMuted` | `textPlaceholder` | `textDisabled` | `accent` | `onAccent` | `success` | `warning` | `danger` |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `medianoche` | `#0E1320` | `#141B2C` | `#1A2336` | `#222D45` | `#26314A` | `#7482A3` | `#E4E9F5` | `#A2AEC8` | `#8B97B2` | `#56627E` | `#8CA8FF` | `#0B1130` | `#4DAB9A` | `#E08A3C` | `#EC6A67` |
| `esmeralda` | `#0C1512` | `#121E1A` | `#182822` | `#20352D` | `#243A31` | `#6E9183` | `#E1EEE8` | `#9DB8AC` | `#86A295` | `#4F6B5F` | `#4FD1A1` | `#06231A` | `#4DAB9A` | `#E08A3C` | `#EC6A67` |
| `rosa-nocturna` | `#19111A` | `#211722` | `#2A1D2C` | `#352538` | `#3A2A3D` | `#9A7A9E` | `#F1E4F0` | `#BBA2BC` | `#A28BA4` | `#6A546C` | `#F28BC4` | `#2B0A1E` | `#4DAB9A` | `#E08A3C` | `#EC6A67` |
| `ambar` | `#17120C` | `#1F1911` | `#292117` | `#33291C` | `#3A2F20` | `#917E62` | `#F0E6D6` | `#BCAE96` | `#A29478` | `#665843` | `#EBAA3A` | `#241600` | `#4DAB9A` | `#E08A3C` | `#EC6A67` |
| `grafito` | `#232323` | `#1C1C1C` | `#2B2B2B` | `#353535` | `#3E3E3E` | `#9A9A9A` | `#EDEDED` | `#BDBDBD` | `#ABABAB` | `#707070` | `#D6D6D6` | `#1F1F1F` | `#4DAB9A` | `#E08A3C` | `#EC6A67` |

---

## 6. Colores de bloque (`--block-*-*`)

Se almacenan por **nombre semántico**; el tema resuelve el par texto/fondo legible.

| Nombre | Claro (`--block-*-text` / `--block-*-bg`) | Oscuro (`--block-*-text` / `--block-*-bg`) |
|---|---|---|
| `gray` | `#6B6A66` / `#EBEAE6` | `#A3A29E` / `#2F2F2E` |
| `brown` | `#8A4F2A` / `#EFE3DA` | `#C98B5E` / `#3A2F27` |
| `red` | `#C0312F` / `#FBE3E1` | `#EC6A67` / `#472624` |
| `orange` | `#A8540A` / `#FCE8D3` | `#E08A3C` / `#46301B` |
| `yellow` | `#8A6500` / `#FBF0C2` | `#D9AE3A` / `#463A16` |
| `green` | `#1B7F4E` / `#DDF1E5` | `#5BC08A` / `#1F3A2B` |
| `blue` | `#0B6BCB` / `#DCEBFA` | `#5CA6D6` / `#1D3447` |
| `purple` | `#7A3FB5` / `#EBE0F7` | `#B58AE0` / `#33283F` |
| `pink` | `#B5307A` / `#F8DFEC` | `#E06BA8` / `#42263A` |

---

## 7. Subrayados, portadas, acentos 4×84 y diagramas

### Colores de subrayado (`--underline-*`)

Intensidad global `--underline-strength`: `1` (claro) / `0.55` (oscuro).

| Nombre | Claro | Oscuro |
|---|---|---|
| `yellow` | `#F5C400` | `#E6B422` |
| `orange` | `#F58A1F` | `#E8893A` |
| `red` | `#EE4B4B` | `#E55F5F` |
| `pink` | `#EB5FA3` | `#DD6FA8` |
| `purple` | `#9B6BF0` | `#A98BE0` |
| `blue` | `#3D91F0` | `#5B9FD8` |
| `green` | `#2FBF7A` | `#4BB783` |
| `gray` | `#8B8F98` | `#9A9DA3` |
| `brown` | `#B07A52` | `#B58463` |

### Portadas con degradado suave (`--cover-*`)

| Nombre | Claro (`135deg`) | Oscuro (`135deg`) |
|---|---|---|
| `sand` | `#F3E7D3` → `#E9D4B5` | `#4A3D2A` → `#33291C` |
| `sage` | `#DCE8DA` → `#BFD6C2` | `#2E4033` → `#22302A` |
| `sky` | `#DCEBFA` → `#B9D6F2` | `#243C52` → `#1A2B3B` |
| `lavender` | `#E7DDF5` → `#D2C3EC` | `#3A2F4F` → `#2A223B` |
| `rose` | `#F6DDE6` → `#EDBFD1` | `#4D2E3C` → `#37212B` |
| `graphite` | `#E4E3DF` → `#C9C7C0` | `#3A3A39` → `#2A2A29` |

Defaults del editor de portadas (`coverEditor`): `neutral: #808080`, `gradientStart: #f3e7d3`, `gradientEnd: #b9d6f2`, `gradientThird: #e9d4b5`.

### Acentos compartidos 4×84 (`accents.ts`)

- **Formato:** `#rrggbb` (sólido) o `#rrggbb~#rrggbb` (degradado de 2 paradas).
- **Cuadrícula:** `ACCENT_COLUMNS = 12` columnas (`FAMILY_HUES`: `0, 20, 38, 54, 84, 134, 168, 194, 218, 246, 278, 326`) × `7` filas = `84` tonos.
- **Paletas exportadas:** `VIVID_ACCENTS` (84), `PASTEL_ACCENTS` (84), `GRADIENT_ACCENTS` (84) y `NEUTRAL_ACCENTS` (84: columna 0 acromática pura `#ffffff` → `#000000` + 11 subtonos neutros).
- **Límite de guardados:** `MAX_SAVED_ACCENTS = 64`.
- **Variables en runtime:**
  - `customAccentVars(accent)`: `--c-accent`, `--c-accent-text`, `--c-on-accent`, y `--c-accent-fill` (solo degradados).
  - `stickySurfaceVars(surface)`: `--c-text`, `--c-text-muted`, `--c-text-placeholder`, `--c-border`, `--c-border-control`, `--c-raised`, `--c-card` calculados para mantener contraste AA ≥ 4.5:1 en estilos `"fill"` y `"panel"`.
- **16 `colorPresets` (`ColorInput`):** `#ef4444`, `#f97316`, `#f59e0b`, `#eab308`, `#84cc16`, `#22c55e`, `#14b8a6`, `#06b6d4`, `#3b82f6`, `#6366f1`, `#8b5cf6`, `#d946ef`, `#ec4899`, `#64748b`, `#1f2937`, `#ffffff`.

### Paleta y esquemas de diagramas (`diagramPalette.ts`)

- **Mapeo base `DIAGRAM_COLORS`:** `blue` → `--block-blue-bg` (`#dbeafe`), `green` → `--block-green-bg` (`#dcfce7`), `yellow` → `--block-yellow-bg` (`#fef9c3`), `red` → `--block-red-bg` (`#fee2e2`), `purple` → `--block-purple-bg` (`#ede9fe`), `orange` → `--block-orange-bg` (`#ffedd5`), `gray` → `--block-gray-bg` (`#e5e7eb`), `white` → `--c-card` (`#ffffff`).
- **IDs extendidos (`DIAGRAM_PALETTE_IDS`):** + `brown`, `pink`, `ink`.
- **Aspectos (`DIAGRAM_LOOKS`):** `clean`, `sketch`, `mono`.
- **Esquemas (`DIAGRAM_SCHEME_PRESETS`):** `semantic`, `monochrome`, `pastel`, `page-accent`, o `accent:<CustomAccent>`.
- **Roles semánticos (`DIAGRAM_SEMANTIC_ROLES`):** `start`, `end`, `decision`, `process`, `entity`, `container`, `note`, `danger`.

---

## 8. Tipografía, densidad y 14 fuentes locales

### Escala tipográfica (`typography`)

| Nivel | Tamaño (`--text-*-size`) | Interlineado (`--text-*-line`) | Peso (`--text-*-weight`) |
|---|---|---|---|
| `pageTitle` | `48px` | `56px` | `700` |
| `h1` | `28px` | `36px` | `700` |
| `h2` | `22px` | `30px` | `600` |
| `h3` | `18px` | `26px` | `600` |
| `reading` | `17px` | `28px` | `400` |
| `dialogTitle` | `18px` | `24px` | `600` |
| `component` | `14px` | `20px` | `600` |
| `ui` | `14px` | `20px` | `400` |
| `uiSmall` | `13px` | `18px` | `500` |
| `note` | `12px` | `16px` | `500` |
| `label` | `11px` | `14px` | `600` |

### Overrides de densidad compacta (`:root[data-density="compact"]`)

| Variable | Base (`comfortable`) | Compacta (`compact`) |
|---|---|---|
| `--density-pad` | `0px` | `-4px` |
| `--text-reading-size` | `17px` | `16px` |
| `--text-reading-line` | `28px` | `24px` |

### Pilas base

- `--font-sans`: `"Inter Variable", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`
- `--font-serif`: `"Source Serif 4 Variable", Georgia, "Times New Roman", serif`
- `--font-mono`: `"JetBrains Mono Variable", ui-monospace, "SF Mono", Menlo, Consolas, monospace`
- `--font-content`: `var(--font-sans)` (cambia con `data-font="serif|mono"`)
- `--font-headings`: `var(--font-content)`

### 14 fuentes locales empaquetadas (`pageFonts`, SIL OFL, sin red)

| ID (`--font-<id>`) | Etiqueta | Familia | Archivo | Categoría |
|---|---|---|---|---|
| `inter` | Inter | Inter Variable | `inter-latin-wght-normal.woff2` | Sans |
| `geist` | Geist | Geist Variable | `geist-latin-wght-normal.woff2` | Sans |
| `nunito` | Nunito | Nunito Variable | `nunito-latin-wght-normal.woff2` | Sans |
| `source-serif` | Source Serif | Source Serif 4 Variable | `source-serif-4-latin-wght-normal.woff2` | Serif |
| `lora` | Lora | Lora Variable | `lora-latin-wght-normal.woff2` | Serif |
| `merriweather` | Merriweather | Merriweather Variable | `merriweather-latin-wght-normal.woff2` | Serif |
| `jetbrains-mono` | JetBrains Mono | JetBrains Mono Variable | `jetbrains-mono-latin-wght-normal.woff2` | Mono |
| `fira-code` | Fira Code | Fira Code Variable | `fira-code-latin-wght-normal.woff2` | Mono |
| `atkinson` | Atkinson Hyperlegible | Atkinson Hyperlegible Next Variable | `atkinson-hyperlegible-next-latin-wght-normal.woff2` | Accesibilidad |
| `caveat` | Caveat | Caveat Variable | `caveat-latin-wght-normal.woff2` | Manuscrita |
| `comic-neue` | Comic Neue | Comic Neue | `comic-neue-latin-400-normal.woff2` | Manuscrita |
| `patrick-hand` | Patrick Hand | Patrick Hand | `patrick-hand-latin-400-normal.woff2` | Manuscrita |
| `indie-flower` | Indie Flower | Indie Flower | `indie-flower-latin-400-normal.woff2` | Manuscrita |
| `kalam` | Kalam | Kalam | `kalam-latin-400-normal.woff2` | Manuscrita |

### Variables de estilo de página (`pageStyle`)

| Grupo | Variables y valores |
|---|---|
| Anchos | `--page-width-narrow: 800px` · `--page-width-normal: 960px` · `--page-width-wide: 1280px` |
| Tamaño base | `--page-text-small: 15px` · `--page-text-normal: 17px` · `--page-text-large: 19px` |
| Interlineado | `--page-leading-compact: 1.45` · `--page-leading-normal: 1.625` · `--page-leading-relaxed: 1.85` |
| Separación | `--page-gap-compact: 0.5em` · `--page-gap-normal: 0.75em` · `--page-gap-relaxed: 1.1em` |
| Altura de portada | `--cover-height-low: 180px` · `--cover-height-medium: 260px` · `--cover-height-high: 340px` |

---

## 9. Espaciado y radios

### Espaciado (base 4 px)

`--space-1: 4px` · `--space-2: 8px` · `--space-3: 12px` · `--space-4: 16px` · `--space-5: 20px` · `--space-6: 24px` · `--space-8: 32px` · `--space-10: 40px` · `--space-12: 48px`.

### Radios (`--radius-*`)

| Token | Variable | Valor | Uso típico |
|---|---|---|---|
| `none` | `--radius-none` | `0px` | Cortes rectos |
| `xs` | `--radius-xs` | `2px` | `Input inline`, etiquetas micro |
| `base` | `--radius-base` | `4px` | `Button`, `Checkbox`, pastillas |
| `md` | `--radius-md` | `6px` | Campos, `ChoiceMenu`, `Popover`, `Menu` |
| `lg` | `--radius-lg` | `8px` | `Card`, `Dialog`, `ViewSection`, `FloatingToolbar` |
| `full` | `--radius-full` | `9999px` | `Radio`, `Switch`, `CountBadge`, muestras |

---

## 10. Elevación, movimiento y `@keyframes`

### Elevación (`--elevation-*`)

| Nivel | Claro (`box-shadow`) | Oscuro (sin sombra difusa, escalón de superficie) |
|---|---|---|
| `1` | `0px 1px 2px rgba(55, 53, 47, 0.06)` | `none` (`--c-sidebar`) |
| `2` | `0px 2px 4px rgba(55, 53, 47, 0.08)` | `none` (`--c-card`) |
| `3` | `0px 8px 16px rgba(55, 53, 47, 0.12)` | `none` (`--c-raised`) |
| `4` | `0px 16px 32px rgba(55, 53, 47, 0.18)` | `none` (`--c-raised`) |

### Duraciones (`--motion-*`) y curvas (`--ease-*`)

| Token | Variable | Valor |
|---|---|---|
| `instant` | `--motion-instant` | `0ms` |
| `fast` | `--motion-fast` | `100ms` |
| `base` | `--motion-base` | `150ms` |
| `slow` | `--motion-slow` | `220ms` |
| `exit` | `--motion-exit` | `120ms` |
| `theme` | `--motion-theme` | `150ms` |

- `--ease-out`: `cubic-bezier(0.2, 0, 0, 1)`
- `--ease-in`: `cubic-bezier(0.4, 0, 1, 1)`

### Las 9 animaciones `@keyframes` en `tokens.css`

| Keyframe | Duración | Curva | Transformación (`from` → `to`) | Selector que lo dispara |
|---|---|---|---|---|
| `v-drawer-in` | `--motion-slow` | `--ease-out` | `translateX(100%)` → `none` | `[data-drawer][data-state="open"]` |
| `v-drawer-out` | `--motion-slow` | `--ease-in` | `none` → `translateX(100%)` | `[data-drawer][data-state="closed"]` |
| `v-sidepanel-in` | `--motion-slow` | `--ease-out` | `opacity: 0; translateX(100%)` → `opacity: 1; none` | `[data-side-panel][data-state="open"]` |
| `v-sidepanel-out` | `--motion-exit` | `--ease-in` | `opacity: 1; none` → `opacity: 0; translateX(100%)` | `[data-side-panel][data-state="closed"]` |
| `v-dialog-in` | `--motion-slow` | `--ease-out` | `opacity: 0; translate(-50%, 6px) scale(0.97)` → `translate(-50%, 0) scale(1)` | `[data-dialog-content][data-state="open"]` |
| `v-pop-in` | `--motion-base` | `--ease-out` | `opacity: 0; translateY(-4px) scale(0.98)` → `opacity: 1; none` | `[data-pop][data-state="open"]` |
| `v-alert-in` | `--motion-base` | `--ease-out` | `opacity: 0; translateY(-6px)` → `opacity: 1; none` | `[data-inline-alert]` |
| `v-fade-in` | `--motion-base` / `--motion-fast` | `linear` / `--ease-out` | `opacity: 0` → `opacity: 1` | `[data-dialog-overlay]`, `[data-drawer-overlay]`, `[data-floating-toolbar]`, `[data-fade-in]` |
| `v-fade-out` | `--motion-slow` | `linear` | `opacity: 1` → `opacity: 0` | `[data-drawer-overlay][data-state="closed"]` |

---

## 11. Capas `z-index` y tamaños estructurales

### Capas (`--z-*`) y offsets compuestos

| Token | Variable | Valor | Uso |
|---|---|---|---|
| `content` | `--z-content` | `0` | Contenido base del documento |
| `sticky` | `--z-sticky` | `10` | Cabeceras y barras adhesivas |
| `sidebarOverlay` | `--z-sidebar-overlay` | `30` | Barra lateral superpuesta (`< 1 040 px`) |
| `menu` | `--z-menu` | `40` | `ContextMenu` y `FloatingToolbar` |
| `tooltip` | `--z-tooltip` | `50` | Tooltips base fuera de modales |
| `scrim` | `--z-scrim` | `55` | Velo de `Dialog`, `ConfirmDialog`, `Drawer` |
| `dialog` | `--z-dialog` | `60` | `Dialog`, `ConfirmDialog`, `Drawer`, `SidePanel`, `Lightbox` |
| `toast` | `--z-toast` | `70` | `ToastViewport` |
| `skipLink` | `--z-skip-link` | `100` | Enlace de salto accesible |

Offsets compuestos para superficies anidadas:
- `Popover`: `calc(var(--z-dialog) + 5)` (`65`)
- `Tooltip`: `calc(var(--z-dialog) + 8)` (`68`)
- `Menu` / `ChoiceMenu`: `calc(var(--z-dialog) + 10)` (`70`)

### Tamaños estructurales (`--size-*`)

| Token | Variable | Valor | Rol |
|---|---|---|---|
| `modalS` | `--size-modal-s` | `400px` | `Dialog size="s"` y `ConfirmDialog` |
| `modalM` | `--size-modal-m` | `520px` | `Dialog size="m"` (estándar) |
| `modalL` | `--size-modal-l` | `720px` | `Dialog size="l"` |
| `popoverMax` | `--size-popover-max` | `360px` | Máximo de `Popover`, `Menu`, `ContextMenu`, `EmptyState` |
| `panelWidth` | `--size-panel-width` | `380px` | `SidePanel` y `Drawer size="m"` |
| `drawerWidth` | `--size-drawer-width` | `560px` | `Drawer size="l"` |
| `paletteWidth` | `--size-palette-width` | `640px` | `CommandPalette` |
| `sidebarWidth` | `--size-sidebar-width` | `240px` | Barra lateral persistente |
| `headerHeight` | `--size-header-height` | `44px` | Barra superior |
| `readingWidth` | `--size-reading-width` | `960px` | Columna de lectura centrada |
| `windowMargin` | `--size-window-margin` | `24px` | Margen mínimo a bordes de ventana |
| `windowMin` | `--size-window-min` | `900px` | Ancho mínimo soportado de escritorio |
