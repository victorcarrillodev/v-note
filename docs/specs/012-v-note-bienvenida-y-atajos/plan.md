# Plan — Spec 012 Bienvenida, sincronización inicial y atajos en texto

Sin módulos ni dependencias externas nuevas: los cambios se reparten respetando la arquitectura modular (`docs/architecture.md`) y el sistema de diseño (`@vnote/shared/design`, spec 011).

- **`shared/design`**: añadir `keyboard: Keyboard` (de `lucide-react`) en `packages/shared/src/design/iconMap.ts` para usar `<Icon name="keyboard" />` en la barra de formato, menú `/` y modal de bienvenida.
- **`modules/content` (dominio TS puro)**:
  - `blocks/domain/shortcutKeys.ts`: `parseShortcutKeys(raw, platform)` divide combinaciones por `+`, preserva `+` literal en `Ctrl++`, mantiene nombres literales y traduce únicamente `Mod` → `⌘` (`mac`) o `Ctrl` (`other`).
  - `blocks/domain/types.ts`, `toYjs.ts`, `fromYjs.ts`: nuevo miembro `InlineShortcut = { type: "shortcut"; keys: string }` en `Inline`, serializado como `<shortcut keys="..." />` en Yjs e incluido en `plainText()` para búsqueda FTS.
- **`modules/export` (dominio TS puro)**:
  - `domain/markdown.ts` y `domain/html.ts`: serializar `InlineShortcut` como `<kbd>Tecla</kbd>+...` escapando entidades HTML. No se modifica `exportCss.ts` para mantener intactas las pruebas doradas (`golden/export-v1.html` y `exportCss.test.ts`).
- **`modules/editor` (UI de bloques)**:
  - `editing/ui/ShortcutInline.tsx`: `createReactInlineContentSpec` (`type: "shortcut"`, `propSchema: { keys: { default: "" } }`, `content: "none"`) con renderizado de teclas `<kbd>` usando tokens (`--c-raised`, `--c-border-control`, `--radius-xs`, `--font-mono`) y edición inline con `Input bare` (`Enter`/`Escape`).
  - `editing/ui/shortcutInputRule.ts`: extensión ProseMirror que transforma al escribir `[[kbd:...]]` y `<kbd>...</kbd>` en el nodo `shortcut`.
  - `editing/ui/ShortcutButton.tsx`, `schema.tsx`, `slashItems.tsx`, `PageEditor.tsx` e `i18n/{es-MX,en}.ts`: botón en `FormattingToolbar`, comando `/atajo` y textos traducidos.
- **`modules/guide` (Espacio de Bienvenida y Modal)**:
  - `ui/quickIntroPage.ts`: genera la página raíz **«Introducción rápida»** con resumen en 2 minutos, checklist interactivo, ejemplos vivos con `shortcut` y mención a **«Guía completa a detalle»**.
  - `ui/guidePlan.ts` y `ui/seedGuide.ts`: `plan.root` pasa a titularse **«Guía completa a detalle»** (conservando sus 22 hijas y la cobertura de las 19 secciones del manual); `seedGuideWorkspace` inserta **«Introducción rápida»** como primera página raíz hermana (`parentId: null`) y devuelve `{ workspace, quickIntroPageId, detailedGuidePageId }`.
  - `ui/WelcomeModal.tsx`: stepper de 4 pasos sobre `Dialog` de `@vnote/shared/design`, controlado por preferencia `welcome_modal_seen` y reabrible desde la paleta de comandos.
- **`modules/settings`, `modules/backup` y `modules/workspaces` (UI de bienvenida, sincronización y espacios)**:
  - `settings/ui/identity/WelcomeScreen.tsx`: tarjetas principales (*Solo en este equipo*, *Google Drive*, *GitHub*) con `BrandLogo` + enlace a *Otras opciones*, conservando retrocompatibilidad cuando se invoca solo con `onCreate`.
  - `backup/ui/SyncOnboardingDialog.tsx`: tarjetas visuales enriquecidas con `Chip`s de métricas del respaldo remoto tanto en equipo vacío (`!hasLocalData`) como con datos locales (`hasLocalData`).
  - `workspaces/ui/WorkspaceManagerView.tsx`: tarjetas `Card` por espacio, chips de plantillas rápidas (*Mis apuntes*, *Universidad*, *Sistemas / Código*, *Proyectos*) y banner descartable para conectar Google Drive o GitHub en dispositivo nuevo.
- **`modules/shell` (orquestación en `App.tsx`)**:
  - Coordinar la elección en `WelcomeScreen`: modo local (`onboarding_storage_choice = "local"`), conexión OAuth PKCE a Google Drive o Device Flow a GitHub, inspección de manifiesto remoto (`SyncOnboardingDialog` si hay datos previos; activación automática de `continuous: true` en `v-note-backup` si la cuenta está vacía), creación de **«Mis apuntes»** (`setCaptureDefault`) + **Espacio de Bienvenida**, apertura directa en `quickIntroPageId`, despliegue de `WelcomeModal` y acción en `Ctrl+K` para reabrir el modal.
- **Riesgos y mitigaciones**:
  1. *Pruebas existentes de `WelcomeScreen`, `guidePlan` y `App`:* mantener props previas opcionales en `WelcomeScreen` y conservar las 22 hijas de `buildGuidePlan` bajo `plan.root` para no romper `guidePlan.test.ts`.
  2. *Puertas de coherencia UI (`coherence.test.ts`):* construir tarjetas, diálogos, chips y entradas únicamente con componentes de `@vnote/shared/design` y variables de `tokens.css` (sin controles HTML crudos ni clases arbitrarias).
