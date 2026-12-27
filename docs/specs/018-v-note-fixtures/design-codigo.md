# Diseño §4 — Bloque de código (RF-37 a RF-60)

Propuesta de interfaz. Motor de la vista completa: `EditorView` de ProseMirror con un nodo `codeBlock` por fragmento (T-051).

## 1. Lo que hay hoy

Medido en la app web compilada desde la copia de trabajo (Chrome, 25-dic-2026).

| # | Gravedad | Hallazgo | Archivo |
|---|---|---|---|
| 1 | Alta | Con un tema de código oscuro y la app en claro, la cabecera y la salida no se leen: «Copiar» 1,29:1, nombre del archivo 1,16:1, salida 1,10:1, flecha 2,63:1 (Dracula). Mezclan fondo del tema de código con texto de la app, y al revés. | `code/code.css` (reglas `[data-code-bar]`, `[data-code-block]`), `RunOutput.tsx` |
| 2 | Alta | Al ejecutar desde el menú con teclado, el foco se pierde (queda en `body`): «Ejecutar» se desmonta y lo reemplaza «Detener». | `CodeBlock.tsx` |
| 3 | Alta | Seis controles y dos barras por fragmento. El tema, que es global, se repite en cada bloque. | `CodeBlock.tsx` |
| 4 | Media | El código se ve en Inter, no en JetBrains Mono. La regla `.page-scope .bn-block-content *:not(…)` gana a la clase `--font-mono`. | `editor/page/ui/pageStyle.css:13` |
| 5 | Media | El borde lateral de acento del archivo sale gris: `[data-code-block] { border-color }` lo pisa. | `code/code.css` |
| 6 | Media | Los desplegables `sm` miden 21 px de alto; el mínimo es 24. Dentro de la página los controles salen un 12 % más pequeños que su clase (`h-6` → 21, `h-7` → 25). | `controls/ChoiceMenu.tsx`, `CodeBlock.tsx` |
| 7 | Media | `Popover` (capa 40) y `Tooltip` (50) quedan debajo de un diálogo (60). También la lista de autocompletado. | `controls/Popover.tsx`, `controls/Tooltip.tsx`, `code/code.css` |
| 8 | Baja | «Automático» (tema) está escrito a mano en español y sale igual en inglés. | `code/codeTheme.ts` |

**RF-37:** en Chrome el menú de flecha **sí abre y ejecuta** con clic real. El fallo no se reprodujo ahí; falta probarlo en el escritorio (WebKitGTK y WebView2) antes de fijar la causa. Si falla, el primer sospechoso es que `Menu` es modal (atrapa el foco y desactiva el puntero en el resto de la página) y `ChoiceMenu`, que funciona dentro del editor, usa `modal={false}`. En ese caso, `modal` sería una opción de `Menu` que pide el bloque de código, sin cambiar el valor por defecto de los demás menús.

## 2. Reglas comunes

- **El marco usa colores de la app; solo el código usa el tema de código.** Cabecera, salida, pestañas, barras y estado: `--c-raised` / `--c-card` / `--c-text`. Zona de código y margen: `--code-*`. Corrige el hallazgo 1 en los dos sitios y quita la regla de `[data-code-bar]`. `--code-bar` pasa a ser el fondo de la línea actual.
- **Controles dentro de la zona de código** (separadores, plegado): `code.css` les redefine `--c-text: var(--code-fg)`, `--c-text-muted: var(--code-muted)` y `--c-raised: var(--code-bar)`. Así `IconButton` y `Menu` se leen con cualquier tema.
- **Fuente:** en `code.css`, `.page-scope .bn-block-content [data-code-block] :is([data-code-content], [data-code-gutter], [data-run-output] pre) { font-family: var(--font-mono); }`.
- **Borde lateral del archivo:** 4 px `--c-accent`. La regla de `border-color` no debe tocar el lado izquierdo cuando hay `data-code-file`.
- **Movimiento:** solo `data-fade-in` (existente, `--motion-base`) y `data-pop`. Colapsar, plegar y cambiar de pestaña no se animan. `prefers-reduced-motion` ya está cubierto en `tokens.css`; no se añade CSS.
- **Un solo componente para nombrar:** `FileNameField` (módulo, `ui/code/`), usado en la cabecera y en la vista.

### Cambios mínimos en `@vnote/shared/design`

| Cambio | Por qué no basta lo que hay |
|---|---|
| **`FullScreenDialog`** `{ open, onOpenChange, title, children, onEscapeKeyDown?, returnFocusTo? }` sobre Radix Dialog: `fixed inset-0`, `z-[var(--z-dialog)]`, `bg-[var(--c-canvas)]`, título `sr-only`, `data-fade-in`, `registerModal`, devolución del foco a quien abrió, y `onKeyDown` con `stopPropagation` para que no actúen los atajos globales. Sin velo. | `Dialog` está centrado, con relleno y transformación (rompería los `fixed` de dentro). `Lightbox` y `CanvasFrame` ya resuelven esto cada uno por su cuenta: es la tercera necesidad. |
| **`MenuItem`**: `hint?` (texto a la derecha, `--c-text-muted`, `--text-note-size`), `checked?` (`menuitemradio` con marca), `disabled?`. **`Menu`** acepta `"separator"`, como ya hace `ContextMenu`. Usar el índice en la `key`, no la etiqueta: un archivo puede llamarse «Independiente». `ContextMenu` comparte el tipo y debe pintar los campos nuevos. | RF-39 pide nombre, lenguaje y fragmentos por fila. |
| **`Tabs`**: `changed?: string` por pestaña (punto de 6 px `--c-accent` y el texto en `sr-only`) y `onEdit?(value)` (doble clic y F2). | RF-50 y RF-59. |
| **`Popover` y `Tooltip`**: `z-[calc(var(--z-dialog)+5)]` y `+8`: sobre los diálogos, bajo `Menu` (+10) y bajo los avisos, como hasta ahora. | Hallazgo 7. |

Los cuatro van al catálogo y a `componentes.md` (`build-skill.ts`). Sin íconos nuevos, sin `.css` nuevos y sin líneas base que crezcan. Lo que hay que estilar del editor va en `code.css`, que ya existe.

## 3. Cabecera del bloque en la página

### 3.1 Disposición

Una sola fila, `min-h-9 px-2 py-1 gap-1`, `bg-[var(--c-raised)]`, `contentEditable={false}`.

```
Con archivo
┃ ⌄  main.py · 2/3 ⌄   Python ⌄                  Ejecutar|⌄   ⤢  ⧉  ⋯
┃ 12  def suma(a, b):

Independiente
│ ⌄  Independiente ⌄   Python ⌄                    Ejecutar   ⤢  ⧉  ⋯

Colapsado
┃ ›  main.py · 2/3 ⌄   Python ⌄   14 líneas      Ejecutar|⌄   ⤢  ⧉  ⋯

Oculto
┃ main.py · 2/3 · oculto                                      Mostrar
```

| Pieza | Componente | Detalle |
|---|---|---|
| Colapsar | `IconButton` `collapse` / `expand` | `aria-expanded`. |
| Etiqueta | `<span data-code-part>` | `main.py · 2/3` o «Independiente». Doble clic abre la vista completa. `truncate`, `aria-label` = `codeFile.labelAria`. |
| Menú de archivos | `Menu` con `icon="collapse"`, pegado a la etiqueta | Se leen como un solo control, pero el doble clic no abre y cierra el menú. |
| Lenguaje | `Dropdown size="sm"` + `className="!h-7"` | Bloqueado del segundo fragmento en adelante, como hoy. |
| Ejecutar con archivo | `SplitButton` `variant="secondary"` | Clic: archivo completo. Flecha: «Ejecutar este fragmento», «Ejecutar archivo completo», «Descargar archivo». |
| Ejecutar independiente | `Button size="sm" variant="secondary"` | Secundario: no puede haber un botón primario por cada bloque de la página. |
| Vista completa | `IconButton` `fullscreen` | Es la vía de teclado del doble clic. |
| Copiar | `IconButton` `copy` | 1,5 s con ícono `check` y nombre «Copiado», más un `role="status"` en `sr-only`. |
| Explicar | `ExplainCodeButton` tal cual | Solo existe con asistente configurado. |
| Más | `Menu` | Renombrar archivo…, Ocultar fragmento (los dos solo con archivo), separador, Ajustes del código… |

Los `IconButton` llevan `className="!h-7 !w-7"` (como `SplitButton`; unos 25 px reales dentro de la página, sobre el mínimo de 24).

**Fuera de la cabecera:** el selector de tema. «Ajustes del código…» abre la vista completa con sus ajustes ya desplegados. Desaparecen la segunda barra, el `datalist` y el desplegable «Independiente / Parte de un archivo».

### 3.2 Menú de archivos (RF-39)

```
✓ Independiente
──────────────────────────────
  main.py      Python · 3 fragmentos
  util.js      JavaScript · 1 fragmento
──────────────────────────────
  Nuevo archivo…
```

- Las filas de archivo son `checked` true/false; `hint` = lenguaje y número de fragmentos. Sin archivos en la página, solo «Independiente» y «Nuevo archivo…».
- Elegir un archivo llama a `setFile` (ya adopta su lenguaje, RF-41). Si el bloque queda como primer fragmento, su lenguaje sí se puede cambiar: es el que manda.

### 3.3 `FileNameField` (RF-40, RF-59)

- `Input inline` en el lugar de la etiqueta, con `aria-label` «Nombre del archivo» y marcador `main.py`. Al renombrar, el nombre llega escrito y seleccionado.
- **Enter** confirma. **Esc** cancela y devuelve el foco al menú. **Perder el foco** confirma si el nombre vale y cancela si no.
- **Error** (solo al pulsar Enter): `aria-invalid`, borde `--c-danger` y, debajo de la fila, `<p role="alert">` en `--text-note-size` y `--c-danger`, unido con `aria-describedby`. El foco se queda en el campo.
- Validación en dominio puro: `fileNameError(name, names, current?) → "empty" | "duplicate" | null`. Compara sin espacios en los extremos y sin distinguir mayúsculas (en Windows `Main.py` y `main.py` son el mismo archivo).
- Un archivo nuevo toma el lenguaje de su extensión con `findLanguage("py")`, que ya acepta los alias. Sin extensión conocida, conserva el del bloque.

### 3.4 Estados

| Estado | Qué se ve |
|---|---|
| Ejecutando o cargando | El grupo Ejecutar se cambia por `role="status"` «Ejecutando…» y `Button ghost sm` «Detener». Si el foco estaba en el grupo, pasa a «Detener» y al terminar vuelve a «Ejecutar» (hallazgo 2). |
| Terminado | `RunOutput` bajo el código y «Ejecución terminada en 12 ms» en el `role="status"`. |
| Sin intérprete | Sin botón Ejecutar. Con archivo, «Descargar archivo» pasa al menú Más. |
| Colapsado | `useState` local. El cuerpo se oculta con `hidden`, no se desmonta (`contentRef` debe seguir vivo). Muestra el número de líneas. La salida también se oculta. |
| Oculto | Prop `hidden`. Fila de 32 px, borde discontinuo `--c-border`, texto `--c-text-muted`, `Button ghost sm` «Mostrar». La etiqueta también abre la vista con doble clic. |
| Página bloqueada | Lenguaje como texto. Sin menú de archivos, renombrar ni ocultar. Siguen colapsar, ejecutar, copiar, vista completa y descargar. En un fragmento oculto, «Mostrar» lo enseña solo en pantalla y no lo guarda. |
| Estrecho | `flex-wrap`: el grupo derecho baja a una segunda fila completo. La etiqueta se recorta y las acciones no. |

**Cursor en código no visible.** Si la selección entra en un bloque colapsado, se expande. En uno oculto, salta al bloque siguiente en el sentido del movimiento. Sin esto, la persona escribiría en código que no ve.

## 4. Vista de archivo completo

### 4.1 Disposición

```
┌──────────────────────────────────────────────────────────────────────┐
│ main.py ●  util.js  +            Ejecutar   Buscar   ⚙   ⋯   │  ✕    │ 44 px
├──────────────────────────────────────────────────────────────────────┤
│ ⚠ La página cambió…            Recargar   Conservar mis cambios      │ si aplica
│ Buscar [      ] 3 de 12  Anterior Siguiente  □ Mayúsculas         ✕  │ si aplica
├──────────────────────────────────────────────────────────────────────┤
│┃ ⠿ fragmento 1/3  ⋯ ─────────────────────────────────────────────    │
││   1 ⌄ def suma(a, b):                                               │
││   2       return a + b                                              │
│┃ ⠿ fragmento 2/3 · oculto en la página  ⋯ ───────────────────────    │
││   3   print(suma(2, 3))                                             │ flex-1
├──────────────────────────────────────────────────────────────────────┤
│ Salida                                                               │ máx. 40 %
├──────────────────────────────────────────────────────────────────────┤
│ Python ⌄   Línea 3, columna 7   Espacios: 4   Fragmento 2/3          │ 28 px
└──────────────────────────────────────────────────────────────────────┘
```

`FullScreenDialog` con columna `flex` (`min-h-0`). El desplazamiento es solo del código y de la salida. La zona de código lleva `data-code-block` para heredar tema y resaltado.

**Al abrir:** foco en el editor, cursor al inicio del fragmento desde el que se abrió y ese fragmento a la vista. **Al cerrar:** foco al botón que la abrió; si ese bloque ya no existe (se unió), al editor de la página (`returnFocusTo`). También hace falta al abrir desde el menú «Más»: su fila desaparece al cerrarse.

### 4.2 Pestañas (RF-50, RF-59)

- `Tabs` con un archivo por pestaña. Si se abrió desde un bloque independiente, este va primero como «Independiente»; los demás independientes no salen.
- `changed` cuando el texto de la vista difiere del de la página. Un `EditorState` por archivo: cambiar de pestaña no pierde cambios, cursor ni historial.
- «+» es un `IconButton` `create`. Se cambia por `FileNameField`, igual que al renombrar (doble clic en la pestaña, F2 o menú Más). El campo sale siempre en el mismo sitio, sin meter un campo dentro de una pestaña.
- El archivo nuevo nace con un fragmento vacío y queda activo. Su bloque se crea al cerrar, en el mismo paso deshacible.

### 4.3 Margen, plegado y línea actual (RF-46, RF-50)

- Números continuos, a la derecha, `--code-muted`, `select-none`, `aria-hidden`. No entran al copiar.
- Recomendado: un widget de ProseMirror por línea, en posición absoluta. Se alinea solo con el ajuste de línea activo. Si el cursor da problemas en WebKit, usar una columna aparte medida con `coordsAtPos`.
- **Plegar:** por sangría, sirve para todos los lenguajes. Una línea se pliega si la siguiente no vacía tiene más sangría, y nunca cruza de fragmento. `IconButton` de 24 px, visible al pasar el cursor, en la línea actual y si está plegada. Al final de la línea plegada, `PlainButton` «⋯ 5 líneas» que la abre. Buscar, ir a línea o el cursor dentro de lo plegado lo abren.
- **Línea actual:** fondo `--code-bar` y número en `--code-fg`; solo sin selección.

### 4.4 Separador de fragmento (RF-48, RF-49)

- Fila de 28 px no editable, `role="group"` con nombre «Fragmento 2 de 3». Asa, texto `--text-note-size` en `--code-muted`, `Menu`, línea fina hasta el borde y lateral de 4 px `--c-accent`. Con un solo fragmento no se pinta.
- **Asa:** `IconButton` `drag`. Arrastre por punteros; línea de 2 px `--code-fg` en el destino y fragmento arrastrado al 50 %. Con foco, ↑ y ↓ mueven el fragmento. Esc cancela el arrastre.
- **Menú:** Dividir en el cursor (desactivado si el cursor está en otro fragmento), Unir con el anterior, Unir con el siguiente, Subir fragmento, Bajar fragmento. Se desactiva lo que no aplica.
- **Límites:** Retroceso al inicio y Supr al final no hacen nada, y la barra de estado explica por qué (`role="status"`). Borrar una selección que cruza fragmentos vacía el texto y conserva los bloques (RF-58).
- Cada acción es una transacción deshacible y se anuncia: «Fragmento 2 movido a la posición 1 de 3».
- Con los límites ocultos no se pinta nada, pero los atajos, el menú Más y «Fragmento 2/3» siguen ahí.

### 4.5 Barra superior

| Pieza | Componente |
|---|---|
| Ejecutar | `Button size="sm" variant="primary"`, la única primaria de la vista. Ejecuta el archivo activo con el texto de la vista. Al ejecutar, igual que en 3.4. |
| Buscar | `IconButton` `search`, `aria-pressed` |
| Ajustes | `Popover` con `IconButton` `settings` |
| Más | `Menu` con los atajos en `hint`: Dividir fragmento aquí, Unir con el anterior, Subir fragmento, Bajar fragmento · Comentar línea, Plegar o desplegar, Ir a la línea… · Renombrar archivo…, Descargar archivo |
| Cerrar | `IconButton` `close`, separado por una línea |

El menú Más es también la lista de atajos; no hace falta otra ayuda.

### 4.6 Buscar, reemplazar e ir a línea (RF-50)

Una sola fila bajo la barra, con estado `null | "find" | "replace" | "line"`. `role="search"`, `data-fade-in`, `bg-[var(--c-card)]`.

- **Buscar:** `Input inline`, contador en `role="status"`, `Button ghost sm` Anterior y Siguiente, `Checkbox` «Mayúsculas». El texto seleccionado llega escrito. Enter y Shift+Enter recorren. Coincidencias con fondo `color-mix(in srgb, var(--code-fg) 20%, transparent)` y la actual con contorno de 1 px `--code-fg`: colores del tema de código, para que se lean en todos.
- **Mayúsculas** es la única opción: sin ella, «Reemplazar todo» cambiaría `Nodo` y `nodo` a la vez.
- **Reemplazar:** segundo `Input`, «Reemplazar» y «Reemplazar todo». Todo es una sola transacción. Un `Button ghost sm` «Reemplazar» la abre desde Buscar.
- **Ir a línea:** `Input type="number"` y «de 120». Enter va y cierra; un número fuera de rango va al extremo.
- **Sin resultados:** «Sin coincidencias» y los botones desactivados.

### 4.7 Barra de estado

`role="group"` «Estado del editor», 28 px, `--text-note-size`, `bg-[var(--c-raised)]`, sin saltos de línea y con desplazamiento horizontal si no cabe.

- **Lenguaje:** `Dropdown size="sm"` para todo el archivo. Un archivo nuevo sin extensión lo necesita.
- **Línea y columna:** `Button ghost sm` que abre Ir a línea. No es región viva: anunciaría cada tecla.
- Sangría y fragmento actual, como texto. A la derecha, los mensajes breves (`role="status"`).

### 4.8 Salida (RF-52)

`RunOutput` dentro de `role="region"` «Salida», `max-h-[40%] overflow-auto`, `tabIndex={0}`. «Limpiar» la cierra. No se ajusta de alto.

### 4.9 Ajustes (RF-54)

| Ajuste | Componente | Valores (por defecto) |
|---|---|---|
| Tema | `Dropdown` | Los 10 actuales |
| Tamaño de letra | `Dropdown` | 12, **13**, 14, 16, 18, 20 px |
| Ajustar líneas largas | `Switch` | **no** |
| Sangría | `Segmented` | **Espacios**, Tabulador |
| Tamaño de sangría | `Segmented` | **2**, 4, 8 |
| Mostrar límites | `Switch` | **sí** |

- Nota al pie: «El tema cambia todos los bloques de código. Lo demás solo afecta a esta vista.»
- Se guarda en `localStorage`, clave `vnote:codeEditor` (JSON validado al leer), con el patrón de `codeTheme.ts`. El tamaño se aplica como `--code-size` en línea. `pairs.ts` tiene la sangría fija en dos espacios: debe recibirla.

### 4.10 Cambios externos (RF-60)

`InlineAlert tone="warning"` con dos `Button size="sm"` en `children`, sin robar el foco.

- **Recargar** trae el texto de la página como una transacción: Ctrl+Z recupera lo que tenía la persona.
- **Conservar mis cambios** cierra el aviso; vuelve a salir si la página cambia otra vez.
- **Al cerrar solo se escriben los fragmentos que la persona cambió en la vista.** Así, cerrar sin contestar no pisa lo que cambió en otro lugar.

### 4.11 Solo lectura

Página bloqueada: `Chip` «Solo lectura» con ícono `lock` y `aria-readonly`. Editor con `editable: false` y `tabIndex=0`. No están «+», renombrar, reemplazar, el menú del separador ni el asa. Siguen buscar, ir a línea, plegar, ejecutar, ajustes y descargar.

## 5. Teclado de la vista

`Mod` = Ctrl, o Cmd en macOS. Leer con `comboFromEvent` y mostrar con `formatCombo` (`@vnote/modules/settings`).

| Atajo | Acción |
|---|---|
| Mod+F · Mod+H · Mod+G | Buscar · reemplazar · ir a línea |
| Mod+Z · Mod+Shift+Z · Mod+Y | Deshacer · rehacer |
| Mod+/ | Comentar. Aceptar `key === "/"` con o sin Shift: en teclado español es Shift+7. |
| Alt+↑ · Alt+↓ | Mover líneas, sin salir del fragmento |
| Tab · Shift+Tab | Sangría |
| Mod+Alt+P | Plegar o desplegar (`code === "KeyP"`) |
| Mod+Shift+Enter | Dividir en el cursor |
| Mod+Shift+Retroceso | Unir con el anterior |
| Alt+Shift+↑ · Alt+Shift+↓ | Subir · bajar fragmento |
| F6 · Shift+F6 | Pasar entre barra, editor, salida y estado |
| F2 en una pestaña | Renombrar |

- **F6 es obligatorio:** Tab escribe sangría, así que sin F6 el foco quedaría atrapado en el editor. Se anuncia en su `aria-describedby`.
- En macOS, el sistema usa Cmd+H para ocultar la app. Ahí se reemplaza con el botón de la barra de búsqueda.
- Plegar no usa Ctrl+Shift+[ porque en teclado español el corchete pide AltGr.

### Qué hace Esc

Cierra **solo lo de más arriba**, en este orden:

1. Menú o emergente abierto (lo resuelve Radix).
2. Texto en composición (IME): no se toca.
3. Lista de autocompletado.
4. Campo de nombre: cancela.
5. Arrastre en curso: cancela.
6. Buscar o ir a línea: cierra y vuelve al editor, sobre la coincidencia.
7. La vista: aplica los cambios y cierra.

**Todo en `onEscapeKeyDown` de `FullScreenDialog`.** Radix escucha Esc en captura, antes que ProseMirror: si cada pieza lo atiende por su cuenta, el primer Esc cierra la vista con la lista abierta. En los pasos 2 a 6 se llama a `preventDefault()` y ahí mismo se cierra la pieza. `codeExtension` debe exponer `closeCompletions(): boolean`.

La lista de autocompletado se cuelga hoy de `document.body`. En la vista debe ir dentro del diálogo (`view.dom.closest("[role=dialog]") ?? document.body`): fuera no recibe clics y pulsarla cuenta como clic exterior.

## 6. Lector de pantalla

| Zona | Rol y nombre |
|---|---|
| Vista | `dialog`, «Archivo completo: main.py» |
| Barra superior | `toolbar`, «Herramientas del archivo» |
| Pestañas | `tablist`, «Archivos de la página»; pestaña «main.py, con cambios» |
| Editor | `textbox` `aria-multiline`, «Código de main.py», descrito por `codeView.editorHelp` |
| Autocompletado | `listbox`, ya existe. Falta `aria-activedescendant` en el editor e `id` en cada opción |
| Separador | `group`, «Fragmento 2 de 3» |
| Búsqueda · salida · estado | `search` · `region` · `group` |

## 7. Textos

En `editor.*` de `editor/editing/i18n/{es-MX,en}.ts`. **Se quitan** `codeFile.inFile` y `codeFile.part`. **Se conservan** `codeLanguage`, `codeTheme`, `codeText`, `copyCode`, `copied`, `run.*` y, de `codeFile`, `standalone`, `name`, `runFile`, `runFragment`, `runMenu` y `download`.

| Clave | es-MX | en |
|---|---|---|
| `codeThemeAuto` | Automático | Automatic |
| `run.finished` | Ejecución terminada en {{ms}} ms | Run finished in {{ms}} ms |
| `codeFile.menu` | Archivo del bloque: {{name}} | Block file: {{name}} |
| `codeFile.newFile` | Nuevo archivo… | New file… |
| `codeFile.rename` | Renombrar archivo… | Rename file… |
| `codeFile.namePlaceholder` | main.py | main.py |
| `codeFile.nameEmpty` | Escribe un nombre para el archivo. | Enter a name for the file. |
| `codeFile.nameDuplicate` | Ya hay un archivo llamado «{{name}}» en esta página. | This page already has a file named “{{name}}”. |
| `codeFile.fragments_one` | {{count}} fragmento | {{count}} fragment |
| `codeFile.fragments_other` | {{count}} fragmentos | {{count}} fragments |
| `codeFile.lines_one` | {{count}} línea | {{count}} line |
| `codeFile.lines_other` | {{count}} líneas | {{count}} lines |
| `codeFile.label` | {{name}} · {{n}}/{{total}} | {{name}} · {{n}}/{{total}} |
| `codeFile.labelAria` | {{name}}, fragmento {{n}} de {{total}} | {{name}}, fragment {{n}} of {{total}} |
| `codeFile.hiddenLabel` | {{label}} · oculto | {{label}} · hidden |
| `codeFile.open` | Abrir archivo completo | Open full file |
| `codeFile.collapse` | Colapsar código | Collapse code |
| `codeFile.expand` | Expandir código | Expand code |
| `codeFile.hide` | Ocultar fragmento | Hide fragment |
| `codeFile.show` | Mostrar | Show |
| `codeFile.showAria` | Mostrar {{label}} | Show {{label}} |
| `codeFile.more` | Más opciones del código | More code options |
| `codeFile.settings` | Ajustes del código… | Code settings… |
| `codeView.title` | Archivo completo: {{name}} | Full file: {{name}} |
| `codeView.toolbar` | Herramientas del archivo | File tools |
| `codeView.tabs` | Archivos de la página | Page files |
| `codeView.changed` | con cambios | changed |
| `codeView.newFile` | Nuevo archivo | New file |
| `codeView.close` | Cerrar y aplicar los cambios | Close and apply changes |
| `codeView.closeReadOnly` | Cerrar | Close |
| `codeView.readOnly` | Solo lectura | Read only |
| `codeView.editor` | Código de {{name}} | Code of {{name}} |
| `codeView.editorHelp` | Tab agrega sangría. Pulsa F6 para salir del editor y Esc para cerrar. | Tab indents. Press F6 to leave the editor and Esc to close. |
| `codeView.fragment` | fragmento {{n}}/{{total}} | fragment {{n}}/{{total}} |
| `codeView.fragmentAria` | Fragmento {{n}} de {{total}} | Fragment {{n}} of {{total}} |
| `codeView.fragmentHidden` | oculto en la página | hidden on the page |
| `codeView.fragmentMenu` | Acciones del fragmento {{n}} | Fragment {{n}} actions |
| `codeView.drag` | Mover fragmento {{n}} | Move fragment {{n}} |
| `codeView.dragHelp` | Arrastra o usa las flechas arriba y abajo. | Drag, or use the up and down arrow keys. |
| `codeView.split` | Dividir en el cursor | Split at cursor |
| `codeView.joinPrevious` | Unir con el anterior | Join with previous |
| `codeView.joinNext` | Unir con el siguiente | Join with next |
| `codeView.moveUp` | Subir fragmento | Move fragment up |
| `codeView.moveDown` | Bajar fragmento | Move fragment down |
| `codeView.splitDone` | Fragmento dividido. Ahora hay {{total}}. | Fragment split. There are now {{total}}. |
| `codeView.joinDone` | Fragmentos unidos. Ahora hay {{total}}. | Fragments joined. There are now {{total}}. |
| `codeView.moveDone` | Fragmento {{n}} movido a la posición {{to}} de {{total}} | Fragment {{n}} moved to position {{to}} of {{total}} |
| `codeView.boundary` | Los fragmentos no se unen al borrar. Usa «Unir con el anterior». | Deleting does not join fragments. Use “Join with previous”. |
| `codeView.comment` | Comentar línea | Comment line |
| `codeView.noComment` | Este lenguaje no tiene comentarios. | This language has no comments. |
| `codeView.fold` | Plegar o desplegar | Fold or unfold |
| `codeView.foldLine` | Plegar desde la línea {{line}} | Fold from line {{line}} |
| `codeView.unfoldLine` | Desplegar desde la línea {{line}} | Unfold from line {{line}} |
| `codeView.more` | Más opciones del archivo | More file options |
| `codeView.find` | Buscar | Find |
| `codeView.findLabel` | Buscar en el archivo | Find in file |
| `codeView.replace` | Reemplazar | Replace |
| `codeView.replaceLabel` | Reemplazar con | Replace with |
| `codeView.replaceAll` | Reemplazar todo | Replace all |
| `codeView.replaced_one` | Se reemplazó {{count}} coincidencia. | Replaced {{count}} match. |
| `codeView.replaced_other` | Se reemplazaron {{count}} coincidencias. | Replaced {{count}} matches. |
| `codeView.matches` | {{n}} de {{total}} | {{n}} of {{total}} |
| `codeView.noMatches` | Sin coincidencias | No matches |
| `codeView.previous` | Anterior | Previous |
| `codeView.next` | Siguiente | Next |
| `codeView.matchCase` | Mayúsculas | Match case |
| `codeView.matchCaseAria` | Distinguir mayúsculas y minúsculas | Match case |
| `codeView.closeBar` | Cerrar la barra | Close bar |
| `codeView.goToLine` | Ir a la línea… | Go to line… |
| `codeView.lineNumber` | Número de línea | Line number |
| `codeView.ofLines` | de {{total}} | of {{total}} |
| `codeView.status` | Estado del editor | Editor status |
| `codeView.position` | Línea {{line}}, columna {{column}} | Line {{line}}, column {{column}} |
| `codeView.spaces` | Espacios: {{size}} | Spaces: {{size}} |
| `codeView.tabSize` | Tabulador: {{size}} | Tab size: {{size}} |
| `codeView.currentFragment` | Fragmento {{n}}/{{total}} | Fragment {{n}}/{{total}} |
| `codeView.output` | Salida | Output |
| `codeView.settings` | Ajustes del editor | Editor settings |
| `codeView.fontSize` | Tamaño de letra | Font size |
| `codeView.wrap` | Ajustar líneas largas | Wrap long lines |
| `codeView.indent` | Sangría | Indentation |
| `codeView.indentSpaces` | Espacios | Spaces |
| `codeView.indentTab` | Tabulador | Tab |
| `codeView.indentSize` | Tamaño de sangría | Indent size |
| `codeView.showBoundaries` | Mostrar límites entre fragmentos | Show fragment boundaries |
| `codeView.settingsNote` | El tema cambia todos los bloques de código. Lo demás solo afecta a esta vista. | The theme changes every code block. The rest only affects this view. |
| `codeView.externalTitle` | La página cambió mientras editabas | The page changed while you were editing |
| `codeView.externalBody` | «Recargar» trae la versión de la página; puedes deshacerlo. | “Reload” brings in the page version; you can undo it. |
| `codeView.reload` | Recargar | Reload |
| `codeView.keepMine` | Conservar mis cambios | Keep my changes |

`Checkbox` solo usa `ariaLabel` cuando no hay `label`: la casilla va sin `label`, con `matchCaseAria`, y «Mayúsculas» como texto al lado con `aria-hidden`.

## 8. Orden de construcción y pruebas que cambian

1. `@vnote/shared/design` (sección 2) y catálogo. **Construido.**
2. Cabecera: colores, fuente, borde, menú de archivos, `FileNameField`, colapsar y ocultar.
3. Vista: diálogo, pestañas, editor con separadores, Esc y aplicar al cerrar.
4. Buscar, plegar, ajustes, salida y aviso de cambios externos.

- **Selectores que desaparecen:** `data-code-mode`, `data-code-file-name`, `data-code-filebar`, `data-code-theme-select` y `data-run-code`. En e2e los usan `codeFileWeb` (`code-mode` ×4, `run-code` ×1), `codeRunCsp` (`run-code` ×2) y `study.native` (`run-code` ×1): pasar a rol y nombre. `CodeBlock.test.tsx` busca «2/2» como texto suelto y debe buscar la etiqueta completa.
- **Pruebas nuevas de interfaz:** contraste de la cabecera y la salida con Dracula en la app clara (≥ 4,5:1), foco tras ejecutar, cada paso de Esc con el autocompletado y la búsqueda abiertos, y F6.

## 9. Fuera

Minimapa, varios cursores, paleta de comandos, expresiones regulares en la búsqueda, alto ajustable de la salida, ejecutar un solo fragmento desde la vista y tamaño de letra para los bloques de la página.
