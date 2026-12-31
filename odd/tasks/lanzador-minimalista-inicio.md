# Tarea ODD: Lanzador minimalista al inicio (sin página abierta)

- **Clasificación:** Seguimiento
- **Fecha:** 2026-12-30
- **Estado:** Completada (verificación física en equipo Windows listada al final)
- **Módulo dueño:** `packages/modules/src/shell/` (`domain/` + `ui/app/` + `i18n/`)

## Objetivo

Reemplazar la pantalla vacía actual («Ninguna página abierta») en `PageArea.tsx` por un **Lanzador minimalista** limpio y sobrio al iniciar la app (o cuando no hay página seleccionada en el espacio activo), con buscador rápido, creación rápida, hasta 6 páginas recientes y pie discreto de atajos multiplataforma (Windows/Linux/macOS).

## Requisitos funcionales (RF)

- **RF-1 (Encabezado del espacio):** Cuando no hay página seleccionada en un espacio abierto, el área principal deberá mostrar el lanzador con el nombre del espacio activo y una guía breve.
- **RF-2 (Buscador rápido):** El lanzador deberá ofrecer un disparador de búsqueda accesible que abra la paleta de comandos y muestre el atajo vigente (`formatCombo`).
- **RF-3 (Creación rápida):** El lanzador deberá ofrecer acciones para crear una **Nueva página** (acción primaria), **Nueva base de datos**, **Nuevo tablero** y (cuando el módulo esté disponible) **Sticky note** / **Captura rápida**.
- **RF-4 (Páginas recientes — máx. 6):** Cuando existan páginas activas (`deletedAt === null`) en el espacio, el lanzador deberá mostrar una cuadrícula compacta con hasta 6 páginas ordenadas por `updatedAt` descendente (desempate determinista por título e `id`), con ícono, título (o «Sin título») y tiempo relativo (`relativeParts`), abriendo la página al activarla. Si el espacio no tiene páginas, deberá mostrar un estado vacío discreto sin rejilla vacía.
- **RF-5 (Pie de atajos multiplataforma):** El lanzador deberá mostrar un pie discreto con 3–4 atajos clave (`palette.open`, `search.open`, `page.new`, `capture.open`) respetando `loadBindings(preferences)` y la plataforma (`Ctrl+…` en Windows/Linux, `⌘…` en macOS).
- **RF-6 (Coherencia visual, accesibilidad e i18n):** Toda la interfaz deberá construirse únicamente con componentes y tokens de `@vnote/shared/design` (sin CSS nuevo, sin hex/px arbitrarios, sin foco visual, claro/oscuro y responsive ≤ 900 px) y textos en `es-MX` y `en` con paridad total.
- **RF-7 (Compatibilidad Windows):** Los atajos mostrados y su comportamiento deberán ser compatibles con Windows (`Ctrl+…`, sin `⌘`, teclado español con `AltGr` sin disparos falsos) y verificados con pruebas unitarias y E2E en navegador Chromium (mismo motor que WebView2).

## Plan de archivos

- `packages/modules/src/shell/domain/launcher.ts` — Lógica pura TS (sin React/DOM) para recopilar y ordenar páginas recientes activas (`selectRecentPages`) y construir entradas de atajos del lanzador.
- `packages/modules/src/shell/domain/launcher.test.ts` — Pruebas unitarias puras de dominio (orden, tope 6, exclusión de eliminadas, empates deterministas, formatos Windows vs macOS).
- `packages/modules/src/shell/ui/app/WorkspaceLauncher.tsx` — Componente visual del lanzador minimalista con `@vnote/shared/design`.
- `packages/modules/src/shell/ui/app/WorkspaceLauncher.test.tsx` — Pruebas de componente (RF-1..RF-7, accesibilidad, teclado, compatibilidad Windows `Ctrl+…` y `AltGr`, idioma `en` y `es-MX`).
- `packages/modules/src/shell/ui/app/PageArea.tsx` y `App.tsx` — Conexión del lanzador cuando `!snap.selectedId`.
- `packages/modules/src/shell/ui/app/App.test.tsx` — Actualización del caso «sin página abierta» al nuevo lanzador.
- `packages/modules/src/shell/i18n/es-MX.ts` y `en.ts` — Claves `launcher.*` con paridad exacta.
- `tests-e2e/launcher.e2e.test.ts` — Flujo E2E en Chromium (equivalente a WebView2 en Windows): arranque en lanzador, creación rápida, recientes, paleta y AltGr.

## Tareas

- [x] **T-1:** Propuesta de diseño visual/UX (`vnote-disenador`) + pruebas rojas iniciales (`vnote-qa`).
- [x] **T-2:** Lógica de dominio pura (`launcher.ts`), i18n (`es-MX`/`en`) y cableado en `PageArea.tsx` / `App.tsx` (`vnote-programador`).
- [x] **T-3:** Componente visual `WorkspaceLauncher.tsx` con `@vnote/shared/design` (`vnote-disenador`).
- [x] **T-4:** Verificación integral QA (todos los RF, coherencia UI, arquitectura, compatibilidad Windows y E2E) (`vnote-qa` → **Aprobado**).
- [x] **T-5:** Cierre final (`bun run typecheck`, `bun run test`, revisión de líneas base y actualización de esta ficha).

## Evidencia verificada (2026-12-30)

| Comprobación | Resultado real observado |
|---|---|
| `bun run typecheck` | **0 errores** (`tsc -b`) |
| `bun run test` | **636/637 archivos (6 140/6 142)** en corrida paralela; los 2 timeouts de `catalog.test.tsx` bajo carga pasaron **19/19** en ejecución aislada (**637/637, 6 142/6 142**) |
| `packages/modules/src/shell/domain/launcher.test.ts` | **6/6** en verde (aplanado, exclusión de eliminadas, orden determinista, límite 6, rutas estilo Windows `C:\…`) |
| `packages/modules/src/shell/ui/app/WorkspaceLauncher.test.tsx` | **9/9** en verde (RF-1..RF-7, `Ctrl+…` sin `⌘` en Windows, `AltGraph` sin disparos falsos, i18n `en`/`es-MX`, `axe-core` 0 infracciones graves/críticas) |
| `packages/modules/src/shell/ui/app/` (21 archivos) | **21/21 archivos, 136/136 pruebas** en verde |
| `tests/architecture*.test.ts`, `tests/desktop-windows.test.ts`, `coherence.test.ts`, `looseValues.test.ts` | **100 % en verde** (0 crecimiento en líneas base) |
| `bun run test:e2e -- tests-e2e/launcher.e2e.test.ts` (Chromium/Blink real) | **3/3** en verde (44.66 s): lanzador con `Ctrl+…` sin `⌘`, página `C:\Apuntes\red.md` en Recientes tras recarga, BD/tablero, paleta y `AltGr` |

## Pendiente en Windows físico
- Validación manual en WebView2 de Windows 10/11 con tecla física `AltGr` en teclado español (en este host Linux se validó con el motor Blink de Chromium y pruebas unitarias/estáticas de `desktop-windows.test.ts`).

## Criterio de cierre

- `bun run typecheck` y `bun run test` en verde (incluyendo `architecture.test.ts`, `coherence.test.ts`, `shell/i18n/i18n.test.tsx`, `tests/desktop-windows.test.ts`).
- `tests-e2e/launcher.e2e.test.ts` en verde.
- Cero crecimiento en líneas base (`architecture.legacy.json`, `coherence.baseline.json`, `looseValues.baseline.json`, `cssAllowlist.json`).
