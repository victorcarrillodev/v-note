# Tarea ODD: Bloques de código que forman un solo archivo (fragmentado)

- **Clasificación:** Seguimiento
- **Fecha:** 2026-12-21
- **Objetivo:** Que varios bloques de código de una misma página compongan un solo archivo (`main.py`), se vean fragmentados y se ejecuten/exporten como uno. Además, que Tab acepte la sugerencia de autocompletado del bloque de código.

## Decisiones pactadas
1. **Pertenencia:** prop `file` (string, `""` = independiente) en el bloque `codeBlock`. Los bloques con el mismo `file` en la página forman un archivo, en orden de aparición. Selector en la cabecera: *Independiente / Parte de un archivo* (con campo de nombre y autocompletado de los archivos de la página).
2. **Alcance:** solo la misma página; no se consultan archivos de otras páginas.
3. **Lenguaje:** el primer fragmento lo define; los demás lo heredan y su selector queda bloqueado.
4. **Ejecución:** botón «Ejecutar» dividido. Clic principal = archivo completo; menú de flecha = «Ejecutar este fragmento» / «Ejecutar archivo completo». Independientes: botón actual sin menú. La salida aparece bajo el bloque pulsado.
5. **Visual:** etiqueta `nombre · n/total` y borde lateral del color del archivo.
6. **Líneas:** numeración continua entre fragmentos.
7. **Exportación:** cada fragmento es un bloque con `file=` en la cabecera (```` ```python file=main.py ````) y acción «Descargar archivo» que une los fragmentos. La importación Markdown reconoce `file=`.
8. **Fuera de alcance:** proyectos multiarchivo (imports entre archivos) → `odd/backlog.md`.
9. **Tab con sugerencias:** con la lista de sugerencias abierta, Tab completa la sugerencia seleccionada y no mueve el cursor/sangría.

## Plan (archivos)
- `content/blocks/domain/types.ts`: `codeBlock: { language: "text", file: "" }`.
- Dominio puro nuevo `content/blocks/domain/codeFiles.ts`: `groupCodeFiles(blocks)` (grupos por `file`, orden, lenguaje heredado, posición n/total), `joinFile(...)`, offset de línea por fragmento. Con `codeFiles.test.ts`.
- `editor/editing/ui/CodeBlock.tsx` + `code/codeExtension.ts`: prop `file`, selector, etiqueta, borde, lenguaje bloqueado, numeración continua, split button.
- `export/domain/{markdown,html}.ts` e `import/domain/markdown.ts`: `file=` y «Descargar archivo».
- i18n es-MX/en del editor; UI con `@vnote/shared/design` (`vnote-ui`).
- Revisar respaldo: `file` viaja con las props del bloque (comprobar `backup`).

## Tareas
- [x] T-1 Tab acepta la sugerencia: `handleDOMEvents.keydown` en `codeExtension.ts` (corre antes que cualquier `handleKeyDown`). **Sin verificar en la app real:** la prueba no incluye los atajos de BlockNote; comprobar a mano.
- [x] T-2 Dominio `codeFiles` + pruebas (4 pruebas en verde).
- [x] T-3 Prop `file`, selector, lenguaje heredado, etiqueta y borde.
- [x] T-4 Ejecución: split button, archivo completo / fragmento.
- [x] T-5 Numeración continua de líneas.
- [x] T-6 Exportar/importar Markdown y HTML + «Descargar archivo».
- [x] T-7 i18n es/en, `bun run typecheck` y `bun run test` en verde.

## Criterio de cierre
Tres bloques con `file=main.py` en una página se ejecutan como uno desde cualquiera de ellos; el menú ejecuta solo el fragmento; exportar a Markdown y volver a importar conserva `file`; Tab completa sugerencias; typecheck y tests en verde.
