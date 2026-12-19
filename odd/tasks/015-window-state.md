---
feature: 015-window-state
status: done
created: 2026-12-19
updated: 2026-12-19
authorized-by: usuario / 2026-12-19 / spec 015 Fase A (T-009..T-012)
delivery: ask-on-risk
test-runner: bun run test
---
## Specs
- S1 (RF-6): primera apertura maximizada; en las siguientes, restaurar tamaño, posición y maximizado guardados.
- S2 (RNF-1): `tauri-plugin-window-state` es la única dependencia nueva y queda justificada aquí.
- S3 (RF-7): anotar el asa de arrastre de BlockNote y su API de movimiento (solo investigación).

## Justificación de la dependencia (RNF-1)
- **Qué:** `tauri-plugin-window-state = "2"` (resuelve a 2.5.0; tauri 2.12.5). Plugin oficial de `tauri-apps/plugins-workspace`, misma familia y versión mayor que los plugins ya usados (`single-instance`, `notification`, `dialog`, `global-shortcut`).
- **Por qué no código propio:** guardar y restaurar la ventana bien exige seguir eventos `Moved`/`Resized`, recordar el tamaño previo al maximizar, ignorar el minimizado, comprobar que el monitor guardado sigue conectado y escribir al salir. Son unas 300 líneas que el plugin ya mantiene para Windows, Linux y macOS. Rehacerlas solo añadiría fallos por plataforma.
- **Alcance:** solo en Rust (`apps/desktop/src-tauri`). Se registra con `with_denylist(&["capture", "reminder"])`: restaurar la ventana de recordatorio llamaría a `set_focus` y le quitaría el foco a la app en uso (RF-11), y la captura se centra cada vez. El frontend no usa la API JS del plugin, así que **no hace falta ningún permiso** en `capabilities/default.json`. No toca `packages/modules` ni `platform-*`.
- **Primer arranque:** el plugin solo llama a `maximize()` si lo guardado estaba maximizado; nunca desmaximiza. Con `"maximized": true` en `tauri.conf.json` (T-008), en Linux (GTK ignora `resize` sobre una ventana maximizada) la app abriría maximizada siempre y nunca restauraría un tamaño normal. Por eso se quitó esa clave y `main.rs` (`setup`) maximiza `main` solo si no existe `app_config_dir()/.window-state.json` (`AppHandleExt::filename()`). Así se cumple RF-6 en todos los SO, y los instaladores también, porque `scripts/brand-overrides.mjs` reemplaza `app.windows` y perdía `maximized`. Esto se aparta de lo que dice `plan.md` («la primera apertura cae en el maximizado de la configuración»).
- **Riesgos:**
  - El estado se escribe al salir (`RunEvent::Exit`). Si la app se mata o se cae, no se guarda y la siguiente apertura vuelve a maximizar. Es aceptable.
  - Si la persona sale desde la bandeja con la ventana oculta, se guarda `visible=false`. El plugin no oculta la ventana (solo llama a `show()` cuando estaba visible) y la ventana se crea visible por configuración, así que abre igual.
  - Un monitor desconectado hace que el SO decida la posición (el plugin lo comprueba).
  - Riesgo previo, sin relación con este cambio: `brand-overrides.mjs` también pierde `dragDropEnabled: false` en los instaladores.

## Notas para RF-7: arrastre de bloques
Versión: `@blocknote/core`, `@blocknote/react` y `@blocknote/mantine` **0.57.0** (según `bun.lock`). No hubo permiso para leer `node_modules/@blocknote` en local. Las notas salen del código fuente público de la etiqueta `v0.57.0` en GitHub (`TypeCellOS/BlockNote`).

**Asa (DOM)**
- La raíz del menú lateral es `.bn-side-menu`.
- El asa es `react/.../SideMenu/DefaultButtons/DragHandleButton.tsx`: un `Components.SideMenu.Button` con `className="bn-button"` y `draggable={true}`, dentro de un `Menu.Trigger`. Su icono es `<MdDragIndicator data-test="dragHandle"/>`.
- Selector estable: `.bn-side-menu [draggable="true"]` (o `.bn-side-menu .bn-button:has([data-test="dragHandle"])`).
- Lleva `onDragStart={(e) => sideMenu.blockDragStart(e, block)}` y `onDragEnd={sideMenu.blockDragEnd}`. Al abrir el menú del asa se llama a `sideMenu.freezeMenu()`, y al cerrarlo, a `unfreezeMenu()`.

**Arrastre actual (HTML5, falla en WebKitGTK/WebView2)**
- `core/.../SideMenu/dragging.ts`: `dragStart(e: { dataTransfer: DataTransfer | null; clientY: number }, block, editor)`. Usa `MultipleNodeSelection` sobre el bloque y llena `dataTransfer` con `blocknote/html`, `blocknote/parent`, `text/html` y `text/plain`, con `effectAllowed = "move"`.
- La imagen de arrastre es un clon con `.bn-drag-preview`.
- La caída la resuelve `registerBlockDropHandlers` (`blockDropHandling`), dentro de `mount` de `SideMenuExtension`.
- `SideMenuExtension` expone `setMenuElement`, `blockDragStart`, `blockDragEnd`, `menuFrozen`, `freezeMenu`, `unfreezeMenu` y `hideMenuIfNotFrozen`. El bloque bajo el puntero se detecta con `mousemove` sobre la raíz, y `refresh()` usa `elementsFromPoint`.
- Bloques en el DOM: `.bn-block-outer[data-id="<id>"]` (ya se usa en `BlockDragMenu.tsx`, `BlockHeader`).

**API de movimiento (`BlockNoteEditor`, 0.57.0): no existe `moveBlocks`/`moveBlock`**
- `insertBlocks(blocksToInsert: PartialBlock[], referenceBlock: BlockIdentifier, placement: BlockPlacement = "before")`, donde `placement` es `"before" | "after"` (y `"nested"`).
- `removeBlocks(blocksToRemove: BlockIdentifier[])`
- `replaceBlocks(blocksToRemove: BlockIdentifier[], blocksToInsert: PartialBlock[])`
- `moveBlocksUp(blockIdentifier?: BlockIdentifier)` / `moveBlocksDown(blockIdentifier?: BlockIdentifier)`: solo una posición.
- `getBlock(id): Block | undefined`, `setSelection(start, end)` y `transact<T>(cb: (tr) => T): T` (agrupa en un solo paso de deshacer).
- Para mover a un destino arbitrario (T-014+): `editor.transact(() => { const b = editor.getBlock(id)!; editor.removeBlocks([id]); editor.insertBlocks([b], targetId, placement); })`. Antes, comprobar que `targetId !== id` y que el destino no es descendiente del bloque.

**Uso actual en el repo:** `packages/modules/src/editor/editing/ui/BlockDragMenu.tsx` usa `SideMenuController` con `SideMenu`/`dragHandleMenu={BlockMenu}` y lee el bloque con `useExtensionState(SideMenuExtension, { selector: s => s?.block })`. Mueve con `setSelection(id, id)`, `focus()` y `moveBlocksUp()`/`moveBlocksDown()` (opciones «Subir/Bajar» como alternativa al arrastre en Windows). El arrastre del asa sigue siendo el HTML5 de BlockNote.

## Tareas
- [x] T-003 route=inline commit=- prueba AltGr en `settings/domain/shortcuts.test.ts`. Risk: none
- [x] T-009 route=inline commit=- plugin en `Cargo.toml` + `main.rs` (denylist + maximizar en el primer arranque); se quitó `maximized` de `tauri.conf.json`. Risk: ítem 1 (se aparta de plan.md; motivo arriba)
- [x] T-010 route=inline commit=- sin permiso en capabilities (no se usa la API JS); `cargo check` en verde. Risk: none
- [x] T-011 route=inline commit=- esta ficha. Risk: none
- [x] T-012 route=inline commit=- notas RF-7 (fuente pública v0.57.0; `node_modules` sin permiso de lectura). Risk: none

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-003 | vitest settings/domain/shortcuts.test.ts | 13 passed | 2026-12-19 |
| T-009/T-010 | `cargo check` (apps/desktop/src-tauri) | Finished `dev` profile, sin errores | 2026-12-19 |

## Log
- L1: spec 015 Fase A, tareas T-003 y T-009 a T-012
