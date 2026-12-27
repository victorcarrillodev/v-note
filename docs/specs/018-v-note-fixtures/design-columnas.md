# Diseño §5 — Columnas (RF-61 a RF-71)

Propuesta de interfaz. Tirador, barra y proporciones funcionan como un solo conjunto que aparece al trabajar en la fila y desaparece al escribir.

## 1. Lo que hay hoy

Medido en la app web compilada desde la copia de trabajo (Chrome, 26-dic-2026).

| # | Gravedad | Hallazgo | Archivo |
|---|---|---|---|
| 1 | Alta | El ancho no se puede cambiar: reparto fijo y ningún control. Tampoco se puede agregar, quitar ni mover una columna. | `layoutBlocks.tsx`, `editor.css` |
| 2 | Alta | El asa de la columna 2 tapa el texto de la columna 1. Mide 42 px y el espacio es de 16: el «+» cae 26 px dentro de la columna vecina. También taparía por completo un tirador puesto ahí. | `editor.css` (`.vn-columns { gap }`) |
| 3 | Media | Nada indica que hay una fila de columnas: no hay separación visible ni al pasar el cursor. | `editor.css` |
| 4 | Media | Sin vía de teclado: dentro de una columna, el menú «/» quita las opciones de columnas y no ofrece otra cosa. | `slashItems.tsx` |

## 2. Decisiones

- **Espacio entre columnas: `--space-12` (48 px)**, antes 16. Cabe el asa entera (42 px) y es el mismo margen que ya reserva `--vn-wrap-gutter` para las imágenes. A 1280 px, tres columnas pasan de 259 a 238 px cada una. Al apilar sigue en 0.
- **La zona de agarre es todo el espacio**, no solo la línea. Probado con una maqueta en la app: viniendo de la columna 2, el asa cubre 42 px en su renglón, pero deja libres los 6 px de la izquierda. Al tocar el tirador, el asa se va sola a la columna 1 y queda libre toda la zona. Con una zona centrada de 24 px, en una fila de un solo renglón el tirador quedaría debajo del asa. **No hay que tocar el asa ni subir capas.**
- **La barra va arriba y alineada a la derecha de la fila.** El texto de la izquierda del bloque anterior y el asa quedan libres.
- **La barra depende del puntero, no del cursor de texto.** Así no tapa lo de arriba mientras se escribe.
- **Sin componentes nuevos en `@vnote/shared/design` y sin íconos nuevos.** No hay flechas izquierda/derecha en `iconMap.ts`: «Mover a la izquierda/derecha» van como texto dentro de un `Menu`.

## 3. Estructura

Todo en `layoutBlocks.tsx` (o un `ColumnControls.tsx` al lado). `PageEditor.tsx` no cambia.

```tsx
// renderFrame de columnList
<div className="vn-column-row" style={{ "--vn-w1": 50, "--vn-w2": 50 }} data-active-column={2}>
  <div className="vn-columns" ref={slotRef} />
  {editable && <ColumnControls … />}   {/* tiradores aquí; la barra, con createPortal en body */}
</div>
```

- **Fila:** `position: relative` y `clear: both`, que se quita de `.vn-columns`. Si no, junto a una imagen flotante el tirador sería más alto que las columnas.
- **Ancho:** `.vn-column { flex: var(--vn-w) 1 0; min-width: 0 }`. El porcentaje va como `flex-grow`, no como `flex-basis`: descuenta el espacio solo y nunca se desborda. El envoltorio `.node-column` es `display: contents`; el elemento flexible es `.vn-column`. `--vn-w` se asigna por posición (`:nth-child`) desde las variables de la fila, que salen de los `width` guardados o de la vista previa del arrastre.
- **Tirador:** `<div>` absoluto por cada límite, `inset-block: 0`, ancho = espacio, `contentEditable={false}`. Su posición es CSS puro, sin medir: `left: calc((100% - (n - 1) * gap) * acumulado + i * gap)`.
- **Barra:** en `document.body`. `#contenido` tiene `container-type`, que puede alterar los `fixed` de dentro, y así lo que se teclea en el campo no llega al editor.

## 4. Tirador (RF-61, RF-62, RF-65)

| Estado | Aspecto |
|---|---|
| Fuera de la fila y sin el cursor de texto en ella | Invisible, pero la zona sigue activa. |
| Reposo (puntero en la fila o cursor de texto en ella) | Marca vertical centrada: 2 px de ancho, `--space-6` de alto, `--c-border-control`, `--radius-full`. |
| Hover | La marca crece a toda la altura. Puntero `vn-resize-ew` (clase existente). |
| **Enfocado con teclado** | **Igual que hover.** Sin anillo, contorno ni color de acento. |
| Arrastre | Línea completa en `--c-accent` y etiqueta con los porcentajes. La barra se oculta. |
| Ajustado a una proporción | Igual, con la etiqueta en tono `info` e ícono `snap`: no depende solo del color. |
| Desactivado | No existe: en página bloqueada o apilada, el tirador no se dibuja. |

**Etiqueta:** `Chip` (`neutral`, y `info` al ajustarse) sobre el extremo superior de la línea, con `pointer-events-none` y `aria-hidden`. Muestra toda la fila con el formato del menú: `50 / 25 / 25`.

**Arrastre** (por punteros, con `setPointerCapture`, como en `CanvasFrame.tsx`):
- Empieza tras `THRESHOLD_PX` (4 px), así un clic suelto no cambia nada.
- Mientras dura, solo cambian las variables CSS. Al soltar se guarda **una** transacción: un solo Ctrl+Z.
- **Esc** o `pointercancel` devuelven el ancho inicial.
- `touch-action: pan-y`: en pantalla táctil se sigue pudiendo desplazar la página desde ahí.

**Ajuste:** a menos de `--space-2` (8 px) de una proporción. Con **Shift** no hay ajuste.
- Dos columnas: 25, 33⅓, 50, 66⅔ y 75.
- Tres columnas: que una de las dos vecinas quede en 25, 33⅓ o 50, o que las dos midan lo mismo.

**Mínimo:** 15 %. El tirador se detiene ahí, sin aviso: el tope se ve.

**Movimiento:** los anchos nunca se animan, ni siquiera al elegir una proporción. La marca solo usa `transition-colors duration-100`. La barra ya aparece con el desvanecido de `[data-floating-toolbar]`. `prefers-reduced-motion` ya está cubierto en `tokens.css`; no se añade CSS.

## 5. Barra (RF-63, RF-64, RF-67, RF-68, RF-69)

```
                   ┌──────────────────────────────────────────────┐
                   │ 33 / 33 / 33 ⌄  ↺  +  │ 1 [✓2] 3  [ 33 ]%  ⋯ │
                   └──────────────────────────────────────────────┘
Primera columna        ┃     Segunda columna      ┃    Tercera
```

Mide 366 × 40 px con tres columnas y 318 px con dos: cabe en 900 px de ventana.

| Pieza | Componente | Detalle |
|---|---|---|
| Marco | `FloatingToolbar above offset={0}` `role="toolbar"` | `className="!max-w-none !gap-1 !p-1"` (366 px pasa del tope de 360). Dentro, una fila `flex flex-wrap items-center gap-1`. |
| Proporción | `ChoiceMenu size="sm"` + `className="!h-7"` | Muestra siempre los números reales. Si no es una predefinida, se añade como primera opción (`42 / 58`): sin ella, `ChoiceMenu` mostraría «50 / 50». |
| Restablecer | `IconButton` `restore`, `!h-7 !w-7` | Desactivado si ya son iguales. |
| Agregar | `IconButton` `create`, `!h-7 !w-7` | Agrega al final con un párrafo vacío y pone ahí el cursor. Desactivado con 3; el nombre dice el máximo. |
| Separador | `<span aria-hidden>` | `h-5 w-px bg-[var(--c-border)]`, como en `CanvasFrame`. |
| Columna | `Segmented compact` | «1 / 2 / 3». Elige sobre cuál actúan el ancho y el menú. |
| Ancho | `Input` + `%` | `!h-7 !w-12 text-right`, `inputMode="numeric"`. |
| Más | `Menu` | «Mover a la izquierda», «Mover a la derecha», separador, «Quitar columna» (`danger`). |

**Columna elegida.** Es la del cursor de texto, o la primera si está fuera. Cambia al hacer clic en otra columna o en `Segmented`, nunca al pasar por encima. Con el puntero o el foco en la barra, esa columna se marca con fondo `--c-raised` y `--radius-md`: se ve qué se va a quitar antes de quitarlo.

**Cuándo se ve**
- Aparece con el puntero en la fila (220 ms, `--motion-slow`), con un clic o toque en ella, o al pedirla con el teclado (sección 7).
- Se va 220 ms después de salir de fila y barra. No se va si el foco, un menú suyo o un aviso de error están dentro.
- Se oculta al escribir en la columna y vuelve al mover el puntero.
- **Convivencia:** se oculta con texto seleccionado (manda la barra de formato, que sale en el mismo sitio), con el menú «/» abierto y al arrastrar un bloque o un tirador. Solo se ve una barra de columnas a la vez.

**Posición.** `x = derecha de la fila − ancho de la barra`, mínimo 8 px. `y = max(arriba de la fila, arriba de #contenido + alto de la barra + 8)`. Se recoloca con `scroll` (en captura) y `resize`, como `useToolbarPanel.ts`.
- **Fila al inicio de la página:** queda sobre las acciones de la cabecera («Exportar», «Eliminar») solo mientras el puntero está en la fila.
- **Fila más alta que la ventana:** se queda pegada arriba mientras la fila se vea; se oculta cuando sale.

**Proporciones**

| Columnas | Opciones |
|---|---|
| 2 | 50 / 50 · 33 / 67 · 67 / 33 · 25 / 75 · 75 / 25 |
| 3 | 33 / 33 / 33 · 50 / 25 / 25 · 25 / 50 / 25 · 25 / 25 / 50 |

RF-62 solo lista 33/33/33 para tres columnas, y el menú quedaría con una opción que ya hace «Restablecer». Las otras tres usan los mismos valores (25 y 50).

**Ancho escrito (RF-64)**
- **Enter** o salir del campo guardan. **Esc** devuelve el valor anterior. Si el número no cambió, no se guarda nada (33 no reemplaza a 33⅓).
- Las demás columnas se reparten el resto en la misma proporción que tenían, sin bajar de 15. Límites: de 15 a 85 con dos columnas y de 15 a 70 con tres.
- **Valor no válido:** no se aplica. Borde `ring-1 ring-[var(--c-danger)]`, `aria-invalid` y, en una segunda fila de la barra, `<p role="alert">` en `--text-note-size` y `--c-danger`, unido con `aria-describedby`. Con Enter el foco se queda; al salir del campo vuelve el valor anterior y el aviso sigue hasta la siguiente acción.

**Quitar y mover**
- El contenido de la columna quitada pasa al final de la columna de su izquierda, o al inicio de la siguiente si era la primera. Los párrafos vacíos no se pasan. Sin confirmación: no se pierde nada y Ctrl+Z lo deshace.
- Con dos columnas, «Quitar columna» está desactivada y su `hint` dice «Mínimo 2».
- Al mover, cada columna se lleva su ancho. La elegida sigue siendo la misma, en su nueva posición. En los extremos, la acción se desactiva.

## 6. Página bloqueada y pantallas estrechas

- **Bloqueada:** se respetan los anchos; no hay tiradores ni barra.
- **Menos de 640 px (RF-70):** columnas apiladas sin anchos y sin tiradores. En la barra se ocultan proporción, restablecer y ancho (no tendrían efecto visible); quedan agregar, columna y «Más». Los anchos guardados vuelven solos al ensanchar: es solo CSS.
- **Táctil:** un toque en la columna muestra la barra y las marcas. La zona del tirador mide 48 px.

## 7. Teclado y lector de pantalla

Dentro del texto, Tab es del editor (sangría), así que hace falta una entrada propia: en el menú «/», dentro de una columna, **«Ajustar columnas»** en lugar de «2 columnas» y «3 columnas». Abre la barra y enfoca la proporción. Se avisa a la fila con un evento con su `id`, como `CHART_OPEN_EVENT`.

| Tecla | Dónde | Hace |
|---|---|---|
| Tab / Shift+Tab | Barra y tiradores | Recorre la barra, luego los tiradores de izquierda a derecha y vuelve al texto. Hay que encadenarlo a mano: la barra está en `body`. |
| ← / → | Tirador | 1 %. Con Shift, 5 %. Sin ajuste a proporciones. |
| Inicio / Fin | Tirador | Mínimo / máximo de la columna izquierda. |
| ← / → | Selector de columna | Cambia la columna elegida (ya lo hace `Segmented`). |
| Enter / Esc | Campo de ancho | Guarda / devuelve el valor. |
| Esc | Barra o tirador | Cierra y devuelve el cursor al texto donde estaba. Durante un arrastre, lo cancela. |

- **Tirador:** `role="separator"`, `tabIndex={0}`, `aria-orientation="vertical"`, `aria-valuenow` = ancho de la columna izquierda, `aria-valuemin={15}`, `aria-valuemax` = suma de las dos − 15, `aria-valuetext` y `aria-description`. Sus teclas no deben llegar al editor (`stopPropagation`).
- **El foco no se pierde:** si un botón se desactiva al usarlo (restablecer, agregar), el foco pasa a la proporción. `ChoiceMenu` no devuelve el foco al cerrar: hay que devolverlo a su botón (acepta `id`).
- **Anuncios:** un `role="status"` en `sr-only`, siempre montado con la fila. Dice el resultado de restablecer, agregar, quitar, mover y cambiar de proporción. El arrastre y las flechas no: ya los anuncia `aria-valuetext`.

## 8. Textos

En `columns`, junto a `slash2`, `hint2`, `slash3` y `hint3`.

| Clave | es-MX | en |
|---|---|---|
| `slashAdjust` | Ajustar columnas | Adjust columns |
| `hintAdjust` | Ancho, orden y número de columnas | Width, order and number of columns |
| `toolbar` | Opciones de las columnas | Column options |
| `ratio` | Proporción | Ratio |
| `reset` | Restablecer a partes iguales | Reset to equal widths |
| `add` | Agregar columna | Add column |
| `addMax` | Agregar columna (máximo 3) | Add column (3 maximum) |
| `column` | Columna | Column |
| `width` | Ancho de la columna {{n}} en porcentaje | Width of column {{n}} in percent |
| `widthError` | Escribe un número entre {{min}} y {{max}}. | Enter a number between {{min}} and {{max}}. |
| `more` | Más opciones de la columna {{n}} | More options for column {{n}} |
| `moveLeft` | Mover a la izquierda | Move left |
| `moveRight` | Mover a la derecha | Move right |
| `remove` | Quitar columna | Remove column |
| `removeMin` | Mínimo 2 | 2 minimum |
| `resize` | Ancho entre las columnas {{a}} y {{b}} | Width between columns {{a}} and {{b}} |
| `resizeHint` | Arrastra o usa las flechas izquierda y derecha para cambiar el ancho | Drag or use the left and right arrows to change the width |
| `resizeValue` | Columna {{a}}: {{wa}} %, columna {{b}}: {{wb}} % | Column {{a}}: {{wa}}%, column {{b}}: {{wb}}% |
| `status.ratio` | Proporción {{ratio}} | Ratio {{ratio}} |
| `status.reset` | Columnas en partes iguales | Columns set to equal widths |
| `status.added` | Columna {{n}} agregada | Column {{n}} added |
| `status.removed` | Columna {{n}} quitada. Su contenido pasó a la columna vecina. | Column {{n}} removed. Its content moved to the next column over. |
| `status.moved` | Columna movida a la posición {{n}} | Column moved to position {{n}} |

## 9. Para el programador

- **Guardar 33⅓ con decimales y redondear solo al mostrar.** Con enteros, 33/33/33 suma 99. Una proporción se da por elegida comparando los valores redondeados.
- **Sin confirmar:** qué recibe `renderFrame` además de `slotRef` (bloque, editor) y si admite controles fuera de `slotRef`. Los desplegables de BlockNote ya tienen esa forma (`.bn-toggle-frame > .bn-toggle-slot`). También falta ver que cambiar el `style` de la fila en el arrastre no la vuelva a montar.
- **Exportación HTML:** `export/domain/html.ts` usa `flex:1 1 12rem`. Debe llevar el ancho como `flex-grow`, y así sigue bajando de línea en pantallas estrechas.
- **Archivo compartido:** `editor.css` y los `i18n` de `editing` tienen cambios sin guardar en git de otra sesión (§3 y §4). Coordinar antes de editarlos.
- **Pruebas e2e a añadir:** en una fila recién creada (un renglón), llegar al tirador desde la columna 2 y arrastrarlo; y que el asa de la columna 2 no tape texto de la 1.
