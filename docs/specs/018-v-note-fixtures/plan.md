# Plan técnico — Spec 018: Fixtures

## §1 Corrector ortográfico
Módulo `packages/modules/src/spellcheck/` (sin carpetas técnicas nuevas; arquitectura según `docs/architecture.md`).

### Orden de trabajo
1. **Reproducir** el bug del diccionario con una prueba (unitaria con `PersonalDictionary` + `reviewCache`, y e2e). Fijar la causa antes de tocar código.
2. **Foco (RF-6/7/8):**
   - `packages/shared/src/design/controls/SidePanel.tsx`: el cleanup que hace `opener.focus()` solo al cerrar (efecto separado dependiente de `open`; `onClose` en un ref).
   - `ui/SpellReviewHost.tsx` y `ui/WorkspaceReviewHost.tsx`: `onClose` estable (`useCallback`); `setErrors` solo si el contenido cambió (en lugar del `setInterval` de 350 ms).
   - `ui/ReviewPanel.tsx` (`ChangeBox`): precarga la primera sugerencia solo si el campo no fue editado; teclado Enter / Ctrl+Enter / Esc / flechas.
3. **Diccionario (RF-1..5, 16, 17):**
   - `application/personalDictionary.ts`: alcances `page | workspace | global`, `add(word, scope)`, notifica a suscriptores; `refreshSpell` en todos los editores abiertos y en `SpellField`.
   - `ports/personalDictionaryStore.ts` + `platform-web/src/spellcheck/` y `platform-tauri/src/spellcheck/`: persistencia por espacio y por página (metadatos de la página).
   - `backup/domain/portablePrefs.ts`: incluir los diccionarios por espacio/página en respaldo.
   - `ui/SpellSettingsPanel.tsx`: lista por pestañas con quitar y mover.
4. **Animaciones (RF-10/11):** `SidePanel` con `data-state` open/closed y desmontaje al terminar `animationend`; keyframes `v-sidepanel-in/out` en `packages/shared/src/design/build-css.ts` (regenerar `tokens.css`); `prefers-reduced-motion` ya existe. Referencia: `Drawer` (`v-drawer-out`).
   - Espacio para el panel (RF-112): regla del sistema de diseño ligada al panel abierto, sin lógica en cada módulo.
5. **UI (RF-12..15):** rehacer `ui/ReviewPanel.tsx` con `Button`, `Card`, `Chip`, `TextField` y un botón dividido (verificar si existe en `@vnote/shared/design`; si no, añadirlo ahí, no en el módulo). Claves nuevas en `i18n/{es-MX,en}.ts`.

### Pruebas
- Unitarias: `ReviewPanel.test.tsx`, `personalDictionary.test.ts` (alcances), `SidePanel.test.tsx` (foco y salida).
- e2e Playwright: agregar palabra → subrayado desaparece; escribir en «Cambiar por»; panel abre/cierra animado.
- Coherencia: `packages/shared/src/design/coherence.test.ts` sin crecer líneas base. Skills a invocar al implementar: `vnote-feature`, `vnote-ui`, `vnote-i18n` y `vnote-platform` (adaptadores).

## §2 Copiar y pegar bloques
Módulo `packages/modules/src/editor/editing/` (más `packages/shared/src/html/`).

### Orden de trabajo
1. **Reproducir:** matriz de pruebas por tipo de bloque (texto, tabla, código, imagen, callout, tarea, base de datos, diagrama, gráfico, mapa mental, ecuación, etc.): copiar → pegar en la misma página, y comprobar qué formatos lleva el portapapeles.
2. **Copia fiable (RF-18/23):** `ui/BlockDragMenu.tsx` (`copyBlock`): `try/catch`, aviso de error y comprobar que el `execCommand("copy")` ocurre dentro del gesto del usuario. Mismo mecanismo para Cortar y Duplicar. Revisar la selección por arrastre y por asa (selección de nodo contra `getSelection()` vacía).
3. **Formato sin pérdida (RF-19):** asegurar que el evento `copy` emite `blocknote/html`; si los bloques de `ui/schema.tsx` no se serializan, añadir `toExternalHTML`/`parse` donde falten.
4. **Pegado interno (RF-20/21):** `ui/pasteHandler.ts` (`handlePaste`): si existe `blocknote/html`, validarlo contra el esquema de bloques y pegarlo sin pasar por `sanitizeHtml`; si no, el camino actual con HTML saneado.
5. **HTML externo (RF-21/22):** revisar `packages/shared/src/html/sanitize.ts` para que lo externo siga saneado y lo interno no se pierda.
6. **Plataforma (RF-24):** solo si las pruebas en escritorio real muestran que el portapapeles del WebView falla, añadir un puerto de portapapeles con adaptadores en `platform-web` y `platform-tauri` (plugin `clipboard-manager`, capacidad en `src-tauri`). Antes, invocar `vnote-platform`.

7. **Varios bloques e hijos (RF-25):** selección múltiple de BlockNote (`MultipleNodeSelection`); serializar bloques con sus hijos y pegarlos en orden. Cubrir también las tres vías de copia.
8. **Base de datos (RF-26):** en el mismo espacio el bloque conserva el id de la base; en otro espacio, duplicar la base y sus filas mediante el servicio de `content/databases` (solo por su `index.ts`, sin importar sus archivos internos).
9. **Adjuntos entre espacios (RF-27):** reutilizar el almacén de adjuntos del espacio (ver `AssetDir` y los puertos de assets); al pegar entre espacios, copiar los archivos referenciados y reescribir sus referencias. Los enlaces a páginas inexistentes quedan como rotos.
10. **Posición y aviso (RF-28):** insertar tras el bloque actual (`insertBlocks`) o reemplazar la selección; aviso «Copiado» y de error con el sistema de avisos existente y textos en `i18n` es-MX/en (`vnote-i18n`).

### Pruebas
- Unitarias: ida y vuelta por tipo de bloque con `pasteHandler`; el saneado sigue bloqueando HTML malicioso; `copyBlock` avisa si falla.
- e2e Playwright: las tres vías de copia, cortar y duplicar; pegar en la misma página y en otra.
- Escritorio real (Linux y Windows) con `vnote-verify-desktop`.
- Casos nuevos: varios bloques con hijos; base de datos (mismo espacio y otro espacio); adjuntos entre espacios; posición del pegado y aviso «Copiado».

## §3 Encabezados
Archivos: `packages/modules/src/editor/editing/ui/editor.css`, `editor/page/ui/pageStyle.css`, `editing/ui/BlockDragMenu.tsx` y los tokens de tipografía de `@vnote/shared/design`. Invocar `vnote-ui` antes de tocar estilos: usar tokens, sin valores sueltos que hagan crecer `looseValues.baseline.json`.

### Orden de trabajo
1. **Medir y reproducir:** con Playwright, por cada nivel H1 a H6 (y desplegables), medir la caja de la primera línea frente al asa y al botón +, los márgenes arriba/abajo y la posición del selector de nivel y del menú «/». Fijar la causa antes de tocar estilos.
2. **Alineación (RF-29):** el asa y el botón + se centran con la primera línea; el desplazamiento sale del interlineado y tamaño de cada nivel (variable CSS por nivel), no de un valor fijo.
3. **Espaciado (RF-30/34):** márgenes arriba/abajo por nivel con tokens; mantener los tamaños actuales.
4. **Selectores (RF-31):** anclaje del selector de nivel y del menú «/» al bloque.
5. **Desplegables (RF-32):** flecha y contenido anidado con las mismas reglas.
6. **Robustez (RF-33):** matriz de fuente de encabezados, tema claro/oscuro y zoom.
7. **Cambio de tipo (RF-36):** con Playwright, medir en fotogramas consecutivos la posición y el tamaño del cursor y del bloque tras convertir por las cuatro vías. Buscar el re-render diferido o el efecto que reposiciona el cursor (`PageEditor.tsx`, extensiones en `editing/ui`, `BlockDragMenu.tsx`) y asegurar que estilo, altura y cursor se actualicen en la misma transacción, sin transiciones.

### Pruebas
- e2e Playwright de medidas: asa/+ centrados con la primera línea (tolerancia de 1 px) y márgenes por nivel, en H1 a H6; y, tras convertir un párrafo, cursor y bloque estables entre fotogramas consecutivos.
- Coherencia: `packages/shared/src/design/coherence.test.ts` sin crecer líneas base.
- Escritorio real (Linux y Windows) con `vnote-verify-desktop`, y revisión visual de la persona.

## §4 Bloque de código
Archivos: `packages/modules/src/editor/editing/ui/CodeBlock.tsx`, `content/blocks/domain/codeFiles.ts` (solo por su `index.ts`), `editing/i18n/{es-MX,en}.ts`. Invocar `vnote-ui` y `vnote-i18n`.

### Orden de trabajo
1. **Reproducir (RF-37):** prueba que hace clic en la flecha de «Ejecutar» dentro del editor y comprueba que el menú abre y ejecuta. Fijar la causa (evento, foco o `contentEditable`).
2. **Arreglar el menú (RF-37/38):** que el clic no lo capture ProseMirror (por ejemplo `contentEditable={false}` en la cabecera y `onMouseDown` con `preventDefault`), y comprobar el caso de bloque independiente.
3. **Selector de archivos (RF-39/41):** un `Menu`/`Dropdown` del sistema de diseño sobre `groupCodeFiles`, con nombre, lenguaje y n.º de fragmentos; reemplaza el desplegable «Independiente / En archivo» y el campo con `datalist`.
4. **Nuevo y renombrar (RF-40):** campo en línea para «Nuevo archivo…», renombrar actualiza todos los fragmentos con `editor.updateBlock`, validación de nombres vacíos y duplicados.
5. **Ciclo de vida (RF-42):** el menú se calcula de los bloques actuales, así que un archivo sin fragmentos desaparece solo; probarlo al borrar y al cambiar de archivo.
6. **i18n:** claves nuevas en es-MX y en con paridad.

### Vista de archivo completo (RF-45..RF-57)
- **Decisión técnica previa (T-051):** no hay CodeMirror ni Monaco instalados; los bloques usan un editor propio (`editing/ui/code/`: `tokenize.ts`, `complete.ts`, `pairs.ts`, `codeTheme.ts`, `languages.ts`). Evaluar en T-051 si reutilizar y extender ese motor cubre RF-50/51 (plegado, buscar/reemplazar, comentar, mover líneas) o si conviene añadir una dependencia; documentar la decisión en la ficha. No añadir dependencia sin justificarla.
- **Dominio puro** (`content/blocks/domain/codeFiles.ts` y archivos hermanos, con pruebas): unir fragmentos en un documento con límites, repartir el texto editado entre fragmentos sin mover los límites, dividir, unir y reordenar sin mover los bloques intermedios, y posición de línea/columna por fragmento.
- **UI** (`editor/editing/ui/code/` o submódulo propio de la vista; invocar `vnote-ui` y `vnote-i18n`): pantalla completa con pestañas, barra de estado, margen con plegado, buscar/reemplazar e ir a línea, panel de salida y ajustes. Foco atrapado y roles ARIA.
- **Estado y persistencia:** prop `hidden` (booleana) en `codeBlock` (`content/blocks/domain/types.ts`) que viaja con las props del bloque, respaldo y exportación; «colapsado» es estado de UI no persistido. Los ajustes de la vista se guardan como preferencias por persona (revisar si deben ir en `backup/domain/portablePrefs.ts`).
- **Aplicar y deshacer:** la vista edita una copia en memoria con historial propio; al cerrar se aplica con una sola transacción a los bloques (`editor.updateBlock`/`insertBlocks`/`removeBlocks`). Ejecutar usa el texto actual de la vista.
- **Vacíos, pestañas y conflictos (RF-58..60):** el reparto de texto conserva bloques vacíos; el botón «+» y el renombrado reutilizan la validación de nombres de la selección de archivos; para detectar cambios externos, comparar una versión/huella del contenido de los fragmentos al abrir con la actual (suscripción a `editor.onChange`) y mostrar el banner «Recargar / Conservar mis cambios».
- **Exportar/importar:** los fragmentos ocultos se incluyen al exportar a Markdown y HTML y al descargar el archivo; la importación conserva `hidden` (revisar `export/domain` e `import/domain`).

### Pruebas
- Unitarias: `codeFiles` (archivos, lenguaje heredado, desaparición), validación de nombres y el menú de `CodeBlock`.
- e2e Playwright de ejecución real: Python y JavaScript por los tres modos (archivo completo, fragmento, independiente).
- Escritorio real (Linux y Windows) con `vnote-verify-desktop`.

## §5 Columnas
Archivos: `packages/modules/src/editor/editing/ui/layoutBlocks.tsx` (esquema de `column` y `columnList`), `editing/ui/editor.css` (`.vn-columns`, `.vn-column`), `editing/ui/BlockDragMenu.tsx` (menú del bloque) y `content/blocks/domain/types.ts`. Invocar `vnote-ui` y `vnote-i18n`.

### Orden de trabajo
1. **Modelo:** prop `width` (porcentaje) en `column`; función pura en `content/blocks/domain/` para repartir en partes iguales, redimensionar dos columnas adyacentes respetando el mínimo y el ajuste a proporciones, y validar que sumen 100 % (con pruebas).
2. **Estilo:** `flex-basis` por columna desde `width` (variable CSS en el elemento, sin valores sueltos); apilar por debajo de 640 px ignorando `width`.
3. **Tirador (RF-61/62/65):** elemento accesible (`role="separator"`, `aria-orientation="vertical"`, `aria-valuenow`) entre columnas, visible al pasar el cursor y al editar; arrastre por punteros (como `usePointerBlockDrag.ts`, porque el arrastre HTML5 falla en WebKitGTK y WebView2); teclado con flechas.
4. **Barra y valor (RF-63/64/67/68/69):** barra flotante sobre la fila de columnas (al enfocar la fila), con acciones «Mover a la izquierda/derecha» por columna; con proporciones, campo de porcentaje, restablecer, agregar/quitar e intercambiar orden; al quitar una columna, mover sus bloques a la vecina.
5. **Persistencia (RF-66):** comprobar respaldo y exportación/importación (`export/domain`, `import/domain`) y la ficha de props del bloque.
6. **i18n y diseño (RF-71).**

### Pruebas
- Unitarias: reparto, redimensionado con mínimo y ajuste, suma 100 %, quitar columna con contenido, intercambio.
- e2e Playwright: arrastrar el tirador y comprobar los anchos medidos, menú, valor numérico, teclado, recarga, vista apilada.
- Escritorio real (Linux y Windows) con `vnote-verify-desktop`; en particular el arrastre por punteros.

## §6 Sticky notes: grupos
Módulo `packages/modules/src/stickies/`. Archivos: `domain/layout.ts`, `domain/types.ts`, `application/stickyService.ts`, `ports/stickyRepo.ts` y `application/sqliteStickyRepo.ts` (por si se persiste `collapsed`), `ui/StickyCanvas.tsx`, `ui/StickiesView.tsx`, `ui/StickyCard.tsx`, `ui/StickyGrid.tsx`, `i18n/{es-MX,en}.ts`. Invocar `vnote-ui` y `vnote-i18n`; si cambia el esquema, `vnote-feature` (migración).

### Orden de trabajo
1. **Dominio puro** (`domain/layout.ts` + pruebas): punto en grupo (qué grupo cubre una nota al soltar), mover un grupo con sus notas, crecer el grupo para que quepan las notas, recolocar una nota dentro de su grupo, agrupar una selección (grupo que la envuelve).
2. **Servicio** (`stickyService.ts`): asignar y quitar `groupId` (también al cambiar de grupo), mover grupo con miembros en una sola operación, redimensionar grupo, borrar grupo liberando notas. Las coordenadas de las notas siguen siendo absolutas; al mover el grupo se actualizan las de sus miembros.
3. **Datos existentes (RF-82):** al cargar el lienzo, recolocar las notas con `groupId` que queden fuera de su grupo; cubrir con prueba. Decidir si `collapsed` requiere columna nueva en el repositorio (migración).
4. **Lienzo** (`StickyCanvas.tsx`): al soltar, calcular el grupo destino; retroalimentación de arrastre (resaltado, indicador, atenuado, animación con tokens de motion); tirador de redimensión del grupo; cabecera con título, color, contador y colapsar/expandir; selección múltiple y «Agrupar»; menú de nota con «Quitar del grupo».
5. **Cuadrícula** (`StickyGrid.tsx`): secciones por grupo.
6. **Teclado y menú (RF-84):** «Agregar a grupo» y «Quitar del grupo» desde el menú de la nota.

### Colores de las notas (RF-85..RF-93)
- **Mover el selector:** `AccentPicker` y `savedAccents` están en `content/pages/ui/options/` y se importan desde `@vnote/modules/content`; como los usarán `content/pages` y `stickies`, pasan a `packages/shared/src/design/` (las paletas y `accentSwatch`, `accentOnColor`, `customAccentVars` ya viven ahí). Quitar el límite de 24: se mantiene `MAX_SAVED_ACCENTS = 64`. Nuevas funciones de la lista: renombrar, editar y borrar, con pruebas. Invocar `vnote-ui`, `vnote-i18n` y revisar `coherence.test.ts`.
- **Respaldo:** hoy la lista es preferencia del dispositivo (`localStorage`, clave `vnote.page.savedAccents`) y no entra al respaldo; añadirla a `backup/domain/portablePrefs.ts` y `shell/ui/app/portablePreferences.ts`, con sus nombres.
- **Modelo y migración:** en `domain/types.ts`, `STICKY_COLORS` pasa a ser `LEGACY_STICKY_COLORS` con su mapeo a la paleta Vivos; `StickyNote.color` y `StickyGroup.color` pasan a valor de acento (`parseCustomAccent`); añadir `colorStyle` (`"fill" | "panel"`) a la nota. Actualizar `stickyColorOf` y `sqliteStickyRepo.ts` (columna nueva y migración de datos; localizar dónde viven las migraciones de `vnote-db` y de web). Invocar `vnote-feature`.
- **Presentación:** estilo «Lleno» y «Con panel» con las variables de `customAccentVars` y el contraste de `accentOnColor` (en degradados, el peor extremo); el panel claro con texto oscuro; mismo color en ambos temas. Cambia `ui/StickyCard.tsx`, `StickyCanvas.tsx` (cabecera del grupo), `StickyGrid.tsx`, `StickyColorPicker.tsx`, `QuickStickyDialog.tsx`, `StickyComposer.tsx`, `StickyConvertDialog.tsx` y `PageRelatedStickies.tsx`.
- **Filtro:** `StickiesView.tsx` calcula las muestras de los colores en uso del tablero.
- **Contraste:** prueba que recorre las 66×3 paletas y los dos estilos y comprueba AA.

### Pruebas
- Unitarias: lógica de pertenencia, mover grupo con notas, crecimiento, recolocación de datos existentes, agrupar selección, borrar grupo.
- e2e Playwright: soltar una nota en un grupo, mover el grupo, redimensionarlo, sacar la nota, colapsar y agrupar una selección; comprobar posiciones medidas.
- Escritorio real (Linux y Windows) con `vnote-verify-desktop`; el arrastre es por punteros.

## §7 Opciones de página: colores propios
Archivos probables: `packages/shared/src/design/controls/` (`controls.tsx` con `ColorInput`, `Popover.tsx`, `Drawer.tsx`) y `packages/modules/src/content/pages/ui/options/AccentPicker.tsx`.

### Orden de trabajo
1. **Reproducir** en Windows, Linux y web, y anotar qué falla: si el panel no abre, si se cierra al hacer clic o si el valor no cambia. Registrar la causa en la spec.
2. **Prueba que falle** con el caso reproducido.
3. **Corregir la causa** en el componente compartido y revisar los demás usos de `ColorInput`, `Popover` y `Drawer`.
4. **Coordinar con §6:** T-089 mueve `AccentPicker` a `packages/shared`; conviene corregir esto antes, porque las notas usarán el mismo creador (RF-88).

### Pruebas
- Unitaria: cambiar `c1` y `c2` actualiza la vista previa y el valor guardado.
- e2e Playwright: abrir las opciones, crear un color propio con un predefinido y con hexadecimal, guardarlo y comprobar que se aplica y que las opciones siguen abiertas.
- Escritorio real (Windows y Linux) con `vnote-verify-desktop`; el fallo se reportó en Windows.

## §8 Sincronización entre equipos sin conflictos falsos
Módulo `packages/modules/src/backup/`. Archivos: `domain/syncMerge.ts`, `domain/syncMergeDatabases.ts`, `domain/syncMergeShared.ts`, `ports/syncStatePort.ts`, `application/unifiedBackupController.ts`, `application/applyRemoteSync.ts`, `ui/ConflictNotice.tsx`; `shell/ui/app/` (`App.tsx`, `useUnifiedBackup.ts`, `useRemoteApply.ts`) y `content/history/` para «Versiones».

### Orden de trabajo
1. **Reproducir** con dos equipos simulados (`twoDeviceSync.integration.test.ts`): página sin abrir, solo abierta y editada en ambos. Comprobar también que aplicar lo remoto y volver a serializar da los mismos bytes; si no, el equipo cree que hubo un cambio local.
2. **Contenido del último punto común:** guardar localmente, por el puerto de estado de sincronización, el contenido base de los archivos que se combinan, con adaptadores web y escritorio. No se sube al destino. Se actualiza solo tras un ciclo correcto y se borra al olvidar el destino.
3. **Fusión pura de páginas** (`domain/`, TS puro): por `id` de bloque, con orden, anidado y propiedades de página por separado. Devuelve la página combinada y, si algo se reemplazó, la versión que perdió. Comprobar antes que los `id` de bloque se conservan al serializar y restaurar.
4. **Resto de archivos:** misma idea por `id` para sticky notes, etiquetas y recordatorios, en lugar de la regla actual que siempre favorece lo local; revisar la misma fila en bases de datos. El Markdown se regenera de la página combinada, no se combina.
5. **Versiones:** guardar la versión que perdió mediante la API pública de `content/history`, con equipo y fecha. Requiere un dato de origen en la instantánea y no debe quedar limitado por el intervalo de 10 minutos.
6. **Aplicar en caliente:** revisar que la página abierta se actualice sin perder cursor ni texto en curso (`isPageActivelyEdited`, `deferredPages`).
7. **Cierre:** puerto de ciclo de vida de la ventana con adaptadores en `platform-tauri` y `platform-web`. En web, el navegador no garantiza terminar la subida: se guarda local y se sube al volver. Usar `vnote-platform`.
8. **Revisión:** diálogo lado a lado en `backup/ui`; el controlador pasa a ser la única fuente de los conflictos pendientes, para que insignia, botón y lista coincidan. Usar `vnote-ui` y `vnote-i18n`.
9. **Resolver en todos:** un conflicto está pendiente mientras su página copia exista y no esté en la papelera. Así la resolución viaja con la sincronización normal. «Conservar ambas» convierte la copia en página normal con `id` nuevo.
10. **Copias existentes:** comparar contenido sin metadatos ni título; las iguales a la papelera, una sola vez y tras crear un punto de seguridad local.

### Riesgos
- Un equipo sin actualizar seguirá creando copias de conflicto: hay que actualizar Windows y Linux.
- Es código que puede perder datos: ninguna fase se da por cerrada sin las pruebas de dos equipos.

### Pruebas
- Unitarias de la fusión: bloques distintos, mismo bloque, borrar y editar, mover, anidados, solo metadatos, sin base, y mismo resultado en ambos órdenes.
- Integración con dos equipos: ida y vuelta sin conflictos, ciclos repetidos sin cambios nuevos, sin conexión en ambos y resolución propagada.
- e2e Playwright: «Revisar conflictos» abre la comparación, y cada botón resuelve y quita la insignia.
- Escritorio real en Windows y Linux con la misma cuenta y `vnote-verify-desktop`.
