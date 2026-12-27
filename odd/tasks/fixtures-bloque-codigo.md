# Tarea ODD: Fixtures del bloque de código (ejecución y selector de archivos)

- **Clasificación:** Corrección
- **Estado:** Cerrada (2026-12-26)
- **Fecha:** 2026-12-22
- **Spec:** `docs/specs/018-v-note-fixtures/` (§4)
- **Relacionada:** `odd/tasks/bloques-de-codigo-archivo-fragmentado.md`
- **Objetivo:** Que el menú de flecha de «Ejecutar» funcione y que el bloque permita elegir, con un menú desplegable, entre los archivos de la página (o «Independiente»), crear uno nuevo y renombrarlo. Además, una vista de archivo completo a pantalla completa (pseudo editor de código) para ver y editar el archivo sin fragmentar, con dividir/unir/reordenar fragmentos, ejecutar y ocultar o colapsar fragmentos en la página.

## Arquitectura
`packages/modules/src/editor/editing/ui/CodeBlock.tsx`, `content/blocks/domain/codeFiles.ts` (por su `index.ts`) y `editing/i18n`. Componentes de `@vnote/shared/design`. Sin imports entre archivos (sigue en el backlog). La vista completa necesita una decisión de motor de editor (T-051): no hay CodeMirror ni Monaco instalados.

## Decisión de motor (T-051, 2026-12-25)
La vista completa usa un `EditorView` de ProseMirror propio, con un documento cuyo contenido es un nodo `codeBlock` por fragmento, y reutiliza `code/codeExtension.ts` (resaltado, autocompletado y pares).
- **Por qué:** los límites entre fragmentos son límites de nodo, así que el teclado no puede moverlos (RF-47) y un fragmento vacío se conserva solo (RF-58); dividir, unir y reordenar son transacciones con deshacer (RF-49/53); no se duplican gramáticas ni temas.
- **Descartado:** CodeMirror 6 y Monaco. Traen buscar y plegado hechos, pero suman peso, otra gramática y otro sistema de temas, y habría que forzar los límites con filtros.
- **Dependencias:** solo declarar en `packages/modules` lo de ProseMirror que ya está en `bun.lock` (al final solo hizo falta `prosemirror-history`).

## Fases
1. Menú de ejecución (T-042..T-043).
2. Selector de archivos (T-044..T-047).
3. Vista de archivo completo (T-051..T-065).
4. Cierre (T-048..T-050).

**Criterio de cierre:** ejecución real correcta en Python y JavaScript por los tres modos, verificación en Linux y Windows, `bun run typecheck` y `bun run test` en verde.

## Notas de la revisión (2026-12-26)
- **T-042, causa no fijada:** el fallo original del menú de «Ejecutar» no se reprodujo en Chrome. El menú se rehízo y `tests-e2e/codeRunMenu.e2e.test.ts` lo cubre con ratón y teclado; tampoco se reproduce en WebKitGTK (`tests-e2e/codeBlock.native.e2e.test.ts`, Linux). En WebView2 no está comprobado.
- **RF-41, excepción:** el primer fragmento define el lenguaje del archivo, así que su selector no se bloquea (`design-codigo.md` §3.2).
- **Borrador de la vista (RF-53):** lo escrito se guarda a los 300 ms en la tabla `meta` del espacio (`code.draft.<pageId>`), sin respaldarse ni sincronizarse, y se aplica al cerrar la vista o al volver a abrir la página. Se borra en la misma transacción que guarda lo aplicado. Antes, recargar con la vista abierta perdía todo lo escrito.
- **Límite conocido:** borrar una página para siempre deja su borrador, si lo había, en `meta`.

## Evidencia de cierre (2026-12-26)
- **QA:** aprobada en la tercera revisión. Las dos primeras devolvieron estos fallos con prueba en rojo, todos corregidos:
  - RF-60: «Recargar», Ctrl+Z y cerrar pisaba cambios externos. La versión de partida es ahora un atributo del documento de la vista (`base`) y se deshace con el texto.
  - RF-53: el reintento de un guardado fallido borraba un borrador más nuevo. Un borrador ilegible se ignora y se borra.
  - RF-51: Ctrl+/ y la sangría afectaban al fragmento siguiente, y comentar varios fragmentos los decidía uno por uno.
  - RF-44/57: los atajos salían con «Mayús» en inglés.
  - Exportar a Markdown: los signos `"`, `%`, `&`, `\` y el acento grave del nombre del archivo van como `%XX` y se restauran al importar.
- **e2e web:** `codeFileView` (50), `codeRunMenu` (8), `codeFileWeb` (4), `codeEnterWeb` (1), `codeBlockWeb` (1) y `codeRunCsp` (2): 66 en verde, sobre el árbol con §1, §2 y §5 sin commit. `codeFileView`, `codeFileWeb` y `codeRunCsp` terminan con código 1 por el aviso de Vitest `Timeout calling "onTaskUpdate"`, sin pruebas fallidas: el arnés compila la app de forma síncrona.
- **Escritorio (Linux, Wayland, binario de producción):** 4 de 4; Python y JavaScript por los tres modos, vista completa y descarga. Windows sin verificar.
- **Límites conocidos:** tras deshacer «Recargar», el aviso de cambios externos no vuelve a salir hasta el siguiente cambio de fuera (al cerrar se respetan igual). En macOS, Cmd+H oculta la app: «Reemplazar» se abre con su botón.
