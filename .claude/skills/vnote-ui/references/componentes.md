<!-- Generado por packages/shared/src/design/build-skill.ts. No lo edites a mano. -->
# Componentes del sistema (`@vnote/shared/design`)

| Componente | Para qué sirve | Archivo |
|---|---|---|
| `AccentPicker` | Selector de color de acento compartido: «Predeterminado» opcional, cuatro paletas de 84 (vivos, pastel, degradados y grises/blancos/negros), colores propios guardados con nombre y edición no destructiva, y selector opcional de estilo «Lleno» / «Con panel». | `controls/AccentPicker.tsx` |
| `ActionBar` | Fila de acciones al pie de una tarjeta o bloque: el selector va a la izquierda y `end` (botones) a la derecha. | `controls/ActionBar.tsx` |
| `AlertWindow` | Ventana de alerta independiente (por ejemplo, una ventana nativa de recordatorio): título, detalle, aviso opcional, acciones y cierre con Escape. | `controls/AlertWindow.tsx` |
| `Button` | Botón del estándar. | `controls/Button.tsx` |
| `PlainButton` | Botón sin estilo propio para controles de aspecto único (miniatura, muestra de color, píldora, interruptor de árbol): trae `type="button"`; el aspecto lo pones tú con tokens. | `controls/Button.tsx` |
| `Card` | Superficie con borde y elevación para agrupar contenido relacionado. | `controls/Card.tsx` |
| `CountBadge` | Contador numérico pequeño (tope visual «99+») junto a un título o pestaña. | `controls/Card.tsx` |
| `Progress` | Barra de progreso (valor conocido) o indicador sin valor. | `controls/Card.tsx` |
| `ListRow` | Fila de lista/árbol: 32 px (28 compacta). | `controls/Card.tsx` |
| `Chip` | Etiqueta con color semántico; radio mínimo; con «quitar» opcional. | `controls/Chip.tsx` |
| `ChipList` | Muestra los chips que caben (`max`) y un «+N» que abre el resto. | `controls/Chip.tsx` |
| `ChoiceMenu` | Menú desplegable para elegir una opción (reemplaza al `<select>` nativo): mismo estilo y fuente de la interfaz, con teclado completo. | `controls/ChoiceMenu.tsx` |
| `Dropdown` | Sustituto directo del `<select>` nativo: acepta `<option>` como hijos y `onChange` con `e.target.value`, pero abre el mismo menú que `ChoiceMenu`, para que todas las listas de la app se vean igual. | `controls/ChoiceMenu.tsx` |
| `ConfirmDialog` | Confirmación destructiva: foco inicial en el botón SEGURO, el velo no cierra, el botón de acción usa el color de peligro. | `controls/ConfirmDialog.tsx` |
| `ContextMenu` | Menú de clic derecho (o tecla Menú / Mayús+F10) sobre `children`. | `controls/ContextMenu.tsx` |
| `Dialog` | Modal de formulario: foco atrapado y devuelto, Escape, velo que bloquea el fondo, cuerpo con desplazamiento y pie fijo. | `controls/Dialog.tsx` |
| `Disclosure` | Bloque desplegable (nativo `details`: teclado y lectores de pantalla sin código extra). | `controls/Disclosure.tsx` |
| `Drawer` | Barra lateral que entra desde la derecha y sale hacia la derecha (animaciones en `tokens.css`). | `controls/Drawer.tsx` |
| `EmptyState` | Estado vacío: ícono, título, una línea de ayuda y, si procede, la acción que lo resuelve. | `controls/EmptyState.tsx` |
| `ExpandableFrame` | Marco ampliable en el sitio (diagramas y mapas): al ampliar se coloca en posición fija sobre la ventana SIN desmontar su contenido, conservando estado, selección y foco; bloquea el desplazamiento, marca el resto inerte y atrapa el foco. | `controls/ExpandableFrame.tsx` |
| `FloatingToolbar` | Panel flotante anclado a un punto de la pantalla (p. | `controls/FloatingToolbar.tsx` |
| `FullScreenDialog` | Vista modal que ocupa toda la ventana (editor de archivo completo): foco atrapado y devuelto, fondo inerte y Escape para cerrar. | `controls/FullScreenDialog.tsx` |
| `IconButton` | Botón solo de ícono: el nombre accesible es OBLIGATORIO (también se muestra como tooltip). | `controls/IconButton.tsx` |
| `InlineAlert` | Aviso persistente en el lugar donde ocurre algo (nivel 2 y 3 de la matriz de avisos). | `controls/InlineAlert.tsx` |
| `Lightbox` | Visor de imagen a pantalla completa: zoom, arrastre con zoom y, si hay varias, navegación con flechas. | `controls/Lightbox.tsx` |
| `Menu` | Menú de acciones con teclado completo (flechas, Inicio, Fin, búsqueda por letra, Escape devuelve el foco). | `controls/Menu.tsx` |
| `Popover` | Popover con detección de colisiones (se voltea y desplaza), Escape y devolución de foco. | `controls/Popover.tsx` |
| `ProgressIndicator` | Progreso con porcentaje y «Cancelar» para operaciones largas; solo aparece tras el retardo. | `controls/ProgressIndicator.tsx` |
| `ScrollRegion` | Región con desplazamiento horizontal propio (tablas anchas, tablero, calendario): no ensancha la pantalla y sugiere más contenido con un desvanecimiento. | `controls/ScrollRegion.tsx` |
| `SettingsSection` | Sección de ajustes: título, descripción opcional y los controles alineados debajo. | `controls/SettingsSection.tsx` |
| `SidePanel` | Panel lateral NO modal (detalle de un elemento): no atrapa el foco; Escape lo cierra y devuelve el foco a quien lo abrió, salvo que la persona ya esté en otro sitio. | `controls/SidePanel.tsx` |
| `Skeleton` | Esqueleto neutro que reserva el espacio (sin saltos de diseño). | `controls/Skeleton.tsx` |
| `SplitButton` | Botón dividido: la acción habitual con un clic y una flecha con sus variantes. | `controls/SplitButton.tsx` |
| `SwatchGrid` | Cuadrícula de muestras de color de un solo valor (paletas 4×84): grupo de radios con flechas, nombre accesible en cada muestra y la elegida marcada con contorno (no solo con color). | `controls/SwatchGrid.tsx` |
| `Tabs` | Pestañas (vistas de una base): flechas para moverse; subrayado de acento y peso mayor en la activa; desvanecimiento si no caben. | `controls/Tabs.tsx` |
| `TooltipProvider` | Compatibilidad: cada `Tooltip` lleva su propio proveedor (500 ms con ratón; con foco por teclado, al instante), así que este envoltorio es opcional. | `controls/Tooltip.tsx` |
| `Tooltip` | Descripción corta de un control, normalmente solo de ícono. | `controls/Tooltip.tsx` |
| `ViewLayout` | Marco común de las vistas secundarias (papelera, ajustes, respaldo…): columna centrada, título grande, descripción y acciones a la derecha. | `controls/ViewLayout.tsx` |
| `ViewSection` | Bloque de una vista: tarjeta con título de nivel 2 y nota opcionales. | `controls/ViewLayout.tsx` |
| `Checkbox` | Casilla estándar de la aplicación: ≥ 18 px y estado marcado con ícono (forma), no solo con color. | `controls/controls.tsx` |
| `Radio` | Botón de opción estándar: círculo con punto interior (forma, no solo color); el `<input type="radio">` sigue siendo el control real. | `controls/controls.tsx` |
| `ColorInput` | Selector de color estándar: una muestra redonda que abre un panel con colores predefinidos y un campo hexadecimal, con el mismo estilo que el resto de menús (ya no se abre la ventana de color del sistema). | `controls/controls.tsx` |
| `Slider` | Deslizador numérico (altura, opacidad, curvatura): valor entero o decimal entre `min` y `max`; teclado con flechas. | `controls/controls.tsx` |
| `Switch` | — | `controls/controls.tsx` |
| `Segmented` | Control segmentado (tema, tipografía, densidad): el valor activo se marca con fondo, peso y una marca, además del color. | `controls/controls.tsx` |
| `TextField` | Campo de texto con etiqueta visible; el error se comunica con borde, `aria-invalid` y un MENSAJE (no solo color). | `controls/fields.tsx` |
| `TextArea` | — | `controls/fields.tsx` |
| `Select` | — | `controls/fields.tsx` |
| `Input` | Campo de una línea sin etiqueta propia (búsquedas, edición en el sitio, campos dentro de otra etiqueta): mismo estilo que `TextField`; pasa `aria-label` o envuélvelo en un `<label>`. | `controls/fields.tsx` |
| `AreaInput` | Área de texto sin etiqueta propia (notas rápidas, comentarios): mismo estilo que `TextArea`; pasa `aria-label`. | `controls/fields.tsx` |
| `FilePicker` | Botón que abre el selector de archivos del sistema (el `<input type="file">` queda oculto dentro). | `controls/fields.tsx` |
