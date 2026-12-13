# Especificación 008 — Suite de gráficas

> **Estado:** especificada (pendiente de implementación) · **Octava parte de v-note** (specs 001 MVP, 002 interfaz, 003 diagramas, 004 pulido de diagramas, 005 estilo de páginas, 006 temas, 007 sincronización).
> **Alcance de este documento:** el QUÉ y el POR QUÉ. El cómo va en `plan.md`; la secuencia de trabajo en `tasks.md`.
> **Relación con otras specs:** reutiliza el motor de filtros y consultas de las bases de datos (spec 002), el sistema de temas y tokens (spec 006) y el respaldo/sincronización (spec 007) sin cambiar sus formatos.
> **Notación:** requisitos en EARS (*Cuando… el sistema deberá…*, *Mientras…*, *Si… entonces…*, *Donde…*).

---

## 1. Contexto y objetivo

### Contexto
v-note permite escribir apuntes, bases de datos y diagramas, pero no visualizar datos numéricos: quien estudia o trabaja con cifras debe usar otra herramienta y pegar una imagen que luego no se puede actualizar ni leer con lector de pantalla.

### Objetivo
Ofrecer una **suite completa de gráficas** como bloque del editor, que se llene con datos escritos, pegados, importados de CSV o ligados a una base de datos del espacio, con tipos clásicos (barras, líneas, pastel), polígonos regulares (radar), dispersión y familias avanzadas (mapa de calor, treemap, embudo, cascada, velas…), accesibles, exportables y respaldadas junto a la página.

### Por qué
- Los apuntes de estudio (estadística, finanzas, sistemas) necesitan gráficas junto al texto.
- Mantener el dato dentro de la app (local-first) evita imágenes obsoletas y respeta la constitución (sin servicios externos).

## 2. Usuarios
- **Estudiante o profesional** que documenta datos y quiere gráficas en sus apuntes.
- **Persona con discapacidad visual o que usa solo teclado**, que necesita descripciones y datos en tabla.
- **Quien usa varios equipos**, que espera sus gráficas en todos.

## 3. Historias de usuario
- **HU-1** Como estudiante, quiero insertar una gráfica con «/» eligiéndola de una galería, para visualizar datos de mis apuntes sin salir de la página.
- **HU-2** Como usuario, quiero escribir o pegar datos en una hoja dentro del panel y ver la gráfica cambiar en vivo, para ajustar los datos rápido.
- **HU-3** Como usuario, quiero importar un CSV, para graficar datos que ya tengo en otro programa.
- **HU-4** Como usuario, quiero ligar la gráfica a una base de datos y elegir categoría, valor y función de agregación, para que se actualice cuando cambian mis registros.
- **HU-5** Como usuario, quiero cambiar el tipo de gráfica sin perder los datos, para probar qué representación se entiende mejor.
- **HU-6** Como usuario, quiero un radar de polígono regular (pentágono, hexágono…) con varias series, para comparar perfiles o habilidades.
- **HU-7** Como usuario, quiero ver el valor al pasar el cursor y ocultar series desde la leyenda, para explorar la gráfica sin editarla.
- **HU-8** Como usuario, quiero personalizar título, leyenda, ejes, cuadrícula y colores, para que la gráfica sea clara y coherente con mi página.
- **HU-9** Como usuario, quiero exportar la gráfica como PNG, SVG o sus datos en CSV, para usarla en documentos y presentaciones.
- **HU-10** Como persona que usa lector de pantalla o teclado, quiero una descripción y la tabla de datos de cada gráfica y poder recorrerla con el teclado, para entender y usar la información.
- **HU-11** Como usuario, quiero que las gráficas grandes sigan siendo fluidas y que la app me avise cuando se muestrean, para no perder rendimiento ni engañarme con los datos.
- **HU-12** Como usuario que respalda su espacio, quiero que las gráficas y sus datos viajen en el respaldo y la sincronización, para no perderlas al cambiar de equipo.

## 4. Catálogo de tipos (alcance de la v1)
| Familia | Tipos |
|---------|-------|
| Barras | columnas, barras horizontales, agrupadas, apiladas, apiladas al 100 % |
| Líneas y áreas | línea, curva suave, escalón, área, área apilada |
| Circulares | pastel, anillo (dona), semicírculo |
| Radar | polígono regular de 3 a 12 ejes (triángulo, cuadrado, pentágono, hexágono…), una o varias series, relleno opcional |
| Dispersión | puntos X/Y, burbujas (tamaño por tercer valor) |
| Matriz y jerarquía | mapa de calor, treemap, sunburst |
| Flujo y medición | embudo, cascada, medidor |
| Estadísticas y finanzas | histograma, caja y bigotes, velas (candlestick), Pareto, combinada barras + línea |

## 5. Requisitos funcionales (EARS)
Notación: **Ubicuo** (el sistema deberá…), **Evento** (Cuando…), **Estado** (Mientras…), **No deseado** (Si… entonces…), **Opcional** (Donde…).

### RF-1 Bloque y ciclo de vida
- **RF-1.1** (Ubicuo) El sistema deberá ofrecer un bloque «Gráfica» en el editor que se inserta, mueve, duplica y elimina como cualquier otro bloque. *(HU-1)*
- **RF-1.2** (Evento) Cuando la persona escribe «/» y elige «Gráfica» o un atajo por tipo (`/barras`, `/pastel`, `/radar`…), el sistema deberá abrir la galería de tipos con miniaturas e insertar el tipo elegido con datos de ejemplo editables. *(HU-1)*
- **RF-1.3** (Evento) Cuando se inserta una gráfica, el sistema deberá seleccionar el bloque y abrir el panel lateral de edición. *(HU-1, HU-2)*
- **RF-1.4** (Ubicuo) El sistema deberá guardar la gráfica (tipo, datos, enlace y estilo) dentro del documento de la página, sin requerir red. *(HU-12)*
- **RF-1.5** (Evento) Cuando se duplica el bloque, el sistema deberá copiar datos y estilo de forma independiente del original. *(HU-1)*

### RF-2 Catálogo de tipos
- **RF-2.1** (Ubicuo) El sistema deberá soportar todos los tipos del catálogo de la v1. *(HU-5, HU-6)*
- **RF-2.2** (Evento) Cuando la persona cambia el tipo, el sistema deberá conservar los datos y mapearlos a los canales del nuevo tipo; los canales que no existan se omitirán sin borrarse de los datos. *(HU-5)*
- **RF-2.3** (Ubicuo) El sistema deberá dibujar el radar como polígono regular de 3 a 12 ejes con tantas series como columnas de valor haya, con relleno opcional. *(HU-6)*
- **RF-2.4** (Si… entonces) Si los datos no alcanzan para un tipo (p. ej. radar con menos de 3 ejes, velas sin apertura/cierre), entonces el sistema deberá mostrar un aviso que indica qué falta, en vez de una gráfica rota. *(HU-5)*
- **RF-2.5** (Ubicuo) El sistema deberá dibujar cada tipo únicamente con datos numéricos válidos; los valores vacíos o no numéricos se tratarán como ausentes y se avisará cuántos se omitieron. *(HU-2)*

### RF-3 Datos propios
- **RF-3.1** (Ubicuo) El sistema deberá ofrecer una hoja de datos editable (filas, columnas, encabezados) en el panel lateral. *(HU-2)*
- **RF-3.2** (Evento) Cuando la persona edita una celda, el sistema deberá actualizar la gráfica en un máximo de 200 ms para hasta 1 000 puntos. *(HU-2)*
- **RF-3.3** (Evento) Cuando la persona pega texto con tabulaciones o comas desde una hoja de cálculo, el sistema deberá repartirlo en celdas respetando filas y columnas. *(HU-2)*
- **RF-3.4** (Evento) Cuando la persona importa un archivo CSV, el sistema deberá detectar el separador y la fila de encabezados, mostrar una vista previa y cargar los datos al confirmar. *(HU-3)*
- **RF-3.5** (Si… entonces) Si el CSV es ilegible o supera el límite de filas, entonces el sistema deberá informar el motivo y no modificar los datos existentes. *(HU-3)*
- **RF-3.6** (Evento) Cuando la persona asigna columnas a canales (categoría/eje X, valores, tamaño, serie), el sistema deberá recordar la asignación al cambiar de tipo. *(HU-5)*

### RF-4 Enlace a base de datos
- **RF-4.1** (Opcional) Donde el espacio tenga bases de datos, el sistema deberá permitir ligar la gráfica a una de ellas. *(HU-4)*
- **RF-4.2** (Ubicuo) El sistema deberá permitir elegir la columna de categoría o fecha, la columna de valor y la función de agregación (suma, promedio, conteo, mínimo, máximo). *(HU-4)*
- **RF-4.3** (Opcional) Donde se elija una columna de agrupación, el sistema deberá generar una serie por cada valor distinto. *(HU-4)*
- **RF-4.4** (Opcional) Donde se defina un filtro, el sistema deberá graficar solo las filas que lo cumplan, con las mismas reglas de filtros que las vistas de base de datos. *(HU-4)*
- **RF-4.5** (Mientras) Mientras la gráfica esté ligada, el sistema deberá recalcularla cuando cambien las filas o los valores de la base. *(HU-4)*
- **RF-4.6** (Si… entonces) Si la base ligada o una columna usada se elimina, entonces el sistema deberá conservar la última gráfica calculada, avisarlo y ofrecer volver a ligar o convertirla en datos propios. *(HU-4, HU-12)*
- **RF-4.7** (Evento) Cuando la persona convierte una gráfica ligada en datos propios, el sistema deberá copiar los datos actuales a la hoja y romper el enlace. *(HU-4)*

### RF-5 Interacción
- **RF-5.1** (Evento) Cuando el cursor pasa sobre un elemento o este recibe el foco por teclado, el sistema deberá mostrar un tooltip con serie, categoría y valor, y resaltar el elemento. *(HU-7)*
- **RF-5.2** (Evento) Cuando la persona activa un elemento de la leyenda, el sistema deberá ocultar o mostrar esa serie y recalcular las escalas. *(HU-7)*
- **RF-5.3** (Evento) Cuando se muestra la gráfica por primera vez, el sistema deberá animar su entrada. *(HU-7)*
- **RF-5.4** (Si… entonces) Si el sistema operativo pide reducir el movimiento, entonces el sistema deberá omitir las animaciones. *(HU-10)*
- **RF-5.5** (Estado) Mientras el modo de lectura de la página esté activo (bloqueada), el sistema deberá permitir tooltip y leyenda pero no edición. *(HU-7)*

### RF-6 Estilo
- **RF-6.1** (Ubicuo) El sistema deberá permitir editar el título y el subtítulo de la gráfica. *(HU-8)*
- **RF-6.2** (Ubicuo) El sistema deberá permitir mostrar u ocultar la leyenda y colocarla arriba, abajo, a la izquierda o a la derecha. *(HU-8)*
- **RF-6.3** (Ubicuo) El sistema deberá permitir mostrar u ocultar etiquetas de datos y la cuadrícula. *(HU-8)*
- **RF-6.4** (Ubicuo) El sistema deberá permitir en los ejes: título, escala lineal o logarítmica y valores mínimo y máximo. *(HU-8)*
- **RF-6.5** (Ubicuo) El sistema deberá tomar la paleta por defecto del tema activo y permitir cambiar el color de cada serie. *(HU-8)*
- **RF-6.6** (Evento) Cuando cambia el tema (claro/oscuro/acento), el sistema deberá repintar la gráfica con los tokens del tema, sin colores sueltos fuera de la paleta elegida. *(HU-8)*
- **RF-6.7** (Ubicuo) El sistema deberá permitir elegir la altura de la gráfica y adaptarse al ancho disponible de la página. *(HU-8)*

### RF-7 Exportación
- **RF-7.1** (Evento) Cuando la persona elige «Descargar PNG», el sistema deberá guardar la gráfica como imagen con el fondo del tema o transparente, a elección. *(HU-9)*
- **RF-7.2** (Evento) Cuando elige «Descargar SVG», el sistema deberá guardar un SVG autónomo con estilos incrustados. *(HU-9)*
- **RF-7.3** (Evento) Cuando elige «Descargar datos (CSV)», el sistema deberá guardar los datos mostrados, con encabezados. *(HU-9)*
- **RF-7.4** (Evento) Cuando se exporta la página, el sistema deberá incluir cada gráfica como imagen y como tabla de datos. *(HU-9)*
- **RF-7.5** (Si… entonces) Si la exportación falla, entonces el sistema deberá informar el motivo sin alterar la gráfica. *(HU-9)*

### RF-8 Accesibilidad
- **RF-8.1** (Ubicuo) El sistema deberá exponer cada gráfica con rol de imagen y una descripción alternativa generada automáticamente (tipo, título, series y rangos). *(HU-10)*
- **RF-8.2** (Ubicuo) El sistema deberá ofrecer la tabla de datos como alternativa textual de la gráfica. *(HU-10)*
- **RF-8.3** (Ubicuo) El sistema deberá permitir recorrer los elementos de la gráfica con el teclado (flechas) y activar el tooltip con el foco. *(HU-10)*
- **RF-8.4** (Ubicuo) El sistema deberá ofrecer paletas distinguibles con daltonismo y un contraste mínimo AA del texto y de los elementos frente al fondo. *(HU-10)*
- **RF-8.5** (Ubicuo) El sistema deberá permitir editar el texto alternativo a mano. *(HU-10)*

### RF-9 Rendimiento
- **RF-9.1** (Ubicuo) El sistema deberá dibujar hasta 5 000 puntos por gráfica con interacción fluida. *(HU-11)*
- **RF-9.2** (Si… entonces) Si la gráfica supera 5 000 puntos, entonces el sistema deberá muestrear o agregar los datos y avisar con un indicador visible que los datos mostrados son una reducción. *(HU-11)*
- **RF-9.3** (Estado) Mientras el bloque no sea visible en pantalla, el sistema deberá diferir su dibujo hasta que entre en el área visible. *(HU-11)*
- **RF-9.4** (Ubicuo) El sistema deberá calcular agregaciones y muestreos fuera del hilo de la interfaz cuando superen 1 000 filas. *(HU-11)*

### RF-10 Persistencia, respaldo y sincronización
- **RF-10.1** (Ubicuo) El sistema deberá guardar los datos propios, el enlace y el estilo de la gráfica como parte de la página. *(HU-12)*
- **RF-10.2** (Ubicuo) El sistema deberá incluir las gráficas en el respaldo y la sincronización existentes, de forma determinista (mismo contenido, mismos bytes). *(HU-12)*
- **RF-10.3** (Evento) Cuando se restaura o se sincroniza una página con gráficas ligadas, el sistema deberá recalcularlas contra las bases del espacio destino. *(HU-12)*
- **RF-10.4** (Si… entonces) Si una página trae una gráfica con un formato desconocido o de una versión futura, entonces el sistema deberá conservarla intacta, mostrarla como bloque no editable con aviso y no perderla al guardar. *(HU-12)*
- **RF-10.5** (Ubicuo) El sistema deberá mantener los datos del usuario únicamente en su espacio local y su destino de respaldo configurado. *(HU-12)*

### RF-11 Idioma
- **RF-11.1** (Ubicuo) El sistema deberá mostrar todos los textos de la interfaz de gráficas (galería, panel, ejes, avisos, texto alternativo) en español (México) e inglés, con paridad de claves. *(HU-1…HU-12)*
- **RF-11.2** (Ubicuo) El sistema deberá formatear números y fechas de los ejes y tooltips según el idioma de la aplicación. *(HU-8)*

## 6. Requisitos no funcionales
- **RNF-1** Dominio (modelo de datos, validación, agregaciones, muestreo, descripción alternativa, CSV) en TypeScript puro y probado; sin React ni DOM en `domain/` y `application/`.
- **RNF-2** Una sola dependencia nueva permitida por necesidad: módulos `d3-scale` y `d3-shape` (y `d3-array` si hace falta). Justificar el peso en el plan.
- **RNF-3** Los módulos vecinos usan la gráfica solo por su `index.ts`; el módulo vive en `packages/modules/src/charts/` (o `content/charts/`) con `domain/`, `application/`, `ports/`, `ui/`, `i18n/` e `index.ts`.
- **RNF-4** El peso añadido al paquete inicial debe ser bajo: el código de gráficas se carga de forma perezosa al insertar o ver el primer bloque.
- **RNF-5** Cada tipo tiene una prueba de dibujo (estructura SVG esperada) y una de datos extremos (vacío, un punto, valores negativos, ceros, NaN).

## 7. Casos límite
- **CL-1** Gráfica sin datos o con una sola fila: se muestra un estado vacío con instrucciones, sin errores.
- **CL-2** Valores negativos, cero, enormes o `NaN`: los tipos que no los admiten (pastel, treemap, embudo) los omiten con aviso; los demás los dibujan.
- **CL-3** Series o categorías con nombres repetidos o muy largos: se desambiguan y se truncan con tooltip.
- **CL-4** Más de 12 series: la paleta se repite con variación de forma/etiqueta y se avisa; el límite de series es 30.
- **CL-5** Fechas mezcladas con texto en el eje: se trata como categoría y se avisa.
- **CL-6** Cambio de tema o de idioma con gráficas abiertas: se repintan sin recargar.
- **CL-7** Página bloqueada, en la papelera o sin permisos de edición: se muestra solo lectura.
- **CL-8** Base ligada con permisos o columnas que ya no existen (RF-4.6).
- **CL-9** Pantalla estrecha (móvil o panel dividido): la gráfica se adapta y la leyenda pasa abajo.
- **CL-10** Documento colaborativo: dos personas editando la misma hoja; gana el último cambio por celda sin romper la estructura.

## 8. Fuera de alcance
- Datos externos o en tiempo real (APIs, internet).
- Mapas geográficos y gráficas 3D.
- Regresiones, pronósticos y líneas de tendencia calculadas.
- Dashboards con varias gráficas enlazadas o filtros cruzados.
- Zoom, paneo y selección de rango.
- Edición directa en el bloque y diálogo modal (se usa el panel lateral).
- Vista «Gráfica» dentro de las bases de datos y páginas dedicadas.
- Ejes secundarios, anotaciones y estilos avanzados de línea y relleno.

## 9. Criterios de finalización
- Todos los RF tienen al menos una prueba automática y cada tipo del catálogo tiene prueba de dibujo y de datos extremos.
- `bun run typecheck`, `bun run test` y `tests/architecture.test.ts` en verde, sin tocar `architecture.legacy.json`.
- Accesibilidad verificada con pruebas automáticas (axe) y recorrido por teclado.
- Verificación manual en navegador y Tauri de los tipos principales, la exportación PNG y la persistencia tras reiniciar.

## 10. Decisiones y dudas
### Decisiones tomadas con la persona (13 preguntas)
| # | Tema | Decisión |
|---|------|----------|
| 1 | Ubicación | Bloque en la página (no vista de BD ni página propia) |
| 2 | Datos | Tabla propia + base de datos del espacio + importar/pegar CSV |
| 3 | Tipos | Barras/columnas, líneas/áreas, pastel/anillo, radar (polígono regular), dispersión/burbujas, mapa de calor/treemap, embudo/cascada/medidor, estadísticas y financieras (ver catálogo) |
| 4 | Motor | SVG propio con `d3-scale`/`d3-shape` (sin librería de gráficas) |
| 5 | Estilo | Esencial: título, leyenda, etiquetas, cuadrícula, ejes (título, lineal/log, mín/máx), paleta del tema o por serie |
| 6 | Interacción | Tooltip, leyenda que oculta/muestra series y resaltado; animación de entrada que respeta «reducir movimiento» |
| 7 | Edición | Panel lateral con tipo, hoja de datos y estilo, con vista previa en vivo |
| 8 | Exportar | PNG, SVG, CSV y como imagen/tabla en la exportación de la página |
| 9 | Enlace a BD | Agrupar y agregar (suma, promedio, conteo, mín, máx), series por columna de agrupación y filtro; se actualiza sola |
| 10 | Insertar | Menú «/» con galería de tipos y datos de ejemplo; atajos por tipo |
| 11 | Rendimiento | Hasta 5 000 puntos fluido; por encima se muestrea/agrega con aviso; render diferido fuera de pantalla |
| 12 | Accesibilidad | Texto alternativo automático, tabla de datos como alternativa, teclado, paletas aptas para daltonismo y contraste AA |
| 13 | Fuera de alcance | Datos externos/tiempo real, mapas geográficos y 3D, modelos estadísticos (regresión, pronóstico, tendencias calculadas), dashboards con filtros cruzados |


### Dudas abiertas (se resuelven en el plan)
- **Volumen de trabajo:** 30+ tipos en SVG propio es la parte más grande; el plan debe ordenar por familias y entregar valor por incrementos (barras/líneas/pastel primero).
- **Exportar a PNG** requiere rasterizar el SVG con estilos de tema incrustados; validar en web y Tauri.
- **BlockNote:** un bloque personalizado con panel lateral debe convivir con el modelo de bloques y Yjs; revisar cómo se guardan los datos grandes (hoja de datos) en el documento colaborativo.
- **Tamaño del documento:** hojas de datos de miles de filas dentro de la página pueden engordar el documento y el respaldo; decidir en el plan si los datos grandes viven en un activo aparte.
- **Agregaciones sobre bases de datos** deben reutilizar el motor de filtros y consultas existente (`content/databases`) sin duplicarlo.
