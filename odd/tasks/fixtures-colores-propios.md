# Tarea ODD: Fixtures de opciones de página (colores propios)

- **Clasificación:** Corrección
- **Estado:** Abierta (spec escrita, sin implementar)
- **Fecha:** 2026-12-22
- **Spec:** `docs/specs/018-v-note-fixtures/` (§7)
- **Objetivo:** Que al crear un color propio en las opciones de la página se pueda cambiar el color a seleccionar. Reportado en Windows; sin confirmar en Linux.

## Arquitectura
Corrección en el componente compartido donde esté la causa (`packages/shared/src/design/controls/`: `ColorInput`, `Popover` o `Drawer`) o en `AccentPicker` (`packages/modules/src/content/pages/ui/options/`).

## Fases
1. Diagnóstico y corrección (T-098..T-101).
2. Cierre (T-102..T-104).

**Criterio de cierre:** e2e de colores propios en verde, verificación en Windows y Linux, `bun run typecheck` y `bun run test` en verde.
