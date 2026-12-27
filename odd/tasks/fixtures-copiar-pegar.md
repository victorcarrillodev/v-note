# Tarea ODD: Fixtures de copiar y pegar bloques

- **Clasificación:** Corrección
- **Estado:** Cerrada (2026-12-25)
- **Fecha:** 2026-12-22
- **Spec:** `docs/specs/018-v-note-fixtures/` (§2)
- **Objetivo:** Que copiar, cortar, duplicar y pegar un bloque funcione por las tres vías (arrastre, asa de 6 puntos y menú «Copiar»), conserve tipo, propiedades y datos dentro de la app, y llegue como texto + HTML con formato fuera de ella, en web, Linux y Windows.

## Arquitectura
`packages/modules/src/editor/editing/` (`BlockDragMenu.tsx`, `pasteHandler.ts`, `schema.tsx`), `content/databases` y el almacén de adjuntos del espacio (por sus puertos/`index.ts`) y `packages/shared/src/html/sanitize.ts`. Puerto de portapapeles con adaptadores solo si las pruebas en escritorio lo exigen.

## Fases
1. Diagnóstico y copia (T-015..T-017).
2. Pegado (T-018..T-022).
3. Varios bloques, base de datos, adjuntos y aviso (T-026..T-029).
4. Cierre (T-023..T-025).

**Criterio de cierre:** ida y vuelta correcta por tipo de bloque, e2e en verde, verificación en escritorio real, `bun run typecheck` y `bun run test` en verde.

## Cierre (2026-12-25)
- **QA:** aprobado en la segunda revisión (RF-18 a RF-28; RF-24 solo en web). La primera devolvió dos fallos: el código copiado con el asa se pegaba dentro del mismo bloque, y una selección que empezaba en código se reemplazaba por texto plano.
- **Pruebas:** `bun run typecheck` sin errores; `bun run test` 5594 de 5594; e2e `copyPaste` 53 de 53.
- **Decisión (RF-21):** todo lo pegado o soltado desde fuera pasa por la misma regla de direcciones (`isSafeUrl`), también lo que el editor convierte por su cuenta (Markdown, HTML con archivos). Lo que se arrastra dentro de la página no se filtra.
- **Decisión (T-022):** sin puerto de portapapeles; la copia usa el evento nativo del WebView.
- **Límites conocidos:** las ligas `zotero://`, `obsidian://`, `ftp://` y `file://` quedan como texto al copiar y pegar; fuera de la app solo viajan las imágenes ya cargadas en pantalla (`drawnAssets`); cortar un bloque que está justo encima de uno de código y pegar enseguida mete su texto en el código.
- **Escritorio real (T-024):** no se probó; omitida por decisión del usuario.
