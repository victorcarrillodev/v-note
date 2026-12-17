# Línea base — Spec 013 (T-001, 2026-12-17)

Medida tras T-000 (suite en verde: 4 749 pruebas).

| Métrica | Valor | Meta |
|---|---|---|
| Líneas TS/TSX de producción (sin pruebas, `spikes`, `tests-e2e`) | 50 770 | ↓ |
| Líneas Rust | 2 346 | ↓ |
| Archivos de producción de más de 400 líneas (sin i18n) | 16 | 0 (salvo datos) |
| `any`, `@ts-ignore` y `eslint-disable` en producción | 55 | ≤ 10 |
| Duplicación TS de 15 o más líneas (`jscpd`) | 8 clones, 146 líneas (0.32 %) | 0 |
| Duplicación TS de 30 o más líneas | 0 | 0 |
| Excepciones de `coherence.baseline.json` | 3 | 0 |

## Duplicados (jscpd, 15 o más líneas)
- 22 líneas: `backup/application/applyRemoteSync.ts:177` ↔ `backup/application/workspacePatch.ts:302`
- 21 líneas: `backup/application/applyRemoteSync.ts:85` ↔ `backup/application/restore.ts:54`
- 19 líneas: `backup/application/applyRemoteSync.ts:85` ↔ `backup/application/workspacePatch.ts:37`
- 18 líneas: `backup/application/applyRemoteSync.ts:133` ↔ `backup/application/restore.ts:97`
- 18 líneas: `backup/application/applyRemoteSync.ts:177` ↔ `backup/application/restore.ts:189`
- 16 líneas: `backup/application/destinations/dropboxDestination.ts:58` ↔ `backup/application/destinations/googleDriveDestination.ts:45`
- 16 líneas: `editor/editing/ui/ColorsButton.tsx:14` ↔ `editor/editing/ui/UnderlineButton.tsx:19`
- 16 líneas: `backup/tauriSyncStateStore.ts:42` ↔ `backup/webSyncStateStore.ts:62`

## Archivos de más de 400 líneas
- `packages/modules/src/shell/ui/app/App.tsx` (1321)
- `packages/modules/src/backup/ui/UnifiedBackupPanel.tsx` (1157)
- `packages/modules/src/backup/domain/syncMerge.ts` (958)
- `packages/modules/src/backup/application/appBackupService.ts` (750)
- `packages/modules/src/backup/application/unifiedBackupController.ts` (737)
- `packages/modules/src/guide/ui/guidePlan.ts` (664)
- `packages/modules/src/backup/application/applyRemoteSync.ts` (663)
- `apps/desktop/src-tauri/src/main.rs` (601)
- `packages/modules/src/editor/diagram/ui/DiagramEditor.tsx` (535)
- `packages/modules/src/content/databases/domain/databaseService.ts` (533)
- `packages/modules/src/backup/application/syncOnboarding.ts` (456)
- `packages/modules/src/backup/application/destinations/googleDriveDestination.ts` (437)
- `packages/modules/src/backup/application/workspacePatch.ts` (433)
- `packages/modules/src/editor/session/ui/controller.ts` (409)
- `packages/modules/src/editor/page/ui/PageHeader.tsx` (409)
- `packages/modules/src/editor/diagram/ui/MindMapEditor.tsx` (407)

## knip (candidatos; cada uno se revisa a mano en T-004)

```
Unused dependencies (4)
apps/mobile/package.json: @vnote/platform-tauri
package.json: jszip
packages/modules/package.json: @dnd-kit/sortable, @radix-ui/react-alert-dialog, @radix-ui/react-dialog, @radix-ui/react-switch, @radix-ui/react-tabs, @radix-ui/react-toast, @radix-ui/react-toggle-group, @radix-ui/react-tooltip, dompurify, lucide-react
packages/platform-web/package.json: @vnote/shared
Unused devDependencies (2)
package.json: @testing-library/user-event
packages/shared/package.json: jsdom
Unlisted binaries (4)
tests-e2e/desktopShell.e2e.test.ts: zenity, Xwayland
tests-e2e/exportPdf.native.e2e.test.ts: Xwayland
tests-e2e/reminders.e2e.test.ts: dbus-monitor
tests-e2e/webdriver.ts: ss
Unused exports (29)
apps/desktop/src/contract/vitestShim.ts: describe, it, beforeEach, afterEach, expect
packages/modules/src/charts/domain/axes.ts: FONT
packages/modules/src/charts/domain/layout/radar.ts: RADAR_MIN, RADAR_MAX
packages/modules/src/charts/ui/ChartBlock.tsx: UnknownChart
packages/modules/src/charts/ui/ChartCanvas.tsx: datumShapes, ChartTable, warningText
packages/modules/src/charts/ui/TypeGallery.tsx: Thumb
packages/modules/src/charts/ui/exportActions.ts: svgOf
packages/modules/src/content/tasks/domain/taskIndex.ts: validDuration
packages/modules/src/editor/databases/ui/EmbeddedDatabase.tsx: useDatabaseEmbed
packages/modules/src/editor/databases/ui/FilterPanel.tsx: operatorsFor
packages/modules/src/editor/databases/ui/OptionsEditor.tsx: OPTION_TONES
packages/modules/src/editor/databases/ui/WeekGrid.tsx: HOUR_PX, MAX_LANES
packages/modules/src/editor/diagram/ui/ShapeNode.tsx: ActorOutline, ClassBody
packages/modules/src/editor/diagram/ui/metrics.ts: HIT_FINE, HIT_COARSE, MAX_SYMBOL_SCALE
packages/modules/src/editor/editing/ui/CodeBlock.tsx: CODE_LANGUAGES
packages/modules/src/editor/editing/ui/code/codeTheme.ts: loadCodeTheme, getCodeTheme, setCodeTheme
packages/modules/src/editor/editing/ui/linkOps.ts: inlineLink
packages/modules/src/editor/page/ui/cover/CoverArt.tsx: radiusCss, overlayCss
packages/modules/src/editor/page/ui/cover/encode.ts: COVER_JPEG_QUALITY
packages/modules/src/editor/page/ui/icon/emojiData.ts: EMOJI_GROUPS
packages/modules/src/editor/page/ui/icon/encodeIcon.ts: ICON_MAX_PX
packages/modules/src/editor/page/ui/options/FontSelect.tsx: DEFAULT_FONT
packages/modules/src/graph/ui/graphGeometry.ts: MIN_ZOOM, MAX_ZOOM
packages/modules/src/runner/ui/pythonEngine.ts: NAVIGATOR_ALLOWED
packages/modules/src/shell/ui/settings/SettingsView.tsx: SettingsContent
tests-e2e/cdp.ts: CHROME
tests-e2e/helpers.ts: chooseByLabel
tests-e2e/shotCompare.ts: SHOTS_DIR, UPDATE_SHOTS, MAX_PX, diffPng
tests-e2e/webdriver.ts: text (wd)
Unused exported types (2)
packages/modules/src/editor/canvas/ui/CanvasFrame.tsx: CanvasZoom, CanvasHistory
packages/modules/src/editor/canvas/ui/FloatingMenu.tsx: MenuAnchor
apps/web/pwa.manifest.d.ts
apps/web/pwa.manifest.ts
apps/web/src/catalog.tsx
docs/design/componentes/capture-ideal.ts
docs/manual/capture.ts
packages/modules/src/backup/application/destinations/localDestination.ts
packages/modules/src/shell/ui/identity/build-icons.ts
packages/modules/sync/src/application/sync.service.ts
packages/modules/sync/src/application/use-cases/github-auto-backup.ts
packages/modules/sync/src/application/use-cases/sync-with-google-drive.ts
packages/modules/sync/src/domain/services/vnote-file.service.ts
packages/platform-web/src/spellcheck/dictionaryLoader.ts
packages/platform-web/src/spellcheck/nspellEngine.ts
packages/platform-web/src/spellcheck/spellWorker.ts
packages/platform-web/src/spellcheck/webDictionaryLoader.ts
packages/shared/src/design/build-baseline.ts
packages/shared/src/design/build-coherence-baseline.ts
packages/shared/src/design/build-css.ts
packages/shared/src/design/build-guide.ts
packages/shared/src/design/build-skill.ts
packages/shared/src/design/check-file.ts
```

## Cierre (T-018, 2026-12-17)

Medido con el mismo filtro sobre `git ls-tree` en `09a46a7` (T-001) y en el cierre:

| Métrica | Inicio | Cierre |
|---|---|---|
| Líneas TS/TSX de producción | 51 577 | 51 355 |
| Líneas Rust (`src-tauri`) | 2 233 | 2 263 (cabeceras de los módulos `commands/`) |
| Archivos de más de 400 líneas (sin i18n) | 15 | 9 |
| `any`, `@ts-ignore` y `eslint-disable` | 52 | 43 (23 son dependencias de hooks a propósito) |
| Duplicados `jscpd` de 15 o más líneas (de la lista inicial) | 8 | 2 (no equivalentes) |
| Excepciones de `coherence.baseline.json` | 3 | 2 (documentadas en la guía) |

Pruebas en una copia limpia del cierre:
- `bun run typecheck`: 0 errores.
- `bun run test`: 4 732 de 4 732 pasan.
- `cargo test --workspace`: pasa.
- `bun run test:e2e`: 13 fallos, y los 13 ya fallaban antes de la spec. En `4741867^` fallaban 95 de 176 en este entorno, así que el refactor no introduce fallos nuevos.
