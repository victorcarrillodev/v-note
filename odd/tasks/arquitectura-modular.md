---
feature: arquitectura-modular
status: done
created: 2026-12-04
updated: 2026-12-06
authorized-by: usuario / 2026-12-04 / reformular la arquitectura: scream architecture, modular, expansible a mobile, desktop, web y varios SO; reglas de creación de archivos en los agents
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
- S1: "reformule la arquitectura para ser lo más modular y expansible posible, estilo scream architecture, expandible a mobile, desktop, web y diferentes sistemas operativos; nueva spec y reglas de creación de archivos en los agents".
- S2 (decisiones de la entrevista): módulos verticales por funcionalidad; puertos en el módulo e implementaciones en paquetes `platform-*` organizados por módulo; mobile con Tauri 2; cumplimiento con reglas en AGENTS.md + test de arquitectura en Vitest; migración incremental por módulo; un solo paquete `packages/modules` + `shared` + `platform-*`; UI responsiva única por módulo.
- Spec técnica completa: `docs/architecture.md`.

## Tareas
- [x] T-0 (S1) route=inline commit=- Spec `docs/architecture.md`, reglas en `AGENTS.md` y artículo en la constitución. Risk: none
- [x] T-1 (S2) Andamiaje: workspaces, tsconfig, alias y `tests/architecture.test.ts` con `tests/architecture.legacy.json` (solo encoge). Prueba primero. (Carpetas y README «próximamente» ya creados en `apps/mobile`, `packages/{modules,shared,platform-web,platform-tauri}` y `platform-tauri/src/os/{linux,windows,macos,android,ios}`.)
- [x] T-2 (S2) `shared`: kernel (Result, ids, clock) movido a `packages/shared/src/kernel`; `core` lo reexporta (transitorio).
- [x] T-2b (S2) (cerrada 2026-12-06: `DateInput` queda en `editor/page` porque importa `content`; `ExternalLink` y `sanitizeHtml` a `shared`) `shared`: design system e i18n base. **Parcial hecho**: 41 archivos (cx, Icon, iconMap, iconSvg, tokens, themes, Svg*, monogram, 21 controles) en `shared/src/design` (`@vnote/shared/design`). Además `BrandLogo` y `coreText` (`@vnote/shared/i18n`); textos de backup en `modules/backup/i18n` (`backupEsMX`/`backupEn`, compuestos en el diccionario de `ui`). Pendiente: tokens.css, DateInput, ExternalLink, tests de contraste; el resto del diccionario se parte por módulo en T-8. Bloqueado por dominio: `design/` importa `@vnote/core` (paletas, temas) y `../theme`, `../layout`, `../settings`; `i18n/es-MX|en` son un solo diccionario con textos de todos los módulos. Se parte cuando migren `settings` (tema/paletas) y cada módulo aporte su `i18n/`; lo realmente genérico (Icon, cx, SvgLayer, tokens.css) se mueve en ese momento.
- [x] T-3 (S2) Plataformas: `adapters-tauri`→`platform-tauri` y `adapters-web`→`platform-web`, organizados por módulo (`databases`, `assets`, `workspaces`, `backup`); `src/os/*` intactos.
- [x] T-4 (S2) Módulo `backup` (piloto): dominio, aplicación y puertos en `packages/modules/src/backup` (API pública en `index.ts`, consumidores importan `@vnote/modules/backup`). Extraído a `shared`: `stableJson` y `Keychain`; `markdown` quedó en `core/export`.
- [x] T-4b (S2) UI de `backup` (`BackupPanel`, `UnifiedBackupPanel`, `RestoreAllPanel`, `RestoreWizard`, `unifiedConfig`) a `modules/backup/ui`. Hecha: UI en `modules/backup/ui` (pruebas con `renderWithI18n` propio del módulo y `@vnote/shared/testing`). `theme` (theme, resolveTheme, applyTheme) ya en `modules/settings/ui/theme`; `bootPlugin` sigue en `ui` (lo usan los vite.config).
- [x] T-5 (S2) Hojas de `core` → módulos (dominio/aplicación): `flashcards`, `unsplash`, `tags`, `undo`, `capture`, `export`, `import`, `settings`(shortcuts+updates) y `workspaces`.
- [x] T-6 (S2) Clúster → `content/{pages,blocks,links,docs,search,diagrams,tasks,planning,assets,databases,formulas,db}` (dominio/aplicación/puertos). `core` queda solo con `brand`.
- [x] T-7 (S2) = T-2b: design system e i18n base a `shared`.
- [x] T-8 (S2) (CERRADA 2026-12-06: la UI quedó repartida; el shell vive en `modules/shell` (decisión: las tres apps lo comparten, copiarlo a cada `apps/*` lo triplicaría); antes EN CURSO: `modules/workbench` es un estado TRANSITORIO que aloja lo aún no repartido; la spec exige UI por módulo y el shell en `apps/*`) UI por módulo a `modules/<m>/ui` (con `i18n/` propio), un módulo por tarea, en este orden: `backup` (T-4b), `workspaces`, `settings` (theme, layout, identity), `content` (page, tree, trash, editor, canvas, graph, diagram, databases, catalog, tasks, schedule, reminders, search, palette, tags, attachments), `flashcards` (study), `export`, `import`, `capture`, `unsplash`, `guide`, `runner`, `app` (shell → `apps/*`).
- [x] T-9 (S2) Retirar `packages/core` y `packages/ui`. (`core` y `ui` ya no existen, pero la UI quedó en `workbench` transitorio; se da por cerrada al vaciar `workbench`.) **`core` retirado**: `brand` a `shared/src/brand`, 45 imports `@vnote/core`→`@vnote/shared`, tests de estructura retargeteados, rutas de e2e corregidas. `ui` retirado: sus ~390 archivos restantes pasaron a `modules/workbench` (`ui/`, `i18n/`); imports `@vnote/ui`→`@vnote/modules/workbench/ui`; deps de ui fusionadas en `modules`; `exactOptionalPropertyTypes:false` en `modules`; `detectPlatform` a `shared/design`.
- [x] T-10 (S2) (CERRADA 2026-12-06 con alcance reducido por decisión del usuario: solo escritorio y web por ahora; móvil queda como estructura y README. `src-tauri/` y `os/android|ios` solo tienen README) `apps/mobile`: **frontend ensamblado** (UI responsiva + módulos + `platform-web`, vite en :1450, build OK). Diferido (fuera de alcance por ahora): `tauri android|ios init` + `src-tauri` (requiere SDK/NDK/Xcode) y adaptadores `os/android|ios`.

## Hallazgo (T-5): orden de migración
`core` es un grafo con un clúster cíclico: `pages` ↔ `links`/`docs`/`search`/`diagrams`/`tasks`/`assets`/`databases`, y `blocks`/`ports` debajo de casi todo (`pages` lo usan 11 carpetas; `blocks` 10; `ports` 14). Mover `pages` ahora haría que `core` importe `modules` (ciclo de paquetes). Regla de orden: se migra primero lo que **nadie en core usa** (hojas) y el clúster al final, como grupo.
- Hojas (sin dependientes): `flashcards`, `shortcuts`, `updates`, `unsplash`, `tags`, `undo`, `capture`, `export`, `import`.
- Intermedios: `workspaces` (**migrado**, puertos `AppConfigStore`/`WorkspaceStorage` ahora en `modules/workspaces/ports`). `db`, `planning` y `formulas` pasan al clúster (`db` aloja el esquema de todos; `planning`↔`tasks` y `formulas`→`databases`/`links` son cíclicos).
- Clúster (al final; **decisión del usuario: opción 1**, un módulo `content` con submódulos, migrado junto en una tarea): `pages`, `blocks`, `links`, `docs`, `search`, `diagrams`, `tasks`, `assets`, `databases`, `ports`.

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-0 | documentos creados | — | 2026-12-04 |
| T-2 | RED→GREEN: 6 archivos movidos con `git mv`, 147 imports en `core` reescritos a `@vnote/shared`, lista legacy −6 | typecheck limpio; ver test abajo | 2026-12-04 |
| T-3 | `git mv` de 10 fuentes + 6 tests a `platform-*/src/<módulo>/`; consumidores (`apps`, tsconfig, tests) renombrados; legacy −`adapters-*` | typecheck limpio; ver test | 2026-12-04 |
| T-4 | 61 archivos de `core/backup` movidos a `modules/backup/{domain,application,ports}` por script; 19 archivos consumidores reescritos; goldens junto al módulo; builds `vite build` de web y desktop | typecheck limpio; `bun run test` 3960 pasan; ambos builds OK | 2026-12-04 |
| T-5.. | Hojas migradas con script genérico: `flashcards`, `unsplash`, `tags`, `undo`, `capture`, `export`, `import`, `settings`(shortcuts+updates); 3 tests de `core` que importaban módulos movidos pasaron al módulo; fixtures/golden junto a su módulo | typecheck limpio; 3960 tests pasan (392 archivos); `vite build` web y desktop OK | 2026-12-04 |
| T-5.. | `workspaces` migrado (7 archivos, 43 consumidores); `memoryPorts` pasó a `@vnote/modules/workspaces/testing` | typecheck limpio; 3960 tests; `vite build` ambos OK | 2026-12-04 |
| Clúster `content` | 174 archivos de 13 carpetas de `core` movidos a `modules/content/<sub>/{domain,application,ports}` por script; 257 consumidores reescritos; contratos y fixtures junto al módulo; test de arquitectura con módulos agrupados | typecheck limpio; 3961 tests (393 archivos); `vite build` web y desktop OK; legacy 495 archivos (`core` queda con `brand` + reexport de `shared`) | 2026-12-04 |
| T-1 | RED→GREEN `tests/architecture.modules.test.ts` (paquetes, capas, imports entre módulos, ciclos, plataformas, lista legacy de 816 archivos); mutación: módulo con `react` en domain, import profundo y archivo nuevo en ui → fallan | RED «no such file architecture.legacy.json» → GREEN; `bun run typecheck` limpio; `bun run test` 3962 pasan | 2026-12-04 |
| T-2b parcial | 41 archivos a `shared/design` por script, 149 consumidores reescritos | typecheck limpio; 3961 tests pasan | 2026-12-04 |
| T-4b | UI de backup (8 archivos + RestoreWizard) a `modules/backup/ui`; theme a `settings/ui/theme`; `modules` gana lib DOM/jsdom; helpers de prueba a `shared/testing` | typecheck limpio; 3961 tests; vite build web | 2026-12-04 |
| T-8 workspaces | UI (`WorkspaceManagerView`, avatar, colores, assets) a `modules/workspaces/ui`; `AccentPicker`+`savedAccents` a `content/pages/ui/options`; i18n partido: `workspace`→workspaces, `capture`→capture, `pageOptions`→content/pages | typecheck limpio; 3961 tests; vite build web | 2026-12-04 |
| T-8 settings (parte 1) | `layout` (sin AppHeader), `identity` (Logo, WelcomeScreen), `AppearancePanel`, `ThemePicker`, `bindingsStore`, `appearance` a `modules/settings/ui`; i18n `appearance/header/shell/theme/welcome/settings` a `settings/i18n` | typecheck limpio; 3961 tests; vite build web y desktop | 2026-12-04 |
| T-8 (feedback, import, tree, ui entry) | `feedback`/`empty`/`Illustration`→`shared`; `import`→`modules/import/ui`; `tree`→`content/pages/ui/tree`; textos `app`→`shared/i18n/app`; la UI de cada módulo se publica en `@vnote/modules/<m>/ui` (aprobado por el usuario; excepción `ui` en `architecture.modules.test.ts`) para no arrastrar React al `index.ts` de dominio | typecheck limpio; 3961 tests; vite build web y desktop | 2026-12-04 |
| T-8 (attachments, schedule, reminders) | `attachments`→`content/assets/ui`, `schedule`→`content/planning/ui`, `reminders`→módulo propio `modules/reminders` (cruza content+workspaces+undo; en `content` creaba ciclos); `assetUrl.d.ts` de `*?url` en `ui/tests` | typecheck limpio; 3961 tests; vite build web y desktop | 2026-12-04 |
| T-8 guide | `guide` (plan, seed, capturas) a `modules/guide/ui` (su texto en inglés contiene «window», que la regla de capas pura prohíbe en `application`; es contenido de interfaz) | typecheck limpio; 3961 tests; vite build web y desktop | 2026-12-04 |
| T-9 core | `packages/core` eliminado | typecheck limpio; 3958 tests; vite build web y desktop | 2026-12-04 |
| T-10 parcial | `apps/mobile` (package, tsconfig, vite, main.tsx, README) | typecheck limpio; 3958 tests; `vite build` mobile OK. Sin probar en dispositivo | 2026-12-04 |
| T-8/T-9 workbench | 394 archivos de `ui` a `modules/workbench/{ui,i18n}` por script; `packages/ui` eliminado; rutas relativas de pruebas/CSS/vite ajustadas | typecheck limpio; 3957 tests; vite build web, desktop y mobile | 2026-12-04 |

| T-8 tags (piloto del patrón de puertos) | UI de `tags` a `modules/tags/ui` con puerto propio `TagsUiPort` (`tags/ports`), tipos a `tags/domain`, i18n a `tags/i18n`; el controlador la cumple estructuralmente. `ExternalLink` a `shared/design` (`OpenExternalProvider`). Corregidas 2 pruebas rotas por `tokens.css` | typecheck limpio; 3957 tests | 2026-12-06 |

| T-8 trash, study, graph, palette | `TrashView`→`content/pages/ui/trash` (puerto `TrashUiPort`); `ReviewView`+`day`→`flashcards/ui` (`StudyUiPort`, `StudyCard`, textos `study.review` en `flashcards/i18n`); `graph` y `palette` pasan a módulos propios (`modules/graph`, `modules/palette`) con sus puertos e i18n. Quedan en `workbench/study` los bloques del editor (Equation, Mermaid, Flashcard, InlineMath, templates, generateCards): se mueven con el editor. Pruebas de integración con el controlador siguen en `workbench` | typecheck limpio; 3957 tests; vite build web | 2026-12-06 |

| T-8 runner, sanitize, UnsplashPanel | `runner` a módulo propio (`modules/runner/ui`; los vite.config de apps apuntan al nuevo `pyodidePlugin`); `sanitizeHtml` a `shared/html` (lo usan editor y runner; `dompurify` en `shared`); `UnsplashPanel` a `unsplash/ui`. `SettingsView` se queda: compone capture+unsplash y ambos importan `settings` (ciclo si vive en `settings`) → pertenece al shell. `sidebar` también es shell. `canvas` va con `diagram` | typecheck limpio; 3957 tests; vite build web | 2026-12-06 |

| T-8 bloque editor + shell | `workbench` repartido: nuevo módulo agrupado `editor/{editing,page,databases,diagram,canvas,session}` (~230 archivos por script con reescritura de imports, barrel `editor/ui`, `editor/testing/*`), textos en `editor/editing/i18n`; el resto pasa a `modules/shell` (renombrado). Tests de integración con el shell en `shell/ui/integration`. Tailwind `@source` de las 3 apps ahora cubre `packages/modules/src` y `packages/shared/src`. Test nuevo: solo las apps importan `shell` | typecheck limpio; 3958 tests; vite build web, desktop y mobile | 2026-12-06 |

## Decisión (T-8): el controlador no se mueve a un módulo
Los ciclos se miden entre módulos (también por tipos), y `WorkspaceController` importa `content`, `tags`, `flashcards`, `export`, `capture`. Cada UI declara el puerto mínimo que necesita en su `ports/` y `workbench` (que sí importa a todos) le pasa el controlador. No hay interfaz única en `shared`.

## Log
- L1: entrevista de 7 preguntas (ver S2).
