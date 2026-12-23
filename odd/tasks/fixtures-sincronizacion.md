# Tarea ODD: Fixtures de sincronización (conflictos entre equipos)

- **Clasificación:** Corrección
- **Estado:** Abierta (spec escrita, sin implementar)
- **Fecha:** 2026-12-22
- **Spec:** `docs/specs/018-v-note-fixtures/` (§8); modifica RF-5.2 de la spec 007
- **Objetivo:** Que lo trabajado en un equipo aparezca en el otro con la misma cuenta sin conflictos falsos ni páginas duplicadas, que los cambios de ambos se combinen y que «Revisar conflictos» funcione.

## Arquitectura
Fusión pura en `packages/modules/src/backup/domain/`; contenido del último punto común y cierre de ventana mediante puertos con adaptadores en `platform-web` y `platform-tauri`; versiones por la API pública de `content/history`; pantalla de revisión en `backup/ui`.

## Fases
1. Diagnóstico y último punto común (T-105..T-107).
2. Combinación (T-108..T-113).
3. Cuándo se sincroniza (T-114..T-115).
4. Revisión (T-116..T-120).
5. Cierre (T-121..T-124).

**Criterio de cierre:** pruebas de dos equipos y e2e en verde, verificación Windows ↔ Linux con la misma cuenta, `bun run typecheck` y `bun run test` en verde.
