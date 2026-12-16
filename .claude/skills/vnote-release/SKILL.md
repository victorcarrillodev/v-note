---
name: vnote-release
description: Úsala SIEMPRE que el usuario pida preparar, subir o consultar una release, crear notas de versión, o pregunte en qué release/versión está el proyecto o cada módulo (web, desktop Linux/Windows/macOS, mobile Android/iOS).
---

# vnote-release: versionado modular y releases

Este proyecto usa **Changesets** (`.changeset/config.json`) con versionado independiente por módulo/app, sincronización automática hacia Tauri (`scripts/sync-versions.mjs`) y workflows en `.github/workflows/version-packages.yml` y `.github/workflows/release.yml`.

## 1. Cuando el usuario pregunte «¿en qué release estamos?» o «¿qué versión es?»

Inspecciona y reporta en una tabla clara:
1. **Versiones actuales de cada módulo/app** leyendo `package.json`:
   - `apps/web/package.json` (`@vnote/web` — Web / PWA)
   - `apps/desktop/package.json` (`@vnote/desktop` — Linux, Windows, macOS)
   - `apps/mobile/package.json` (`@vnote/mobile` — Android, iOS / Apple)
   - `packages/modules/package.json`, `packages/platform-tauri/package.json`, `packages/platform-web/package.json`, `packages/shared/package.json`
2. **Estado de pre-release:** revisa si existe `.changeset/pre.json`. Si existe, indica el canal activo (`alpha`, `beta`, `rc`); si no existe, es canal `stable`.
3. **Últimos tags publicados:** ejecuta `git tag --sort=-v:refname | head -n 20` para mostrar la última release etiquetada por módulo (`@vnote/desktop@…`, `@vnote/web@…`, `@vnote/mobile@…`, o `v…`).
4. **Pendientes y sincronía:** ejecuta `bun run version:check` y `bun run changeset status` para confirmar si `tauri.conf.json`/`Cargo.toml` están alineados y si hay changesets sin liberar.

## 2. Antes de preparar o subir una release (PREGUNTAR SIEMPRE)

**Nunca asumas el tipo de versión ni el canal.** Antes de crear el changeset o versionar, pregunta explícitamente al usuario (puedes usar `ask_question` o una lista breve):

1. **Módulos a incluir:** `@vnote/web`, `@vnote/desktop`, `@vnote/mobile`, o paquetes compartidos (`@vnote/modules`, `@vnote/platform-tauri`, `@vnote/platform-web`, `@vnote/shared`).
2. **Tipo de incremento:**
   - **Fix (`patch`)** — corrección de errores sin cambios incompatibles.
   - **Minor (`minor`)** — nueva funcionalidad compatible hacia atrás.
   - **Major (`major`)** — cambio grande o incompatible.
3. **Tipo / canal de versión:**
   - **Estable (`stable`)** — versión final sin sufijo (si `.changeset/pre.json` está activo, confirmar salir con `bunx changeset pre exit`).
   - **Beta (`beta`)** — pre-lanzamiento para pruebas (`-beta.N`).
   - **Alfa (`alpha`)** — pre-lanzamiento temprano (`-alpha.N`).
   - **Release Candidate (`rc`)** — candidata a estable (`-rc.N`).
4. **Notas de la versión:** qué texto incluir en el `CHANGELOG.md` y en el GitHub Release.

## 3. Procedimiento para ejecutar la release

1. **Canal de pre-release (si aplica):**
   - Para `alpha`, `beta` o `rc`: si `.changeset/pre.json` no está en ese tag, ejecuta `bunx changeset pre enter <alpha|beta|rc>`.
   - Para `stable`: si existe `.changeset/pre.json`, ejecuta `bunx changeset pre exit`.
2. **Registrar el changeset:** crea `.changeset/<slug>.md` con el frontmatter de los módulos elegidos y las notas de versión en español:
   ```markdown
   ---
   "@vnote/desktop": minor
   "@vnote/web": patch
   ---

   Descripción clara de los cambios para las notas de la versión.
   ```
3. **Aplicar versiones y sincronizar Tauri:**
   ```bash
   bun run version-packages
   ```
   Esto ejecuta `changeset version` (actualiza `package.json` y `CHANGELOG.md` de cada módulo) y `node scripts/sync-versions.mjs` (actualiza `src-tauri/tauri.conf.json` y `src-tauri/Cargo.toml` en `apps/desktop` y `apps/mobile` si está inicializado).
4. **Verificar antes de subir:**
   ```bash
   bun run version:check
   bun run typecheck
   bun run test
   ```
5. **Publicar:**
   - **Vía PR automático:** haz commit y push a `main` solo con el changeset (`.changeset/<slug>.md`); `.github/workflows/version-packages.yml` abrirá el PR de versión y creará los tags al fusionarse.
   - **Publicación directa (si el usuario pide subir la release ya):** tras correr `bun run version-packages`, haz commit de los cambios, ejecuta `bun run release:tag` y luego `git push origin main --follow-tags`. Los tags (`@vnote/desktop@*`, `@vnote/web@*`, `@vnote/mobile@*`) disparan `.github/workflows/release.yml` para compilar Desktop (Linux/Windows/macOS), Web (PWA) y Mobile (Android/iOS) con sus notas extraídas de `CHANGELOG.md`.
