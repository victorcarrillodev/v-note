---
name: vnote-ui
description: Úsala SIEMPRE antes de crear o cambiar interfaz (componentes, pantallas, paneles, menús, diálogos, estilos CSS/Tailwind). Indica qué componente del sistema de diseño usar, qué tokens usar y qué pruebas de coherencia vigilan el resultado.
---

# vnote-ui: construir UI coherente

El sistema vive en `packages/shared/src/design` (se importa de `@vnote/shared/design`). **No se inventan botones, campos, menús, modales ni estilos**: se usa lo que hay, y si falta algo se añade al sistema (paso 3). La guía completa es `docs/design/guia-de-estilo.md`; el catálogo se abre con `apps/web/catalog.html`.

## Procedimiento (en este orden)
1. **Busca el componente** en `references/componentes.md` (generado desde el código) y en la tabla de abajo.
2. **Úsalo tal cual**, con sus variantes y estados. No lo envuelvas con otro CSS para «cambiarle el look».
3. **Si no existe**: no lo hagas local. A la **segunda** necesidad parecida se promueve a `shared/design` (con estados, teclado y entrada en el catálogo `shell/ui/catalog/Catalog.tsx`). Si es la primera y es muy pequeño, compónlo con piezas del sistema (`Button`, `Popover`, `ActionBar`…), sin CSS propio.
4. **Verifica**: `bun run typecheck` y `bun run test` (las pruebas de coherencia fallan si te saltas el sistema).

## Necesito… → uso…
| Necesito | Uso |
|---|---|
| Acción (una sola primaria por vista) | `Button` (`variant`: primary / secondary / ghost / danger; `size="sm"`; `loading`) |
| Acción solo con ícono | `IconButton` (el `label` es obligatorio y sale como tooltip) |
| Elegir una opción entre pocas | `Segmented`; muchas: `Select`; vistas de una página: `Tabs` |
| Texto, párrafo, número, contraseña | `TextField`, `TextArea` (etiqueta visible y error con mensaje) |
| Sí/no | `Switch` (ajuste inmediato) o `Checkbox` (formulario) |
| Emergente anclado a un botón | `Popover` · menú de acciones: `Menu` · clic derecho: `ContextMenu` |
| Emergente anclado a un punto/selección del editor | `FloatingToolbar` |
| Fila de acciones al pie de una tarjeta o bloque | `ActionBar` |
| Modal de formulario / confirmación destructiva / panel lateral | `Dialog` / `ConfirmDialog` / `SidePanel` o `Drawer` |
| Aviso persistente en su lugar | `InlineAlert` (temporales: `@vnote/shared/feedback`) |
| Nada que mostrar | `EmptyState` · cargando: `Skeleton` / `ProgressIndicator` |
| Sección de ajustes · bloque plegable | `SettingsSection` · `Disclosure` |
| Etiqueta de estado, contador, tarjeta, fila de lista | `Chip`, `CountBadge`, `Card`, `ListRow` |
| Ícono | `Icon name="…"` (mapa en `iconMap.ts`; nunca `<svg>` suelto) |

## Reglas duras (las pruebas las hacen cumplir)
- **Solo tokens**: colores `var(--c-…)`, tamaños `text-[length:var(--text-ui-size)]` (`--text-ui-small-size`, `--text-note-size`…), radios `rounded-[var(--radius-md)]`, sombras `shadow-[var(--elevation-2)]`, capas `z-[var(--z-menu)]`, espacios múltiplos de 4 px.
- **Prohibido**: hex o `rgb()`, `[12px]` arbitrarios, `text-sm`/`rounded-md`/`shadow-lg`/colores de paleta de Tailwind, `z-50`, `style={{ color… }}` literal, `<button>`/`<input>`/`<select>`/`<textarea>` crudos, modales propios (`fixed inset-0`, `role="dialog"`), `title=` como tooltip, variables CSS que no existen en `tokens.css` y archivos `.css` nuevos.
- **Excepción**: se documenta en la guía (sección «Excepciones al estándar») con motivo y aprobación; nunca se añade a las líneas base (`coherence.baseline.json`, `cssAllowlist.json`, `looseValues.baseline.json`), que **solo pueden encogerse**.

## Lista de verificación antes de dar la UI por terminada
- Estados: reposo, hover, activo, deshabilitado, error, carga, vacío. **Sin indicador de foco** (decisión del usuario): ni anillo, ni contorno, ni borde de acento; no lo propongas.
- Teclado completo y nombres accesibles (ícono solo = `IconButton`).
- Claro y oscuro, y hasta 900 px de ancho.
- Textos con i18n (es/en), nunca escritos a mano en el componente.
- Añadido al catálogo si es un componente nuevo del sistema.
