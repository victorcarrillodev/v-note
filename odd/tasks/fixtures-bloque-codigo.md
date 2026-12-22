# Tarea ODD: Fixtures del bloque de código (ejecución y selector de archivos)

- **Clasificación:** Corrección
- **Estado:** Abierta (spec escrita, sin implementar)
- **Fecha:** 2026-12-22
- **Spec:** `docs/specs/018-v-note-fixtures/` (§4)
- **Relacionada:** `odd/tasks/bloques-de-codigo-archivo-fragmentado.md`
- **Objetivo:** Que el menú de flecha de «Ejecutar» funcione y que el bloque permita elegir, con un menú desplegable, entre los archivos de la página (o «Independiente»), crear uno nuevo y renombrarlo. Además, una vista de archivo completo a pantalla completa (pseudo editor de código) para ver y editar el archivo sin fragmentar, con dividir/unir/reordenar fragmentos, ejecutar y ocultar o colapsar fragmentos en la página.

## Arquitectura
`packages/modules/src/editor/editing/ui/CodeBlock.tsx`, `content/blocks/domain/codeFiles.ts` (por su `index.ts`) y `editing/i18n`. Componentes de `@vnote/shared/design`. Sin imports entre archivos (sigue en el backlog). La vista completa necesita una decisión de motor de editor (T-051): no hay CodeMirror ni Monaco instalados.

## Fases
1. Menú de ejecución (T-042..T-043).
2. Selector de archivos (T-044..T-047).
3. Vista de archivo completo (T-051..T-065).
4. Cierre (T-048..T-050).

**Criterio de cierre:** ejecución real correcta en Python y JavaScript por los tres modos, verificación en Linux y Windows, `bun run typecheck` y `bun run test` en verde.
