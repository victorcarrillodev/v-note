# Comparación: antes, ideal y después

Capturas: `actual/` (antes), `ideal/` (maqueta HTML) y `despues/` (app real tras los cambios). Vista completa: `comparacion.html` y `comparacion.png`.

| Componente | Antes | Meta | Hecho |
|---|---|---|---|
| Tabla | Bordes casi invisibles (sobre todo en oscuro) y sin encabezado marcado. | Encabezado teñido, borde visible, celdas con aire. | Borde visible en claro y oscuro (token de borde de control mezclado con el lienzo). |
| Bloque de código | Cabecera clara sobre cuerpo gris (invertido). | Tarjeta con cabecera elevada y «Ejecutar» destacado. | Cabecera elevada sobre cuerpo tarjeta (variables del tema automático); «Ejecutar» con relleno de acento en lenguajes ejecutables. |
| Lista de tareas | Casilla nativa diminuta, sin acento. | Casilla propia de 20 px con relleno de acento. | Casilla propia, redondeada, con relleno de acento al marcar, foco visible y separación del texto. |
| Cita | Caja con borde y fondo. | Solo barra fina, sin caja. | Barra de 3 px sin caja y texto un 6 % mayor. |
| Aviso | Selector siempre visible y barra gruesa. | Fondo teñido con ícono. | Borde fino del mismo tono; el rótulo se ve siempre pero como texto, y gana borde al pasar el cursor (se mantiene ícono + rótulo, RF-14.9). |
| Ecuación | Recuadro azul con borde grueso al seleccionarla. | Aro suave y pista «Pulsa para editar». | Sin cambios todavía. |

**Pendiente:** medios y adjuntos (galería, PDF) y barras y paneles (barra lateral, paleta, ajustes). Sus maquetas «ideal» (imagen con pie, archivo PDF, barra lateral) están en `ideal/`, pero falta la captura «antes» de la app real y no se cambió ningún estilo de esos componentes.
