# Tarea ODD: Fixtures de opciones de página (colores propios)

- **Clasificación:** Corrección
- **Estado:** Cerrada (2026-12-28; binario Linux release y web e2e en verde, verificación manual en Windows omitida por decisión del usuario)
- **Fecha:** 2026-12-22
- **Spec:** `docs/specs/018-v-note-fixtures/` (§7)
- **Objetivo:** Que al crear un color propio en las opciones de la página se pueda cambiar el color a seleccionar. Reportado en Windows; sin confirmar en Linux.

## Arquitectura
Corrección en el componente compartido donde esté la causa (`packages/shared/src/design/controls/`: `ColorInput`, `Popover` o `Drawer`) o en `AccentPicker` (`packages/modules/src/content/pages/ui/options/`).

## Fases
1. Diagnóstico y corrección (T-098..T-101).
2. Cierre (T-102..T-104).

**Criterio de cierre:** e2e de colores propios en verde, verificación en Windows y Linux, `bun run typecheck` y `bun run test` en verde.

## Cierre (2026-12-27)
- **Causa y corrección:** en `0.2.1-beta.0`, `Popover.tsx` tenía `z-[var(--z-menu)]` (40) debajo de `Drawer.tsx` (60) (subido a `65` en `c8ae5bb`). Se blindó `onInteractOutside` en `Drawer.tsx`, `Dialog.tsx` y `Popover.tsx` para `[data-pop]` / `[data-radix-popper-content-wrapper]` / `[data-toast-viewport]`; se pulió `ColorInput` (`controls.tsx`: `parseHex` con o sin `#`, validación `aria-invalid`/`role="alert"` + `color.invalid` es-MX/en, reinicio al cerrar, `Enter`, objetivos 24 px, `motion-safe`, borde en blancos y `<Tooltip>`) y borde en `[data-accent-preview]` (`AccentPicker.tsx`).
- **QA:** aprobado (RF-94 a RF-96 en web y todos los consumidores de `AccentPicker`/`ColorInput`, T-101).
- **Pruebas:** `bun run typecheck` sin errores; `bun run test` 5961/5961 (623/623 archivos, incluye `colorInputInDrawer.test.tsx` 9/9); e2e Chrome real `tests-e2e/pageCustomColors.e2e.test.ts` + `tests-e2e/pageOptions.e2e.test.ts` (5/5); sin crecimiento de líneas base.
- **Escritorio real (T-103):** no verificado desde este entorno (pendiente Windows WebView2 y Linux WebKitGTK).
