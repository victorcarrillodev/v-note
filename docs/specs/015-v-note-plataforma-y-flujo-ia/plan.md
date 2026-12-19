# Plan: Spec 015 Plataforma, confiabilidad, estudio y flujo con IA

Orden de ejecución: **A (plataforma) → D (flujo IA) → B (confiabilidad) → C (estudio)**. D va antes de B y C para que los hooks vigilen todo lo que se construya después.

## Fase A: Compatibilidad de plataforma
- `packages/modules/src/settings/domain/shortcuts.ts`: `comboFromEvent` ignora `getModifierState("AltGraph")` (RF-1). `settings/ui/layout/AppShell.tsx`: lo mismo en `Ctrl+\`.
- `apps/desktop/src-tauri/crates/vnote-runner/src/lib.rs`: ejecutable `main.exe` en Windows (RF-2) y variables de sistema en `clean_env` (RF-3).
- `apps/desktop/src-tauri/src/commands/app_fs.rs`: `reveal_path` normaliza `/` → `\` en Windows (RF-4).
- `apps/desktop/src-tauri/src/main.rs`: `WEBKIT_DISABLE_DMABUF_RENDERER=1` en Linux si no está definido (RF-5).
- Ventana (RF-6): plugin `tauri-plugin-window-state` (solo ventana `main`). Sin `"maximized"` en `tauri.conf.json`: en GTK el plugin no puede desmaximizar y nunca restauraría un tamaño normal. `main.rs` maximiza solo en el primer arranque (no existe el archivo de estado). Ver `odd/tasks/015-window-state.md`.
- Arrastre por punteros (RF-7..9): módulo `editor/editing`.
  - `domain/dropTarget.ts` (puro): dado `clientY` y los rectángulos de los bloques, devuelve `{ id, side: "before" | "after" }`.
  - `ui/usePointerBlockDrag.ts`: en `pointerdown` sobre el asa cancela `dragstart`, sigue `pointermove`, pinta el indicador y en `pointerup` llama a `editor.moveBlocks`, o a `removeBlocks` + `insertBlocks`. Escape cancela.
  - Se conecta en `BlockDragMenu.tsx` (`BlockSideMenu`). Antes de empezar, leer el `SideMenu` de BlockNote (requiere permiso de lectura de `node_modules/@blocknote`).

## Fase D: Flujo de desarrollo con IA
- Hooks ya creados en `.claude/settings.json` con scripts en `scripts/claude/` (`hookInput.ts`, `postEdit.ts`, `guardBaselines.ts`, `stopCheck.ts`) y prueba en `tests/claudeHooks.test.ts` (RF-27..31).
- Skills nuevas en `.claude/skills/<nombre>/SKILL.md` con el mismo formato que `vnote-ui`: `vnote-platform`, `vnote-feature`, `vnote-i18n` y `vnote-verify-desktop` (RF-32..35).
- `AGENTS.md`: sección «Skills y hooks» que las enumere.

## Fase B: Confiabilidad
- **Diagnóstico (RF-10, RF-11):** puerto `SystemInfo` en `settings/ports`, con adaptador Tauri (comando Rust `system_info`: `std::env::consts::OS`, `XDG_SESSION_TYPE`, `WAYLAND_DISPLAY`, la bandera DMABUF y la versión) y adaptador web (`navigator.userAgent`). Lo muestra `settings/ui/SystemReport.tsx` con `Dialog` y `Button` del diseño. `formatReport()` es puro.
- **Historial (RF-12..15):** submódulo `content/history/`.
  - `domain/snapshots.ts` (puro): `shouldSnapshot(last, now)` y `prune(list, 50)`.
  - Migración `page_snapshots(page_id, created_at, content)` en `content/db/domain/migrations.ts`.
  - Repositorio `SqliteSnapshotRepo` y servicio `HistoryService`.
  - UI: `editor/page/ui/VersionsPanel.tsx`, abierta desde el menú de la página.
- **Respaldo cifrado (RF-16..18):** `backup/domain/crypto.ts` con WebCrypto (`deriveKey` PBKDF2-SHA256 de 600 000 iteraciones y `encrypt`/`decrypt` AES-GCM). La cabecera `VNENC1` lleva sal y IV. Se integra en el constructor de instantáneas y en la restauración. La contraseña va al llavero mediante el puerto `keychain` existente. El ajuste se muestra en `UnifiedBackupPanel`.

## Fase C: Estudio y uso diario
- **Plantillas (RF-19):** `content/pages/domain/templates.ts` con bloques puros por plantilla. Se elige en la acción «Nueva página desde plantilla» de la paleta (`palette`).
- **Nota diaria (RF-20):** caso de uso `openDailyNote(clock, pages)` en `content/pages/application`, con la acción `daily.open` y el atajo `Mod+Alt+D` en `settings/domain/shortcuts.ts`.
- **Modo enfoque (RF-22):** estado en `shell` (`AppShell`), que oculta barra lateral y paneles. Se alterna con el atajo `focus.toggle` (`Mod+Shift+.`) y se sale con Escape.
- **Anki CSV (RF-24):** `flashcards/domain/ankiCsv.ts` (puro, escapa comillas y saltos de línea). Se guarda con el `export_save` existente.
- **Asistente (RF-25, RF-26):** módulo `assistant/` con `ports/AiProvider.ts` (`complete(prompt)`), `application/assistant.ts` (resumir, tarjetas, explicar código) y adaptadores en `platform-*` (Ollama local por `fetch`, y API con clave en el llavero). Sin proveedor configurado no se muestran acciones.

## Riesgos
1. **Arrastre:** la API interna del `SideMenu` puede cambiar entre versiones. La lógica de destino queda pura y probada, y la integración se limita a un hook.
2. **Cifrado:** una contraseña perdida hace irrecuperable el respaldo. La UI debe advertirlo y pedir confirmación doble.
3. **Hooks lentos:** si el hook de edición pasa de 3 s, se restringe a los archivos del módulo editado.
4. **Dependencia nueva (`window-state`):** se justifica en la ficha ODD según `docs/constitution.md`.
