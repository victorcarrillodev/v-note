# Tarea ODD: Fixtures del corrector ortográfico

- **Clasificación:** Corrección
- **Estado:** Cerrada (2026-12-23)
- **Fecha:** 2026-12-22
- **Spec:** `docs/specs/018-v-note-fixtures/` (§1)
- **Objetivo:** Que una palabra agregada al diccionario deje de subrayarse al instante, que el campo «Cambiar por» acepte texto, que el panel lateral abra y cierre con animación limpia y que la tarjeta del corrector tenga una jerarquía clara.

## Arquitectura
Todo en `packages/modules/src/spellcheck/` más `SidePanel` y keyframes en `packages/shared/src/design/`. Persistencia por alcance vía puerto `PersonalDictionaryStore` con adaptadores en `platform-web` y `platform-tauri`.

## Fases
1. Diagnóstico y foco (T-001..T-004).
2. Diccionario por alcance (T-005..T-008).
3. Animaciones y UI (T-009..T-012 y T-126).
4. Cierre (T-013, T-125 y T-014).

**Criterio de cierre:** `bun run typecheck` y `bun run test` en verde, e2e de los 3 bugs.

## Cierre (2026-12-23)
- **QA:** aprobado en la segunda revisión (RF-1 a RF-17 y RF-112). La primera devolvió RF-1 (la revisión del espacio no seguía los cambios de texto) y RF-9 («Cambiar todas» distinguía mayúsculas).
- **Pruebas:** `bun run typecheck` sin errores; `bun run test` 5574 de 5574; e2e `spellFixtures`, `spellPanel` y `spellcheck` 33 de 33 (antes del último ajuste de `occurrencesOf`, que tiene prueba unitaria).
- **Decisión (RF-9):** «Cambiar todas» cambia todo lo señalado sin distinguir mayúsculas y conserva la forma de cada aparición. No toca lo que el corrector no señala: siglas de 2 a 6 mayúsculas (IA, SO) e inglés permitido.
- **Límites conocidos:** con la revisión del espacio abierta, cada guardado recuenta todas las páginas (`WorkspaceReviewHost.tsx`); el respaldo sin fusión a tres vías une las palabras del espacio y no propaga las que se quitaron (`workspacePatch.ts`).
- **Escritorio real (T-125):** no se probó; omitida por decisión del usuario.
