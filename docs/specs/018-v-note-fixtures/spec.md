# Especificación 018 — Fixtures (correcciones y pulido)

> **Estado:** **Cerrada (2026-12-28).** §1–§8 implementadas y verificadas en pruebas unitarias (632/632 archivos, 6084/6084 pruebas), `cargo test` (10/10), e2e en Chrome real (§1–§8 en verde) y binario release Linux bajo Wayland. Verificación manual en Windows omitida por decisión del usuario (2026-12-28).
> **Alcance:** requisitos EARS (QUÉ y POR QUÉ). El diseño está en `plan.md` y el seguimiento en `tasks.md`.
> **Estructura:** una sección por área. Hoy: §1 Corrector ortográfico, §2 Copiar y pegar, §3 Encabezados, §4 Bloque de código, §5 Columnas, §6 Sticky notes, §7 Colores propios y §8 Sincronización. Las demás áreas se añaden aquí conforme se definan.

## Contexto
Lote de arreglos reportados al usar la app. Las decisiones salen de 24 preguntas de aclaración con la persona dueña del proyecto. Amplía las specs 009 y 016.

## §1 Corrector ortográfico

### Notas para comenzar
- **Código (`/ponytail`):** invocar `ponytail` antes de cada tarea y optimizar y refactorizar el código que se toque. Aquí: corregir el foco una vez en `SidePanel`, no en cada panel, y quitar el `setInterval` de 350 ms de la revisión.
- **Auditoría con skills:** antes de tocar cada parte, invocar la skill del proyecto que la cubre y, al terminar, revisar el cambio contra ella: `vnote-feature`, `vnote-ui`, `vnote-i18n`, `vnote-platform` (adaptadores del diccionario) y `vnote-verify-desktop`.
- **Hooks:** deben dispararse los de `.claude/settings.json`. Editar el código con Edit/Write (los cambios hechos por terminal no pasan por `guardBaselines`, `check-file` ni `postEdit`) y no cerrar la tarea si `stopCheck` falla.
- **UI/UX:** se permiten cambios grandes si mejoran el uso y respetan el sentido visual de la app (`@vnote/shared/design`). Aquí: rehacer la tarjeta del corrector y su navegación (RF-12 a RF-14).
- **Validación:** una tarea solo se marca `[x]` con su prueba en verde, `bun run typecheck` y `bun run test` sin fallos y la evidencia en su ficha ODD. Aquí: e2e de los tres fallos: subrayado, campo «Cambiar por» y animación.

### Diagnóstico
- **Diccionario:** tras corregir o agregar palabras, siguen subrayadas en la página hasta cerrar y reabrir la app. La lectura estática del código no halló la causa (hay una sola instancia de `PersonalDictionary` y `refreshSpell` vacía `reviewCache`); hay que reproducirlo. Sospechas: `SpellField.tsx` con sesión y `tick` propios, `add()` que sale si la palabra ya existe con etiqueta `en`, `replaceAll` al aplicar un respaldo (`App.tsx`).
- **Campo «Cambiar por»:** no entra ninguna letra. Causa probable: `SidePanel` devuelve el foco al editor en el cleanup de su `useEffect([open, onClose])`; `SpellReviewHost` pasa un `onClose` nuevo en cada render y un `setInterval(reload, 350)` fuerza re-render, así que el input pierde el foco.
- **Animaciones:** `SidePanel` devuelve `null` al cerrar (sin salida) y la entrada solo usa CSS `v-sidepanel-in`; se ve cortado.
- **UI/UX:** la tarjeta mezcla aviso largo, campo, botones y acciones sin jerarquía.

### Requisitos funcionales (EARS)

**Diccionario**
- **RF-1 (Efecto inmediato):** Cuando la persona agregue una palabra al diccionario, la corrija con «Cambiar» o la ignore, el sistema deberá quitar su subrayado al instante en el editor, el panel y la revisión del espacio, en todas las páginas abiertas, sin reiniciar la aplicación.
- **RF-2 (Alcance elegible):** El botón «Agregar al diccionario» deberá ser un botón dividido con menú para elegir alcance: Esta página / Este espacio / Global.
- **RF-3 (Persistencia por alcance):** Las palabras por página y por espacio deberán persistirse (puerto `PersonalDictionaryStore` y sus adaptadores web/Tauri) y viajar en el respaldo/sync.
- **RF-4 (Gestión):** Los Ajustes del corrector deberán listar las palabras agregadas por alcance (pestañas Página / Espacio / Global) y permitir quitarlas y moverlas de alcance.
- **RF-5 (Inglés permitido):** Cuando la palabra sea «Posible palabra en inglés», «Agregar al diccionario» deberá marcarla como inglés permitido (`markAsEnglish`) en el alcance elegido.
- **RF-16 (Precedencia):** Una palabra deberá considerarse válida si está en cualquiera de los alcances. Quitarla de un alcance no deberá quitarla de los otros.
- **RF-17 (Ignorar vs diccionario):** «Ignorar todas en la página» deberá mantenerse como acción aparte: es temporal y deshacible. El diccionario por página es permanente y se gestiona en Ajustes.

**Campo «Cambiar por»**
- **RF-6 (Foco estable):** Mientras el panel esté abierto, el campo «Cambiar por» deberá conservar el foco y aceptar texto aunque el panel se vuelva a renderizar o cambien los hallazgos. El foco solo deberá volver al editor al cerrar el panel o con Esc.
- **RF-7 (Valor inicial):** El campo deberá precargarse con la primera sugerencia. Si la persona ya editó el campo, el sistema no deberá sobrescribirlo cuando lleguen sugerencias. Un clic en una sugerencia deberá rellenar el campo, sin aplicar el cambio.
- **RF-8 (Teclado):** Dentro del campo: Enter = Cambiar; Ctrl/Cmd+Enter = Cambiar todas; Esc = devolver el foco al editor; ↑/↓ = recorrer sugerencias y copiarlas al campo.
- **RF-9 (Alcance de «Cambiar todas»):** «Cambiar todas» deberá reemplazar todas las apariciones en la página abierta.

**Animaciones**
- **RF-10 (Entrada y salida):** Todos los `SidePanel` deberán animar la aparición y el ocultamiento con deslizamiento + desvanecimiento, usando `--motion-slow` (entrada) y `--motion-exit` (salida) y respetando `prefers-reduced-motion`. Deberá resolverse en `@vnote/shared/design`, sin animaciones propias en el módulo.
- **RF-11 (Transiciones internas):** El cambio de tarjeta y la aparición de chips y botones del corrector deberán usar transiciones con los mismos tokens, sin cortes ni saltos de layout.

**UI/UX**
- **RF-12 (Tarjeta):** La tarjeta del error deberá mostrar, de arriba abajo: palabra + chip de tipo → frase con la palabra resaltada → sugerencias como chips → campo «Cambiar por» con Cambiar / Cambiar todas (acción primaria destacada) → fila de botones secundarios (Ignorar, Ignorar todas en la página, Agregar al diccionario).
- **RF-13 (Navegación):** El panel deberá mostrar una sola tarjeta activa con botones Anterior / Siguiente y contador «n de N».
- **RF-14 (Aviso de inglés):** El aviso de palabra reconocida en inglés deberá ocupar una línea. Las palabras «posible inglés» que no son error deberán listarse en una sección aparte, colapsada.
- **RF-15 (Sistema de diseño):** La UI deberá usar solo componentes y tokens de `@vnote/shared/design`, con textos en `i18n` es-MX/en con paridad.
- **RF-112 (La página se hace a un lado):** Mientras un `SidePanel` esté abierto en una pantalla ancha, el sistema deberá reducir el ancho del contenido para que el panel no lo tape, con la misma animación de entrada y salida (RF-10). En pantallas estrechas, el panel deberá seguir encima. Deberá resolverse en `@vnote/shared/design`, igual para todos los `SidePanel`.

### «Revisar todo el espacio»
Se mantiene como listado de páginas con errores y botón «Abrir» (`WorkspaceReviewHost`). Solo se le aplican RF-1 (las palabras agregadas dejan de contarse), RF-6 y RF-10.

### Fuera de alcance
- Corregir errores directamente desde la lista de «Revisar todo el espacio» (iría en otra spec).
- Cambios en los motores de revisión (Hunspell, Harper, LanguageTool).

## §2 Copiar y pegar bloques

### Notas para comenzar
- **Código (`/ponytail`):** invocar `ponytail` antes de cada tarea y optimizar y refactorizar el código que se toque. Aquí: un solo mecanismo para copiar, cortar y duplicar; usar el formato propio del editor antes que crear otro.
- **Auditoría con skills:** antes de tocar cada parte, invocar la skill del proyecto que la cubre y, al terminar, revisar el cambio contra ella: `vnote-feature`, `vnote-ui`, `vnote-i18n`, `vnote-platform` (si hace falta el puerto de portapapeles) y `vnote-verify-desktop`.
- **Hooks:** deben dispararse los de `.claude/settings.json`. Editar el código con Edit/Write (los cambios hechos por terminal no pasan por `guardBaselines`, `check-file` ni `postEdit`) y no cerrar la tarea si `stopCheck` falla.
- **UI/UX:** se permiten cambios grandes si mejoran el uso y respetan el sentido visual de la app (`@vnote/shared/design`). Aquí: mejorar los avisos y la selección de bloques, sin cambiar los atajos conocidos.
- **Validación:** una tarea solo se marca `[x]` con su prueba en verde, `bun run typecheck` y `bun run test` sin fallos y la evidencia en su ficha ODD. Aquí: ida y vuelta por cada tipo de bloque y pruebas de saneado con HTML peligroso.

### Diagnóstico
- **Síntoma:** al copiar un componente (arrastrando sobre su contenido, con el asa de 6 puntos o con «Copiar» del menú del bloque) no se copia nada o solo se copia texto plano. Falla igual en Linux y Windows. No se sabe con certeza qué tipos de bloque fallan (especiales, de datos en propiedades y también de texto).
- **Copia:** el editor es BlockNote 0.57 sobre ProseMirror; la copia usa el evento `copy` nativo. `copyBlock` (`BlockDragMenu.tsx`) hace `setSelection` + `focus` + `document.execCommand("copy")` sin `try/catch`, así que un fallo en WebKitGTK/WebView2 no deja rastro. No hay portapapeles propio, ni puerto en `platform-*`, ni plugin `clipboard-manager` en Tauri.
- **Pegado:** `pasteHandler.ts` toma `text/html`, lo sanea con `sanitizeHtml` y llama a `editor.pasteHTML`; ignora `blocknote/html` (el formato sin pérdida). `sanitizeHtml` usa `ALLOW_DATA_ATTR:false` y elimina `svg`, `iframe`, `input` y `button`, por lo que pierde `data-content-type` y las propiedades. Los bloques sin contenido y con datos en propiedades (callout, tarea, base de datos, diagrama, gráfico, mapa mental, organigrama, línea de tiempo, matriz, mermaid, ecuación, flashcard, galería, índice, tarjeta de enlace, incrustado) no sobreviven al viaje. Los bloques de `schema.tsx` no definen `parse` ni `toExternalHTML`.
- **Pruebas:** no existe ninguna que copie un bloque completo, que pruebe `copyBlock` o que haga el viaje de ida y vuelta de un bloque especial.
- **Sin verificar:** esta lectura es estática; no se pudo leer `@blocknote/core` ni se ejecutó la app.

### Requisitos funcionales (EARS)
- **RF-18 (Todas las vías de copia):** Cuando la persona copie un bloque seleccionándolo con arrastre sobre su contenido y Ctrl/Cmd+C, con el asa de 6 puntos y Ctrl/Cmd+C, o con «Copiar» del menú del bloque, el sistema deberá copiar el bloque completo. «Cortar» (Ctrl/Cmd+X) y «Duplicar» deberán usar el mismo mecanismo.
- **RF-19 (Formato sin pérdida):** El portapapeles deberá incluir `blocknote/html` (tipo, propiedades y contenido) además de `text/html` y `text/plain`.
- **RF-20 (Pegado dentro de v-note):** Cuando la persona pegue un bloque copiado en v-note, en la misma página, en otra página o en otro espacio de trabajo, el sistema deberá crear un bloque idéntico y editable, con su tipo, propiedades y datos. Los datos externos al bloque (bases de datos y adjuntos) siguen RF-26 y RF-27.
- **RF-21 (Saneado):** El saneado no deberá alterar el formato interno de bloques. Al pegar HTML externo, deberá seguir bloqueando contenido peligroso (scripts, `iframe` ajenos, atributos de eventos). `blocknote/html` es entrada no confiable y deberá validarse contra el esquema de bloques conocido antes de insertarse.
- **RF-22 (Fuera de v-note):** Al pegar en otra aplicación deberá llegar texto legible y, donde la aplicación lo admita, HTML con formato (negritas, listas, tablas, imágenes).
- **RF-23 (Error visible):** Si la copia o el pegado fallan, el sistema deberá avisar a la persona; no deberá fallar en silencio.
- **RF-24 (Paridad de plataformas):** El comportamiento deberá ser el mismo en web, Linux y Windows. Si hace falta código de plataforma, irá en un puerto del módulo con adaptadores en `platform-web` y `platform-tauri`, nunca dentro del módulo.
- **RF-25 (Varios bloques e hijos):** El sistema deberá permitir copiar varios bloques a la vez, junto con sus bloques anidados (hijos), y pegarlos conservando el orden y la jerarquía.
- **RF-26 (Base de datos):** Cuando se pegue una vista de base de datos en el mismo espacio, deberá enlazar a la misma base. Cuando se pegue en otro espacio, deberá duplicar la base con sus filas.
- **RF-27 (Adjuntos):** Cuando se pegue un bloque en otro espacio, el sistema deberá copiar al espacio destino las imágenes y archivos que el bloque use. Los enlaces a páginas que no existan en el destino deberán mostrarse como rotos.
- **RF-28 (Posición y aviso):** El sistema deberá pegar los bloques después del bloque actual, o reemplazar la selección si la hay. Deberá mostrar un aviso breve «Copiado» al copiar y un aviso de error si falla (RF-23).

### Fuera de alcance
- Copiar formas de diagramas dentro del editor de diagramas (ya tiene su portapapeles interno, `content/diagrams/domain/clipboard.ts`).
- Copiar entre v-note y editores externos con formato propio más allá de texto y HTML.

## §3 Encabezados

### Notas para comenzar
- **Código (`/ponytail`):** invocar `ponytail` antes de cada tarea y optimizar y refactorizar el código que se toque. Aquí: una sola regla de alineación con tokens para los seis niveles, no seis ajustes sueltos.
- **Auditoría con skills:** antes de tocar cada parte, invocar la skill del proyecto que la cubre y, al terminar, revisar el cambio contra ella: `vnote-ui`, `vnote-i18n` (si cambia algún texto) y `vnote-verify-desktop`.
- **Hooks:** deben dispararse los de `.claude/settings.json`. Editar el código con Edit/Write (los cambios hechos por terminal no pasan por `guardBaselines`, `check-file` ni `postEdit`) y no cerrar la tarea si `stopCheck` falla.
- **UI/UX:** se permiten cambios grandes si mejoran el uso y respetan el sentido visual de la app (`@vnote/shared/design`). Aquí: cambiar espacios, asa y menús, sin tocar los tamaños de fuente (RF-34).
- **Validación:** una tarea solo se marca `[x]` con su prueba en verde, `bun run typecheck` y `bun run test` sin fallos y la evidencia en su ficha ODD. Aquí: medidas en Playwright antes y después, por nivel.

### Diagnóstico
- **Síntoma:** casi todos los encabezados (H1 a H6) se ven desfasados al editar, en cualquier contexto: el asa de 6 puntos y el botón + no quedan alineados con el texto, el espacio arriba y abajo es irregular y los menús o selectores (selector de nivel y menú «/») aparecen fuera de posición. También los encabezados desplegables.
- **Lo visto en el código** (lectura rápida, sin ejecutar la app): el interlineado del encabezado es `line-height: 1.2` (`editing/ui/editor.css`) y la fuente de encabezados cambia por estilo de página (`--font-headings` en `page/ui/pageStyle.css`). El menú lateral y el selector de nivel viven en `editing/ui/BlockDragMenu.tsx`.
- **Cambio de tipo:** al convertir un párrafo en encabezado, o en otro componente con texto, el cursor parpadeante y todo el bloque (texto, espacio y tamaño) saltan un instante después, con retraso visible. Pasa con las cuatro vías: menú «/», selector de nivel o barra de formato, atajos de Markdown y «Convertir en…» del asa. En `editor.css` no hay transiciones sobre el bloque ni el cursor, así que la sospecha es un re-render en dos pasos o un efecto diferido que reposiciona el cursor (sin verificar, T-039).
- **Sin verificar:** los tamaños y márgenes por nivel, la alineación vertical del asa y del botón + con la primera línea de cada nivel, la posición de los menús y el soporte de H4 a H6 y de encabezados desplegables. Se confirma midiendo (T-030).

### Requisitos funcionales (EARS)
- **RF-29 (Alineación):** El sistema deberá centrar verticalmente el asa de 6 puntos y el botón + con la primera línea de cada encabezado H1 a H6.
- **RF-30 (Espaciado):** El sistema deberá dar a cada nivel más espacio arriba que abajo, creciente con el nivel, de modo que el encabezado quede cerca de su contenido. Los valores saldrán de los tokens del sistema de diseño y no deberá haber saltos al enfocar, escribir o cambiar de nivel.
- **RF-31 (Selectores):** El selector de nivel (Encabezado 1 a 6) y el menú «/» deberán abrirse anclados al bloque, sin desplazamiento.
- **RF-32 (Desplegables):** La flecha y el contenido anidado de los encabezados desplegables deberán cumplir RF-29 y RF-30.
- **RF-33 (Robustez):** Las reglas deberán cumplirse con cualquier fuente de encabezados por página, en tema claro y oscuro, y con distinto zoom o tamaño de texto de la app.
- **RF-34 (Escala):** El sistema deberá mantener los tamaños de fuente actuales de los encabezados.
- **RF-35 (Plataformas):** El resultado deberá ser el mismo en web, Linux y Windows.
- **RF-36 (Cambio de tipo instantáneo):** Cuando la persona convierta un bloque de texto en otro tipo (encabezado u otro con texto) por el menú «/», el selector de nivel, atajos de Markdown o «Convertir en…», el sistema deberá aplicar tamaño, espacio y cursor en el mismo fotograma, sin retraso, salto ni transición visibles.

### Fuera de alcance
- Rediseñar la escala tipográfica de los encabezados (tamaños nuevos).

## §4 Bloque de código

### Notas para comenzar
- **Código (`/ponytail`):** invocar `ponytail` antes de cada tarea y optimizar y refactorizar el código que se toque. Aquí: reutilizar `codeFiles.ts` y el editor de código actual en la vista completa; dividir `CodeBlock.tsx` solo donde la tarea lo toque.
- **Auditoría con skills:** antes de tocar cada parte, invocar la skill del proyecto que la cubre y, al terminar, revisar el cambio contra ella: `vnote-feature`, `vnote-ui`, `vnote-i18n`, `vnote-platform` (atajos y ejecución) y `vnote-verify-desktop`.
- **Hooks:** deben dispararse los de `.claude/settings.json`. Editar el código con Edit/Write (los cambios hechos por terminal no pasan por `guardBaselines`, `check-file` ni `postEdit`) y no cerrar la tarea si `stopCheck` falla.
- **UI/UX:** se permiten cambios grandes si mejoran el uso y respetan el sentido visual de la app (`@vnote/shared/design`). Aquí: rediseñar la cabecera del bloque y crear la vista de archivo completo (RF-45 a RF-60).
- **Validación:** una tarea solo se marca `[x]` con su prueba en verde, `bun run typecheck` y `bun run test` sin fallos y la evidencia en su ficha ODD. Aquí: el reparto del texto entre fragmentos no pierde ni un carácter, y el menú de «Ejecutar» funciona en e2e.

### Diagnóstico
- **Síntoma:** el menú de flecha del botón «Ejecutar» no cambia de valor y no abre ni responde al clic. Además, la persona quiere elegir entre los distintos archivos de la misma página con un menú selector.
- **Lo visto en el código** (`editor/editing/ui/CodeBlock.tsx`, lectura sin ejecutar): la cabecera tiene un desplegable «Independiente / En archivo» que, al elegir «En archivo», usa el primer archivo existente o `"archivo"`, y un campo de nombre con `datalist` en la barra del archivo. El botón «Ejecutar» y su `Menu` de flecha («Ejecutar archivo completo», «Ejecutar fragmento», «Descargar archivo») solo se pintan si el bloque ya pertenece a un archivo.
- **Sospechas sin verificar:** el `Menu` de `@vnote/shared/design` dentro del bloque editable pierde el clic o el foco (ProseMirror/BlockNote capturan el evento), y un bloque independiente no tiene menú de ejecución.
- **Dominio existente:** `content/blocks/domain/codeFiles.ts` (`groupCodeFiles`, `joinFile`) y la ficha `odd/tasks/bloques-de-codigo-archivo-fragmentado.md`.

### Requisitos funcionales (EARS)
- **RF-37 (Menú de ejecución operativo):** Cuando la persona pulse la flecha de «Ejecutar» en un bloque que pertenece a un archivo, el sistema deberá abrir el menú, responder al clic y ejecutar la opción elegida, sin que el editor capture el evento.
- **RF-38 (Ejecutar):** En un bloque con archivo, el clic principal de «Ejecutar» deberá ejecutar el archivo completo, y la flecha ofrecerá «Ejecutar este fragmento», «Ejecutar archivo completo» y «Descargar archivo». En un bloque independiente, «Ejecutar» deberá ejecutar el bloque.
- **RF-39 (Selector de archivos):** El bloque deberá tener un solo menú desplegable con «Independiente», cada archivo de la página y «Nuevo archivo…», que reemplaza al desplegable «Independiente / En archivo» y al campo de nombre con `datalist`. Cada archivo deberá mostrar su nombre, su lenguaje y su número de fragmentos.
- **RF-40 (Nuevo y renombrar):** «Nuevo archivo…» deberá pedir el nombre en línea. Renombrar un archivo deberá cambiar el nombre en todos sus fragmentos. El sistema deberá rechazar con aviso los nombres vacíos o duplicados.
- **RF-41 (Lenguaje):** Cuando se elija un archivo existente, el bloque deberá adoptar el lenguaje del archivo y su selector de lenguaje quedará bloqueado.
- **RF-42 (Ciclo de vida y orden):** Un archivo deberá existir mientras tenga al menos un fragmento y deberá desaparecer del menú cuando no tenga ninguno. El orden de los fragmentos será su posición en la página.
- **RF-43 (Sin imports):** Cada archivo deberá ejecutarse de forma independiente; un archivo no podrá importar a otro.
- **RF-44 (Paridad y diseño):** El comportamiento deberá ser el mismo en web, Linux y Windows, con componentes de `@vnote/shared/design` y textos en `i18n` es-MX/en con paridad.

### Vista de archivo completo (editor de código)
Funcionalidad nueva de la §4: ver, editar y controlar el código completo de un archivo sin fragmentar, con una interfaz de «pseudo editor de código» básico, semántica y profesional. Decisiones tomadas en 16 preguntas de aclaración.

- **RF-45 (Apertura):** El sistema deberá abrir la vista de archivo completo a pantalla completa sobre la página, desde un botón en la cabecera del bloque o con doble clic en la etiqueta del archivo (`main.py · 2/3`). Deberá funcionar también para bloques independientes (un archivo de un solo fragmento).
- **RF-46 (Archivo completo):** La vista deberá mostrar todos los fragmentos del archivo unidos en un solo documento, en el orden de la página, con numeración de líneas continua.
- **RF-47 (Edición y reparto):** Cuando la persona edite el archivo completo, el sistema deberá repartir el texto entre los fragmentos según sus límites, de modo que cada fragmento conserve su bloque, archivo y lenguaje. Los límites deberán ser inmutables por el teclado: solo cambian con las acciones de dividir, unir y reordenar.
- **RF-48 (Límites visibles):** Los límites entre fragmentos deberán verse como un separador sutil con la etiqueta «fragmento n/total» y el color lateral del archivo, y la persona deberá poder ocultarlos.
- **RF-49 (Dividir, unir, reordenar):** Desde la vista, la persona deberá poder dividir un fragmento en la posición del cursor (se crea un bloque nuevo del mismo archivo y lenguaje), unir fragmentos contiguos (se concatenan y se elimina el bloque sobrante) y reordenar fragmentos arrastrándolos. Estas acciones no pedirán confirmación y se podrán deshacer. Al reordenar, el texto, las imágenes y los demás bloques que haya entre fragmentos deberán quedarse en su sitio; solo se mueven los fragmentos.
- **RF-50 (Interfaz de editor):** La vista deberá tener pestañas de archivos de la página con indicador de cambios, un margen con numeración continua, plegado de código y resalte de la línea actual, una barra de estado (lenguaje, línea:columna, sangría y fragmento actual) y buscar/reemplazar e ir a línea (Ctrl/Cmd+F, Ctrl/Cmd+H, Ctrl/Cmd+G).
- **RF-51 (Edición avanzada):** La vista deberá ofrecer autocompletado y cierre de pares (reutilizando lo que ya tienen los bloques), comentar línea (Ctrl/Cmd+/), mover líneas (Alt+↑/↓), Tab y Shift+Tab sobre una selección y sangría automática.
- **RF-52 (Ejecución):** La vista deberá tener un botón «Ejecutar» que ejecute el archivo completo con el texto actual de la vista, aunque no se haya aplicado todavía a la página, y un panel de salida bajo el editor.
- **RF-53 (Deshacer):** Mientras la vista esté abierta, Deshacer y Rehacer deberán usar un historial propio de la vista. Al cerrarla (botón o Esc), los cambios deberán aplicarse automáticamente a la página, sin preguntar, como un solo paso deshacible.
- **RF-54 (Ajustes):** La vista deberá permitir elegir el tema de código (los actuales), el tamaño de fuente, el ajuste de línea y el tamaño y tipo de sangría, y guardarlos por persona.
- **RF-55 (Colapsar y ocultar):** En la página, la persona deberá poder colapsar un fragmento (muestra solo su cabecera; es temporal y no se guarda) y ocultarlo (se guarda con el bloque y se muestra como una línea compacta con su etiqueta, p. ej. «main.py · 2/3 · oculto», y un botón «Mostrar»). Un fragmento oculto seguirá formando parte del archivo: se ve y se edita en la vista completa y se incluye al ejecutar y al descargar.
- **RF-58 (Fragmentos vacíos):** Cuando la persona borre todo el texto de un fragmento, el sistema deberá conservar su bloque vacío; los fragmentos solo desaparecen al unirlos o eliminarlos de forma explícita.
- **RF-59 (Pestañas):** La persona deberá poder crear un archivo nuevo con un botón «+» en las pestañas (se crea un bloque nuevo al final de la página con ese archivo) y renombrar un archivo desde su pestaña (se actualizan todos sus fragmentos), con la validación de RF-40.
- **RF-60 (Cambios externos):** Cuando la página cambie mientras la vista está abierta (otro lugar, otra ventana o sincronización), el sistema deberá avisar con un banner en la vista y ofrecer «Recargar» o «Conservar mis cambios».
- **RF-56 (Accesibilidad):** La vista deberá poder usarse solo con teclado y con lector de pantalla (roles y etiquetas semánticos, foco atrapado en la vista, Esc para cerrar).
- **RF-57 (Diseño):** La vista deberá usar componentes y tokens de `@vnote/shared/design`, con textos en `i18n` es-MX/en con paridad, y verse igual en web, Linux y Windows.

### Fuera de alcance
- Proyectos multiarchivo con imports entre archivos (pendiente en `odd/backlog.md`).
- Minimapa, múltiples cursores y paleta de comandos en la vista de archivo completo.

## §5 Columnas

### Notas para comenzar
- **Código (`/ponytail`):** invocar `ponytail` antes de cada tarea y optimizar y refactorizar el código que se toque. Aquí: cálculo de anchos en funciones puras; reutilizar un tirador existente antes de crear otro.
- **Auditoría con skills:** antes de tocar cada parte, invocar la skill del proyecto que la cubre y, al terminar, revisar el cambio contra ella: `vnote-feature`, `vnote-ui`, `vnote-i18n`, `vnote-platform` (arrastre) y `vnote-verify-desktop`.
- **Hooks:** deben dispararse los de `.claude/settings.json`. Editar el código con Edit/Write (los cambios hechos por terminal no pasan por `guardBaselines`, `check-file` ni `postEdit`) y no cerrar la tarea si `stopCheck` falla.
- **UI/UX:** se permiten cambios grandes si mejoran el uso y respetan el sentido visual de la app (`@vnote/shared/design`). Aquí: tirador, barra flotante y proporciones como un solo conjunto claro.
- **Validación:** una tarea solo se marca `[x]` con su prueba en verde, `bun run typecheck` y `bun run test` sin fallos y la evidencia en su ficha ODD. Aquí: los anchos suman 100 %, se conservan al recargar y sobreviven al respaldo.

### Diagnóstico
- **Síntoma:** no se puede modificar el ancho entre las columnas.
- **Lo visto en el código:** `columnList` (2 o 3 columnas, mínimo 2) y `column` están en `editor/editing/ui/layoutBlocks.tsx`. `column` no tiene propiedades (`propSchema: {}`) y `editor.css` las reparte siempre por igual (`.vn-column { flex: 1 1 0 }`). Por debajo de 640 px se apilan.

### Requisitos funcionales (EARS)
- **RF-61 (Tirador de arrastre):** Cuando la persona pase el cursor entre dos columnas, o esté editando, el sistema deberá mostrar un tirador vertical con indicador visual y cursor de redimensionar, y al arrastrarlo deberá cambiar el ancho de las dos columnas adyacentes sin alterar las demás.
- **RF-62 (Límites y ajuste):** Cada columna deberá tener un ancho mínimo de aproximadamente 15 %. Al arrastrar, el ancho deberá ajustarse a proporciones comunes (50/50, 33/67, 67/33, 25/75, 75/25, 33/33/33), y mantener Shift pulsado deberá desactivar el ajuste.
- **RF-63 (Barra y menú de proporciones):** El sistema deberá mostrar una barra flotante sobre la fila de columnas cuando la persona la enfoque (clic en una columna o cursor sobre la fila), con proporciones predefinidas y el resto de acciones de columnas (RF-64, RF-67, RF-68 y RF-69).
- **RF-64 (Valor numérico):** El sistema deberá permitir escribir el ancho de una columna como porcentaje. Los valores fuera del mínimo se rechazarán con aviso y los anchos de la fila siempre deberán sumar 100 %.
- **RF-65 (Teclado):** El tirador deberá poder enfocarse y ajustarse con las flechas ←/→, con rol y etiquetas accesibles.
- **RF-66 (Persistencia):** El ancho de cada columna deberá guardarse en el bloque, viajar con la página, el respaldo y la exportación, y conservarse al recargar. Cuando cambie el número de columnas, el sistema deberá repartir de nuevo el ancho en partes iguales.
- **RF-67 (Restablecer):** El sistema deberá ofrecer una acción para restablecer las columnas a partes iguales.
- **RF-68 (Agregar y quitar):** El sistema deberá permitir agregar y quitar columnas desde la barra flotante, respetando el mínimo de 2 y el máximo de 3, y repartiendo en partes iguales según RF-66. Al quitar una columna que tenga contenido, el contenido deberá conservarse (pasa a la columna vecina).
- **RF-69 (Intercambiar orden):** El sistema deberá permitir cambiar el orden de las columnas con su contenido mediante las acciones «Mover a la izquierda» y «Mover a la derecha» de cada columna, que se desactivan en los extremos.
- **RF-70 (Pantallas pequeñas):** Por debajo de 640 px las columnas deberán apilarse ignorando los anchos, y deberán recuperar los anchos guardados al ensancharse.
- **RF-71 (Diseño y plataformas):** Los controles deberán usar componentes y tokens de `@vnote/shared/design`, con textos en `i18n` es-MX/en con paridad, y verse y comportarse igual en web, Linux y Windows.

### Fuera de alcance
- Más de 3 columnas y columnas anidadas.
- Alto de columnas o alineación vertical del contenido.

## §6 Sticky notes: grupos

### Notas para comenzar
- **Código (`/ponytail`):** invocar `ponytail` antes de cada tarea y optimizar y refactorizar el código que se toque. Aquí: lógica de grupos en `domain/layout.ts` y un solo selector de color compartido con las páginas (RF-92).
- **Auditoría con skills:** antes de tocar cada parte, invocar la skill del proyecto que la cubre y, al terminar, revisar el cambio contra ella: `vnote-feature`, `vnote-ui`, `vnote-i18n`, `vnote-platform` (arrastre) y `vnote-verify-desktop`.
- **Hooks:** deben dispararse los de `.claude/settings.json`. Editar el código con Edit/Write (los cambios hechos por terminal no pasan por `guardBaselines`, `check-file` ni `postEdit`) y no cerrar la tarea si `stopCheck` falla.
- **UI/UX:** se permiten cambios grandes si mejoran el uso y respetan el sentido visual de la app (`@vnote/shared/design`). Aquí: rediseñar grupos, notas y colores del lienzo y la cuadrícula.
- **Validación:** una tarea solo se marca `[x]` con su prueba en verde, `bun run typecheck` y `bun run test` sin fallos y la evidencia en su ficha ODD. Aquí: migración de notas existentes sin pérdidas y contraste AA automático (RF-93).

### Diagnóstico
- **Síntoma:** los grupos del lienzo libre no encapsulan las notas y no permiten meterlas de forma contextual ni visual.
- **Lo visto en el código** (`packages/modules/src/stickies/`, lectura sin ejecutar): el grupo (`StickyGroup`) tiene posición y tamaño (`x`, `y`, `width`, `height`) y la nota ya tiene `groupId` (`domain/types.ts`), pero `ui/StickyCanvas.tsx` solo permite mover, renombrar y borrar el grupo, y mover y redimensionar las notas. Mover una nota solo actualiza `x`, `y` (`StickiesView.tsx`); nada asigna `groupId` al soltar, mover el grupo no mueve sus notas y el grupo no se puede redimensionar.

### Requisitos funcionales (EARS)
- **RF-72 (Pertenencia al soltar):** Cuando la persona suelte una nota sobre un grupo, el sistema deberá asociarla a ese grupo (`groupId`) y dejarla contenida en su área.
- **RF-73 (Mover el grupo):** Cuando la persona mueva un grupo, el sistema deberá mover con él todas sus notas, conservando su posición relativa.
- **RF-74 (Tamaño del grupo):** El grupo deberá poder redimensionarse a mano con un tirador en la esquina y deberá crecer solo cuando una nota agregada o movida no quepa en su área. El grupo no deberá encogerse solo.
- **RF-75 (Sacar de un grupo):** La persona deberá poder sacar una nota de un grupo arrastrándola fuera, con la opción «Quitar del grupo» de su menú, o arrastrándola a otro grupo (que la mueve de uno a otro).
- **RF-76 (Retroalimentación al arrastrar):** Mientras se arrastre una nota, el sistema deberá resaltar el grupo destino con borde y fondo, mostrar el indicador «Soltar para agregar a <grupo>», atenuar los grupos que no son destino y animar suavemente la entrada y salida de la nota. Las animaciones deberán respetar `prefers-reduced-motion`.
- **RF-77 (Aspecto del grupo):** El grupo deberá verse como un contenedor con cabecera que muestre título, color y contador de notas, y deberá poder colapsarse y expandirse; al colapsarse, solo se verá la cabecera y se ocultarán sus notas. El estado colapsado deberá guardarse con el grupo.
- **RF-78 (Acomodo libre):** Dentro de un grupo, la persona deberá poder colocar las notas libremente, limitadas al área del grupo.
- **RF-79 (Borrar un grupo):** Cuando se borre un grupo con notas, el sistema deberá liberar las notas: quedan en el lienzo, en su posición actual, y solo se elimina el grupo.
- **RF-80 (Agrupar la selección):** La persona deberá poder seleccionar varias notas y elegir «Agrupar» para crear un grupo que las envuelva, además del botón de grupo vacío.
- **RF-81 (Modelo):** Una nota deberá pertenecer como máximo a un grupo, y los grupos no podrán anidarse.
- **RF-82 (Datos existentes):** Al abrir el lienzo, el sistema deberá respetar el `groupId` guardado y recolocar dentro de su grupo las notas que estén fuera de su área.
- **RF-83 (Cuadrícula):** La vista de cuadrícula deberá reflejar el agrupamiento: cada grupo será una sección con su título, color y contador, y las notas sin grupo se mostrarán aparte.
- **RF-84 (Accesibilidad, diseño y plataformas):** Agregar a un grupo y quitar de él deberán poder hacerse también con teclado y menú, con roles accesibles. Los controles usarán componentes y tokens de `@vnote/shared/design`, con textos en `i18n` es-MX/en con paridad. El arrastre se hará con punteros, igual en web, Linux y Windows.

### Colores de las notas (paletas vivas y personalizados)
Las notas y los grupos usan hoy 7 colores apagados (`STICKY_COLORS`: tokens `--block-*-bg`). La persona quiere colores más vivos, elegir entre las paletas que ya existen para el acento de página (Vivos, Pastel y Degradados, 66 colores cada una) y poder usar colores propios. Decisiones tomadas en 18 preguntas de aclaración.

- **RF-85 (Paletas):** Las notas y los grupos deberán usar las paletas del acento de página (`VIVID_ACCENTS`, `PASTEL_ACCENTS`, `GRADIENT_ACCENTS`, 66 colores cada una) y la pestaña «Míos», con el mismo selector y los mismos nombres («Vivo 3», «Pastel 12», «Degradado 5»), en sustitución de los 7 colores actuales.
- **RF-86 (Estilo de la nota):** Cada nota deberá poder mostrarse en estilo «Lleno» (color completo, sin panel; predeterminado) o «Con panel» (marco de color con un panel central claro para el texto). El selector de color deberá incluir un interruptor para alternar entre ambos. Los grupos solo usan el color de su cabecera y marco.
- **RF-87 (Contraste y temas):** El color del texto sobre el color de la nota deberá elegirse automáticamente, claro u oscuro, para cumplir contraste AA (en un degradado, calculado sobre el extremo más desfavorable). El texto del panel claro será oscuro. El color elegido deberá verse igual en tema claro y oscuro.
- **RF-88 (Colores propios):** Los colores propios se deberán crear con el mismo creador del selector de página (uno o dos colores, con degradado) y guardarse en una sola lista compartida por páginas y notas, de hasta 64 colores. La persona deberá poder renombrar, editar y borrar un color de la lista, también desde las páginas; hacerlo no cambiará las notas, grupos ni páginas que ya usan ese color. La lista deberá viajar en el respaldo.
- **RF-89 (Modelo y migración):** El color de una nota o grupo deberá guardarse como valor de acento (un color hexadecimal o dos separados por `~`), y la nota tendrá además su estilo (`lleno` o `panel`). Las notas y grupos existentes deberán migrar a la versión viva de su color (amarillo, azul, verde, rosa, morado, naranja y gris) de la paleta Vivos, con estilo «Lleno». Un valor desconocido deberá caer en el gris predeterminado.
- **RF-90 (Dónde se aplica):** El color y el selector deberán funcionar en la nota rápida, al crear una nota, al convertir en nota y en las notas relacionadas que se muestran dentro de las páginas.
- **RF-91 (Filtro por color):** El filtro por color de la vista deberá ofrecer las muestras de los colores que están en uso en el tablero actual.
- **RF-92 (Selector compartido):** El selector de acento deberá vivir en `packages/shared` (lo usan dos módulos) y conservar su accesibilidad (roles, teclado, objetivos táctiles), con textos en `i18n` es-MX/en con paridad.
- **RF-93 (Verificación de contraste):** Una prueba automática deberá comprobar el contraste AA del texto sobre todos los colores de las tres paletas y en los dos estilos, y fallar si alguno deja el texto ilegible.

### Decisiones confirmadas y supuestos
- **Confirmado:** el estado colapsado de un grupo se guarda con el grupo y se conserva al recargar (RF-77).
- **Confirmado:** en la cuadrícula, cada grupo es una sección con su título, color y contador, y las notas sin grupo van aparte (RF-83).
- **Confirmado:** editar o borrar un color de la lista «Míos» no cambia las notas, grupos ni páginas que ya lo usan; conservan el color que tenían (RF-88).
- **Supuesto:** el mapeo de los 7 colores actuales a la paleta Vivos se propone en el plan y la persona lo aprueba viéndolo.
- **Supuesto:** la exportación a Markdown escribe el valor de color tal como se guarda.

### Fuera de alcance
- Grupos anidados y notas en varios grupos.
- Autoacomodo (rejilla o columna) dentro del grupo.

## §7 Opciones de página: colores propios

### Notas para comenzar
- **Código (`/ponytail`):** invocar `ponytail` antes de cada tarea y optimizar y refactorizar el código que se toque. Aquí: corregir la causa en el componente compartido, no con un parche en `AccentPicker`.
- **Auditoría con skills:** antes de tocar cada parte, invocar la skill del proyecto que la cubre y, al terminar, revisar el cambio contra ella: `vnote-ui`, `vnote-i18n` (si cambia algún texto), `vnote-platform` (el fallo se reportó en Windows) y `vnote-verify-desktop`.
- **Hooks:** deben dispararse los de `.claude/settings.json`. Editar el código con Edit/Write (los cambios hechos por terminal no pasan por `guardBaselines`, `check-file` ni `postEdit`) y no cerrar la tarea si `stopCheck` falla.
- **UI/UX:** se permiten cambios grandes si mejoran el uso y respetan el sentido visual de la app (`@vnote/shared/design`). Aquí: mejorar el creador de color completo si la corrección lo toca, igual en todos sus usos.
- **Validación:** una tarea solo se marca `[x]` con su prueba en verde, `bun run typecheck` y `bun run test` sin fallos y la evidencia en su ficha ODD. Aquí: prueba que falle antes del arreglo y comprobación en Windows.

### Diagnóstico
- **Síntoma:** en las opciones de la página, al crear un color propio (pestaña «Míos»), no se puede cambiar el color a seleccionar. Reportado en Windows; sin confirmar en Linux.
- **Lo visto en el código** (lectura sin ejecutar): `AccentPicker` (`packages/modules/src/content/pages/ui/options/`) crea el color con uno o dos `ColorInput` de `@vnote/shared/design`. Cada `ColorInput` abre un `Popover` en un portal, fuera del `Drawer` no modal de `PageOptionsMenu.tsx`. El estado del color (`c1`, `c2`) y la vista previa parecen correctos.
- **Causa confirmada (2026-12-27, T-098):**
  1. En `0.2.1-beta.0` (`11d099c`), `packages/shared/src/design/controls/Popover.tsx` usaba `z-[var(--z-menu)]` (`40`), quedando detrás de `Drawer.tsx` (`z-[var(--z-dialog)]` = `60`), por lo que el panel de color de `ColorInput` se abría oculto detrás de «Opciones de la página» (subido a `z-[calc(var(--z-dialog)+5)]` = `65` en `c8ae5bb`).
  2. Además, `Drawer.tsx`, `Dialog.tsx` y `Popover.tsx` no excluían `[data-pop]` ni `[data-radix-popper-content-wrapper]` en `onInteractOutside` (riesgo de cierre prematuro en WebView2 y en contenedores anidados/con `dirty`), y `ColorInput` (`controls.tsx`) rechazaba en silencio hex sin `#` o con espacios, conservaba texto inválido al cerrar y carecía de borde en blancos, tamaño táctil mínimo de 24 px y `Tooltip` del sistema.
  3. Verificado en web/Chrome real (`pageCustomColors.e2e.test.ts` y `colorInputInDrawer.test.tsx`); pendiente verificación en binario nativo Windows/Linux (T-103).

### Requisitos funcionales (EARS)
- **RF-94 (Cambiar el color):** Cuando la persona cree un color propio, el sistema deberá permitirle cambiar cada color (el primero y, con degradado, el segundo) desde los colores predefinidos o el campo hexadecimal, y reflejar el cambio al instante en la muestra y en la vista previa. «Guardar y usar» deberá guardar y aplicar el color elegido.
- **RF-95 (Panel dentro de las opciones):** Mientras el panel de color esté abierto, el sistema deberá mantener abiertas las opciones de la página y aceptar clic, escritura y teclado dentro del panel. Escape deberá cerrar solo el panel de color y devolver el foco a su muestra.
- **RF-96 (Alcance y plataformas):** La corrección deberá hacerse en el componente compartido donde esté la causa y funcionar igual en Windows, Linux y web, y en todos los lugares que usan `AccentPicker` (acento de página, color del icono de cabecera, etiquetas y espacios de trabajo).

### Fuera de alcance
- Renombrar, editar y borrar los colores guardados en «Míos»: está en RF-88 (§6).
- Colores predefinidos nuevos o una rueda de color.

## §8 Sincronización entre equipos sin conflictos falsos

Modifica RF-5.2 de la spec 007: la copia de conflicto deja de ser la respuesta normal cuando una página cambió en dos equipos. Decisiones tomadas en 12 preguntas de aclaración.

### Notas para comenzar
- **Código (`/ponytail`):** invocar `ponytail` antes de cada tarea y optimizar y refactorizar el código que se toque. Aquí: una sola fusión por `id` para todos los archivos y una sola fuente de conflictos pendientes. Nunca simplificar a costa de perder datos.
- **Auditoría con skills:** antes de tocar cada parte, invocar la skill del proyecto que la cubre y, al terminar, revisar el cambio contra ella: `vnote-feature`, `vnote-ui`, `vnote-i18n`, `vnote-platform` (cierre de ventana y almacenamiento) y `vnote-verify-desktop`.
- **Hooks:** deben dispararse los de `.claude/settings.json`. Editar el código con Edit/Write (los cambios hechos por terminal no pasan por `guardBaselines`, `check-file` ni `postEdit`) y no cerrar la tarea si `stopCheck` falla.
- **UI/UX:** se permiten cambios grandes si mejoran el uso y respetan el sentido visual de la app (`@vnote/shared/design`). Aquí: sustituir el aviso actual por la pantalla de comparación (RF-107).
- **Validación:** una tarea solo se marca `[x]` con su prueba en verde, `bun run typecheck` y `bun run test` sin fallos y la evidencia en su ficha ODD. Aquí: pruebas de dos equipos en ambos órdenes y comprobación real Windows ↔ Linux.

### Diagnóstico
- **Síntoma:** tras trabajar en Windows y volver a Linux con la misma cuenta, varias páginas aparecen con «Conflicto pendiente de revisión». Al pulsar «Revisar conflictos» no pasa nada.
- **Lo visto en el código** (`packages/modules/src/backup/` y `shell/ui/app/`, lectura sin ejecutar):
  - `computeThreeWayMerge` (`domain/syncMerge.ts`) compara cada página completa por hash. Si cambió en los dos lados, gana la de `updatedAt` más reciente y la otra se guarda como página «(conflicto - equipo, fecha)», aunque se hayan editado bloques distintos.
  - El archivo de la página incluye `updatedAt`, `position` y `favorite`: una diferencia solo en esos datos también crea una copia, en contra de RF-5.5 de la spec 007.
  - Del último punto común solo se guardan los hashes (`baseManifest`), no el contenido. Sin él no se puede saber qué bloque cambió en cada equipo.
  - En los demás archivos `.json` (por ejemplo `stickies.json`), si ambos lados cambiaron se compara la hora actual con la del respaldo remoto, así que en la práctica gana siempre lo local y lo del otro equipo se pierde sin aviso.
  - `isCanonicalSyncPath` (`application/appBackupService.ts`) no incluye `stickies.json`, así que en los flujos que lo usan las sticky notes del otro equipo podrían no llegar. Falta comprobarlo (T-110).
  - «Revisar conflictos» solo desplaza la vista hasta el aviso. Descartar el aviso no actualiza el estado del controlador, así que la insignia puede seguir en «Conflicto» sin nada a donde ir.
  - Se sincroniza 12 s después de dejar de escribir (máximo 60 s), al iniciar, al recuperar el foco o la conexión y por sondeo. No se encontró una sincronización al cerrar la app.
- **Causa confirmada (2026-12-28, T-105 / T-106):**
  1. `notifyingStore` en `workspaceManager.ts` marcaba el espacio como modificado incluso al escribir en tablas locales efímeras (`page_visits`, `page_snapshots`, `backup_runs`, `asset_text`, `quick_capture_draft`), generando re-subidas al solo abrir páginas.
  2. `computeThreeWayMerge` comparaba páginas enteras por hash y no persistía el contenido del último punto común (solo `baseManifest`), por lo que cualquier diferencia de metadatos (`updatedAt`, `position`, `favorite`) o de bloques distintos creaba una copia «(conflicto - …)».
  3. Las colecciones (`stickies.json`, `tags.json`, `reminders.json`, `asset-notes.json`) favorecían lo local al comparar `nowMs` contra `remoteManifest.updatedAt` y perdían datos remotos.
  4. `ConflictReviewDialog` no estaba conectado a `App.tsx`, y `useUnifiedBackup` mantenía estados locales separados del controlador, dejando la insignia en «Con conflictos» sin pantalla de revisión.
  5. `fromYjs` y la aplicación incremental ya preservan los `id` de bloque e idempotencia de bytes verificados por `syncFalseConflicts.repro.test.ts`.

### Requisitos funcionales (EARS)
**Traer y combinar**
- **RF-97 (Traer lo último):** Cuando una página solo haya cambiado en otro equipo, el sistema deberá aplicar esos cambios en este equipo sin crear conflicto, copia ni aviso.
- **RF-98 (Sin conflictos falsos):** Abrir o leer una página no deberá marcarla como modificada. Si las dos versiones solo difieren en metadatos (fecha, posición o favorito), el sistema deberá combinarlos sin crear conflicto.
- **RF-99 (Bloques distintos):** Cuando los dos equipos hayan cambiado bloques distintos de una página, el sistema deberá combinar ambos cambios sin preguntar, incluidos bloques agregados, movidos y anidados.
- **RF-100 (Mismo bloque):** Cuando los dos equipos hayan cambiado el mismo bloque, el sistema deberá conservar el de la versión más reciente de la página y guardar la otra según RF-103.
- **RF-101 (Borrar y editar):** Si un equipo borró un bloque y el otro lo editó, deberá ganar la edición.
- **RF-102 (Alcance):** La combinación deberá aplicarse a todo lo que se sincroniza: título, icono, portada y estilo (cada propiedad por separado); bases de datos (por fila y propiedad); sticky notes (por nota y grupo, con su posición); etiquetas y recordatorios. Un diagrama o dibujo contará como un solo bloque. Ningún cambio del otro equipo deberá perderse sin quedar recuperable.
- **RF-103 (Recuperar lo que perdió):** Antes de reemplazar contenido, el sistema deberá guardar la versión que perdió en «Versiones» de la página, con el equipo de origen y la fecha, y permitir restaurarla. No deberá crear páginas duplicadas.

**Cuándo se sincroniza**
- **RF-104 (Al cerrar):** Cuando la persona cierre la app con cambios sin subir, el sistema deberá guardarlos y sincronizarlos con un límite de unos segundos. Si no termina o no hay conexión, deberá cerrar igual y subirlos en el siguiente inicio. La sincronización continua se mantiene.
- **RF-105 (Al abrir):** Cuando se abra la app, el sistema deberá mostrar al instante lo local, traer lo nuevo en segundo plano y actualizar la página a la vista sin mover el cursor ni perder lo que se esté escribiendo.

**Revisar**
- **RF-106 (El botón funciona):** «Revisar conflictos» deberá abrir siempre la pantalla de revisión. La insignia y el botón solo deberán mostrarse mientras haya algo por revisar.
- **RF-107 (Comparación lado a lado):** La pantalla deberá mostrar las dos versiones en columnas con el nombre del equipo y la fecha, resaltar las diferencias (no solo con color) y ofrecer «Usar esta», «Usar la otra» y «Conservar ambas». En pantallas estrechas, las versiones deberán apilarse o alternarse.
- **RF-108 (Qué llega a revisión):** Solo deberán llegar a revisión las copias de conflicto ya existentes y los casos que no se puedan combinar con seguridad.
- **RF-109 (Resolver en todos):** Cuando un conflicto se resuelva en un equipo, el aviso deberá desaparecer en los demás al sincronizar.
- **RF-110 (Copias existentes):** El sistema deberá mandar a la papelera las copias «(conflicto - …)» con el mismo contenido que su original y dejar las distintas en la pantalla de revisión. No deberá borrar ninguna de forma definitiva.

**Calidad**
- **RF-111 (Seguridad y plataformas):** La combinación deberá dar el mismo resultado en ambos equipos, sin importar cuál sincronice primero, y no deberá repetir conflictos en ciclos siguientes. Deberá funcionar igual en Windows, Linux y web, y con todos los destinos. Las interfaces usarán `@vnote/shared/design`, con teclado, roles accesibles y textos es-MX/en con paridad.

### Decisiones confirmadas y supuestos
- **Confirmado:** gana lo más reciente en el mismo bloque (RF-100), gana la edición sobre el borrado (RF-101) y la versión que pierde va a «Versiones» (RF-103).
- **Confirmado:** subida continua y al cerrar (RF-104); mostrar lo local y actualizar (RF-105); comparación lado a lado (RF-107); resolver en todos los equipos (RF-109); limpiar las copias iguales (RF-110).
- **Supuesto:** «traerse todos los datos del último punto» se interpreta como RF-97 más RF-99: llega todo lo del otro equipo y, si aquí también hubo cambios, se suman.
- **Supuesto:** los bloques no tienen fecha propia, así que «más reciente» usa la fecha de la página. Un reloj mal ajustado puede elegir la otra versión, que sigue recuperable.
- **Supuesto:** la primera sincronización tras actualizar no tendrá el contenido del último punto común. En ese caso se conservan los bloques de ambos lados; puede reaparecer un bloque borrado, pero no se pierde texto.

### Fuera de alcance
- Edición simultánea en tiempo real.
- Mezclar texto dentro de un mismo bloque o trazos de un mismo diagrama.
- Cambiar de destinos o de proveedor de respaldo.
