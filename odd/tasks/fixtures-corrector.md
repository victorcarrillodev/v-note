# Tarea ODD: Fixtures del corrector ortográfico

- **Clasificación:** Corrección
- **Estado:** Abierta (spec escrita, sin implementar)
- **Fecha:** 2026-12-22
- **Spec:** `docs/specs/018-v-note-fixtures/` (§1)
- **Objetivo:** Que una palabra agregada al diccionario deje de subrayarse al instante, que el campo «Cambiar por» acepte texto, que el panel lateral abra y cierre con animación limpia y que la tarjeta del corrector tenga una jerarquía clara.

## Arquitectura
Todo en `packages/modules/src/spellcheck/` más `SidePanel` y keyframes en `packages/shared/src/design/`. Persistencia por alcance vía puerto `PersonalDictionaryStore` con adaptadores en `platform-web` y `platform-tauri`.

## Fases
1. Diagnóstico y foco (T-001..T-004).
2. Diccionario por alcance (T-005..T-008).
3. Animaciones y UI (T-009..T-012).
4. Cierre (T-013, T-125 y T-014).

**Criterio de cierre:** `bun run typecheck` y `bun run test` en verde, e2e de los 3 bugs.
