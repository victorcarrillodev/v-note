# Spec 011 — Coherencia visual y de interacción (UI/UX)

## 1. Objetivo
Que cualquier pantalla, sección o componente nuevo de v-note se vea y se comporte igual que el resto, **sin depender de la memoria de quien lo escribe** (persona o agente), y llevar lo existente a ese mismo estándar por oleadas.

## 2. Diagnóstico (auditoría del código, 2026-12-13)
El sistema de diseño **ya existe y es bueno**: `packages/shared/src/design` (tokens claro/oscuro con contraste verificado, 25 componentes, `docs/design/guia-de-estilo.md`, catálogo, prueba «sin valores sueltos»). El problema no es que falte; es que **no se usa de forma obligatoria y los controles automáticos solo vigilan una parte**.

| Hallazgo | Evidencia |
|---|---|
| Botones crudos en vez de `Button`/`IconButton` | 208 `<button>` fuera del sistema frente a 161 `<Button>` + 27 `<IconButton>`; el 56 % usa el estándar. Peores: `PageHeader` (16), `diagram/Organizers` (14), `DiagramEditor` (11), `MindMapEditor`, `CommentsPanel`, `CalendarView` |
| Campos crudos en vez de `TextField`/`Select`/`TextArea` | 95 `<input>`, 10 `<textarea>`, 3 `<select>` fuera del sistema (backup, spellcheck, tags, editor) frente a 12 `TextField` + 21 `Select` |
| **Tokens inexistentes** | `var(--radius-sm)` no está definido y se usa en 6 sitios (`ConflictNotice`, `UnifiedBackupPanel`, `DateInput`, `CodeBlock`): el navegador lo ignora y el radio queda en 0 |
| Escalas por defecto de Tailwind en lugar de tokens | 52 usos de `text-sm/xs/base/lg` (la guía exige `--text-*-size`), 30 `rounded-sm/md/lg`, 71 `rounded` sin token |
| Superpuestos propios | 8 archivos con `fixed inset-0`/`role="dialog"` propio (`ExportDialog`, `CommandPalette`, `CanvasFrame`, `BoardView`, `BackupPanel`, `AppShell`, `PageHeader`, `App`) frente a `Dialog`/`ConfirmDialog`/`Drawer` (17 usos). Los avisos `role="alert|status"` sueltos son 80 frente a 32 `InlineAlert` |
| Tooltips con `title=` | 122 atributos `title` frente a 1 `Tooltip`; la guía exige tooltip en todo ícono solo |
| CSS propio sin vigilancia | 6 archivos `.css` con valores sueltos (`charts.css`: 7 hex y 11 px; `code.css`: 121 hex de tema de sintaxis; `weblinks.css`) |
| Estilos en línea | 126 `style={{` (por clasificar: dinámicos legítimos vs. visuales) |
| **Reinvención por el propio agente** | `weblinks.css` (spec 010) recrea `Button` (`.vn-wl-btn`), `Segmented` (`.vn-wl-seg`), `Popover` (`.vn-wl-pop`) y `TextField`. Es el patrón típico: nadie le dijo al agente qué componente existía, y ninguna prueba falló |

### Por qué se repite (causas raíz)
1. **No hay «puerta de entrada»**: la guía está en `docs/design` y el estándar en código, pero `AGENTS.md` no obliga a consultarlos al crear UI, y no hay una guía de «necesito X → uso Y».
2. **Los controles automáticos son parciales**: `looseValues` solo detecta hex, `[px]` arbitrarios y `<svg>`. No detecta variables CSS inexistentes, escalas de Tailwind, elementos crudos, superpuestos propios ni CSS nuevo.
3. **El catálogo no es una prueba**: El catálogo (`shell/ui/catalog/Catalog`, abierto desde `apps/web/catalog.html`) es una página de desarrollo con una prueba de humo; no está verificado que cubra todos los componentes ni se comparan capturas.
4. **Huecos reales del sistema** que empujan a improvisar: barra flotante/emergente anclada a un punto (la usan `PasteAsMenu`, `TextLinkMenu`, `SpellMenu`), fila de acciones de una tarjeta, estado vacío, sección de ajustes. Si el componente no existe, se inventa.

## 3. Propuesta
Cuatro capas, de la más barata a la más fuerte. La skill sola **no basta** (se puede ignorar); por eso va acompañada de pruebas que la hacen valer.

### C1. Skill de proyecto `vnote-ui` (la «puerta de entrada»)
Archivo `.claude/skills/vnote-ui/SKILL.md`, invocada **antes de crear o cambiar cualquier UI**. Contiene, en pocas líneas y enlazando a la guía en vez de copiarla:
- Árbol de decisión «necesito… → uso…» (botón → `Button`/`IconButton`; elegir una opción → `Segmented`/`Tabs`/`Select`; emergente anclado → `Popover`; confirmar → `ConfirmDialog`; aviso → `InlineAlert`; ícono → `Icon`, etc.), generado desde `index.ts` para que no caduque.
- Reglas duras: solo tokens (`--c-*`, `--text-*-size`, `--radius-*`, `--space-*`, `--elevation-*`, capas), nunca `text-sm`/`rounded-md`/hex/`px`; un solo botón primario por vista; ícono solo = `IconButton` con nombre y tooltip.
- Procedimiento: (1) buscar en el catálogo, (2) si falta, **proponer el componente al sistema** (regla de 2: a la segunda necesidad se promueve a `shared/design`, nunca CSS local), (3) añadirlo al catálogo con sus estados, (4) correr `bun run test` (puerta).
- Lista de verificación de salida: estados (reposo, hover, foco, activo, deshabilitado, error, carga, vacío), teclado, claro/oscuro, `es`/`en`, 900 px de ancho.
- Se enlaza desde `AGENTS.md` («Reglas») y `docs/constitution.md` para que aplique también sin invocarla.

### C2. Puertas automáticas (el sistema se defiende solo)
Ampliar `packages/shared/src/design/looseValues.ts` y su `baseline` (solo puede encogerse, como `architecture.legacy.json`):
1. Variable CSS usada y **no definida** en `tokens.css` (habría atrapado `--radius-sm`).
2. Escala por defecto de Tailwind (`text-sm|xs|base|lg`, `rounded-sm|md|lg|xl`, `shadow-*`, colores de paleta).
3. `<button>`, `<input>`, `<select>`, `<textarea>` fuera de `shared/design` (con línea base por archivo).
4. Superpuesto propio (`fixed inset-0`, `role="dialog"`, `aria-modal`) fuera de `shared/design`.
5. `z-index` y `style={{` con colores/medidas fuera de tokens.
6. **Archivo `.css` nuevo** fuera de una lista permitida (`shared/design`, editor/código, gráficas); el resto debe usar clases de Tailwind con tokens.
7. Ícono solo sin `IconButton`/`Tooltip` y `title=` como tooltip.
8. Cada componente exportado de `shared/design` debe aparecer en el catálogo (prueba de cobertura).

### C3. Cerrar los huecos del sistema (para que no haga falta improvisar)
Inventario y alta de lo que hoy se reinventa: `FloatingToolbar` (emergente anclado a un punto/selección con foco y Esc), `ActionBar` (fila de acciones de un bloque/tarjeta), `EmptyState`, `SettingsSection`, `Disclosure`. Cada uno con estados, teclado y entrada en el catálogo. La lista definitiva sale de la tarea T-002.

### C4. Regresión visual
Capturas de referencia del catálogo y de ~12 pantallas clave (claro/oscuro, 900 y 1280 px) con la infraestructura `componentShots.e2e` existente; un cambio visual no intencionado rompe la prueba. Es lo que detecta incoherencias que el código no delata (espacios, alineación, jerarquía).

### Otras sugerencias consideradas
- **Hook de edición** (`PostToolUse` en `Edit/Write` de `*.tsx`/`*.css`) que corra el escáner sobre el archivo tocado y avise en el momento, no al final. Barato; se propone como complemento de C2.
- **Eslint** con reglas `no-restricted-syntax` para JSX crudo: descartado por ahora, duplica C2 y el repo ya tiene su propio escáner.
- **Storybook**: descartado; el catálogo propio cubre la necesidad sin otra dependencia (constitución, art. 1).

## 4. Migración de lo existente (por oleadas, sin big-bang)
Orden por exposición al usuario y por cantidad de infracciones; cada oleada retira entradas del `baseline`.
1. **Ya**: `--radius-sm` (6 sitios) y reescribir `weblinks.css` con `Button`/`Segmented`/`Popover`/`TextField`.
2. Editor: `PageHeader`, `CommentsPanel`, vistas de bases de datos (`CalendarView`, `BoardView`, `DatabaseView`, `RelationFields`).
3. Diagramas y mapas (`Organizers`, `DiagramEditor`, `MindMapEditor`, `StylePanels`).
4. Respaldo, ortografía, etiquetas, planificación.
5. Superpuestos propios → `Dialog`/`Drawer`/`ConfirmDialog`.
6. Tooltips `title=` → `Tooltip`.

## 5. Fuera de alcance
Rediseñar la identidad visual (paleta, tipografía, logotipo): **se conserva** la de la spec 002/006. Teléfono/tableta (la guía lo excluye). Tema de sintaxis de `code.css` (excepción documentada, no se migra).

## 6. Criterios de finalización
- `vnote-ui` existe, se enlaza desde `AGENTS.md` y probado en una tarea real (la siguiente UI nueva).
- Las ocho puertas de C2 pasan en CI con un `baseline` solo decreciente; una violación nueva falla `bun run test`.
- Cero variables CSS no definidas; cero `.css` fuera de la lista.
- Catálogo con cobertura del 100 % de `shared/design` y capturas de referencia.
- Oleadas 1–2 migradas; el resto con fecha y dueño en `tasks.md`.
- `bun run typecheck` y `bun run test` en verde.

## 7. Decisiones (resueltas con el dueño del producto, 2026-12-13)
| Tema | Decisión |
|---|---|
| Ubicación de la skill | Solo en el repo: `.claude/skills/vnote-ui/`; no se instala en la configuración global |
| Puertas automáticas | Fallan desde el primer día con línea base que solo puede encogerse; ninguna infracción nueva entra |
| Componentes nuevos (C3) | Los cinco aprobados: `FloatingToolbar`, `ActionBar`, `EmptyState`, `SettingsSection` y `Disclosure`. No se añaden más sin pasar por la regla de 2 |
