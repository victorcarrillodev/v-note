# Tarea ODD: Fixtures de copiar y pegar bloques

- **Clasificación:** Corrección
- **Estado:** Abierta (spec escrita, sin implementar)
- **Fecha:** 2026-12-22
- **Spec:** `docs/specs/018-v-note-fixtures/` (§2)
- **Objetivo:** Que copiar, cortar, duplicar y pegar un bloque funcione por las tres vías (arrastre, asa de 6 puntos y menú «Copiar»), conserve tipo, propiedades y datos dentro de v-note, y llegue como texto + HTML con formato fuera de v-note, en web, Linux y Windows.

## Arquitectura
`packages/modules/src/editor/editing/` (`BlockDragMenu.tsx`, `pasteHandler.ts`, `schema.tsx`), `content/databases` y el almacén de adjuntos del espacio (por sus puertos/`index.ts`) y `packages/shared/src/html/sanitize.ts`. Puerto de portapapeles con adaptadores solo si las pruebas en escritorio lo exigen.

## Fases
1. Diagnóstico y copia (T-015..T-017).
2. Pegado (T-018..T-022).
3. Varios bloques, base de datos, adjuntos y aviso (T-026..T-029).
4. Cierre (T-023..T-025).

**Criterio de cierre:** ida y vuelta correcta por tipo de bloque, e2e en verde, verificación en escritorio real, `bun run typecheck` y `bun run test` en verde.
