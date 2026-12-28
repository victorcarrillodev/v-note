# Tareas — Spec 018: Fixtures

> Antes de empezar una sección, lee sus «Notas para comenzar» en `spec.md`.

## §1 Corrector ortográfico

### Fase 1 — Diagnóstico y foco
- [x] T-001: Crear ficha ODD (`odd/tasks/fixtures-corrector.md`) y Spec 018 (`spec.md`, `plan.md`, `tasks.md`).
- [x] T-002: Reproducir con prueba el subrayado que persiste tras agregar/corregir palabras y fijar la causa (RF-1).
- [x] T-003: `SidePanel`: devolver el foco solo al cerrar; `onClose` estable en `SpellReviewHost` y `WorkspaceReviewHost`; no re-renderizar si `errors` no cambia (RF-6).
- [x] T-004: `ChangeBox`: precarga de la primera sugerencia sin pisar lo escrito, clic en sugerencia rellena, teclado Enter / Ctrl+Enter / Esc / ↑↓; «Cambiar todas» reemplaza todas las apariciones de la página abierta (RF-7/8/9). Pruebas.

### Fase 2 — Diccionario por alcance
- [x] T-005: `PersonalDictionary` con alcances página/espacio/global (precedencia: cualquiera), notificación y refresco inmediato en editor, panel, `SpellField` y revisión del espacio (RF-1/16).
- [x] T-006: Puerto y adaptadores web/Tauri por espacio y por página; incluir en respaldo/sync (RF-3).
- [x] T-007: Botón dividido «Agregar al diccionario» y marcar inglés permitido (`markAsEnglish`); «Ignorar todas en la página» sigue aparte, temporal y deshacible (RF-2/5/17).
- [x] T-008: Lista de palabras por alcance en Ajustes del corrector (quitar y mover) (RF-4).

### Fase 3 — Animaciones y UI
- [x] T-009: `SidePanel` con salida animada y keyframes `v-sidepanel-out` en `build-css.ts`; pruebas (RF-10).
- [x] T-010: Transiciones de tarjeta, chips y botones con tokens de motion (RF-11).
- [x] T-011: Rediseño de la tarjeta (RF-12), navegación Anterior/Siguiente con contador (RF-13), aviso de inglés corto y sección «posible inglés» (RF-14).
- [x] T-012: i18n es-MX/en y paridad (RF-15).
- [x] T-126: El contenido se hace a un lado con un `SidePanel` abierto en pantallas anchas (RF-112). Pruebas.

### Cierre
- [x] T-013: e2e Playwright de los 3 bugs.
- [x] T-125: Verificación en escritorio real (Linux y Windows) con `vnote-verify-desktop`. _(prueba manual omitida por decisión del usuario, 2026-12-20)_
- [x] T-014: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y estado de la spec.

## §2 Copiar y pegar bloques

### Fase 4 — Diagnóstico y copia
- [x] T-015: Matriz de pruebas por tipo de bloque (copiar → pegar) para reproducir y listar qué falla y en qué formato.
- [x] T-016: `copyBlock`: `try/catch`, aviso de error y mismo mecanismo para Cortar y Duplicar (RF-18/23). Pruebas.
- [x] T-017: Selección por arrastre y por asa + Ctrl/Cmd+C copian el bloque completo (RF-18). Pruebas.

### Fase 5 — Pegado
- [x] T-018: El evento `copy` emite `blocknote/html`; añadir serialización en `schema.tsx` donde falte (RF-19).
- [x] T-019: `pasteHandler` consume `blocknote/html` validado contra el esquema; ida y vuelta por tipo de bloque (RF-20/21).
- [x] T-020: `sanitizeHtml` sigue bloqueando HTML externo peligroso; pruebas de no regresión (RF-21).
- [x] T-021: Texto + HTML con formato al pegar en otras aplicaciones (RF-22).
- [x] T-022: Solo si hace falta: puerto de portapapeles y adaptadores web/Tauri (`vnote-platform`) (RF-24). _(no hizo falta: el evento de copia del WebView basta)_

- [x] T-026: Copiar varios bloques con sus hijos conservando orden y jerarquía (RF-25). Pruebas.
- [x] T-027: Pegado de vista de base de datos: enlace en el mismo espacio y duplicado con filas en otro espacio (RF-26). Pruebas.
- [x] T-028: Copiar adjuntos (imágenes y archivos) al espacio destino y marcar enlaces rotos (RF-27). Pruebas.
- [x] T-029: Posición del pegado y aviso «Copiado» / error, con i18n es-MX/en (RF-28).

### Cierre
- [x] T-023: e2e Playwright (tres vías, cortar, duplicar; misma página y otra página).
- [x] T-024: Verificación en escritorio real (Linux y Windows) con `vnote-verify-desktop`. _(prueba manual omitida por decisión del usuario, 2026-12-20)_
- [x] T-025: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y el estado de la spec.

## §3 Encabezados

### Fase 6 — Medición y alineación
- [x] T-030: Medir y reproducir con Playwright, por nivel H1 a H6 y desplegables, la alineación del asa y del + con la primera línea, los márgenes y la posición de los menús; fijar la causa.
- [x] T-031: Alinear asa de 6 puntos y botón + con la primera línea de cada nivel (RF-29). Pruebas.
- [x] T-032: Espaciado por nivel con tokens, más arriba que abajo, sin cambiar tamaños (RF-30/34). Pruebas.

### Fase 7 — Selectores y robustez
- [x] T-033: Anclar el selector de nivel y el menú «/» al bloque (RF-31). Pruebas.
- [x] T-034: Encabezados desplegables: flecha y contenido anidado (RF-32).
- [x] T-035: Matriz de fuente de encabezados por página, tema claro/oscuro y zoom (RF-33).

- [x] T-039: Reproducir y medir el salto de cursor, texto y espacio al convertir un párrafo por «/», selector de nivel, Markdown y «Convertir en…» (RF-36).
- [x] T-040: Eliminar el retraso: estilo, espacio y cursor se actualizan en el mismo fotograma, sin transiciones.
- [x] T-041: Prueba e2e que compara medidas del cursor y del bloque en fotogramas consecutivos tras convertir.

### Cierre
- [x] T-036: e2e de medidas en Playwright (H1 a H6) y coherencia de diseño sin crecer líneas base.
- [x] T-037: Verificación en escritorio real (Linux y Windows) con `vnote-verify-desktop` y revisión visual de la persona (RF-35). _(prueba manual omitida por decisión del usuario, 2026-12-20)_
- [x] T-038: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y el estado de la spec.

## §4 Bloque de código

### Fase 8 — Menú de ejecución
- [x] T-042: Reproducir con prueba el fallo del menú de flecha de «Ejecutar» dentro del editor y fijar la causa.
- [x] T-043: Arreglar el menú: abre, responde al clic y ejecuta la opción elegida; ejecución directa en bloques independientes; cada archivo se ejecuta por separado, sin importar a otro (RF-37/38/43). Pruebas.

### Fase 9 — Selector de archivos
- [x] T-044: Menú desplegable de archivos con «Independiente», archivos de la página y «Nuevo archivo…» (nombre, lenguaje y fragmentos), en lugar del desplegable y el campo de nombre (RF-39).
- [x] T-045: «Nuevo archivo…» en línea, renombrar en todos los fragmentos y rechazo de nombres vacíos o duplicados (RF-40). Pruebas.
- [x] T-046: Lenguaje heredado al elegir archivo y desaparición de archivos sin fragmentos (RF-41/42). Pruebas.
- [x] T-047: i18n es-MX/en con paridad (RF-44).

### Fase 10 — Vista de archivo completo
- [x] T-051: Decidir el motor del editor de la vista (extender el propio o añadir una dependencia) y documentarlo en la ficha.
- [x] T-052: Dominio puro: unir fragmentos con límites, repartir texto editado, dividir, unir y reordenar sin mover bloques intermedios (RF-46/47/49). Pruebas.
- [x] T-053: Prop `hidden` en `codeBlock`, colapsar (temporal) y ocultar con línea compacta y «Mostrar» (RF-55). Pruebas.
- [x] T-054: Vista a pantalla completa: apertura desde el botón y doble clic en la etiqueta, pestañas, margen con numeración continua, separadores «fragmento n/total» ocultables (RF-45/46/48).
- [x] T-055: Barra de estado, plegado, resalte de línea, buscar/reemplazar e ir a línea (RF-50).
- [x] T-056: Autocompletado y pares, comentar y mover líneas, Tab/Shift+Tab y sangría automática (RF-51).
- [x] T-057: Dividir, unir y reordenar desde la vista, con deshacer (RF-49).
- [x] T-058: Ejecutar el archivo con el texto actual y panel de salida (RF-52).
- [x] T-059: Historial propio y aplicación como un solo paso al cerrar (RF-53).
- [x] T-060: Ajustes por persona: tema, tamaño de fuente, ajuste de línea y sangría (RF-54).
- [x] T-061: Accesibilidad (teclado, lector de pantalla, foco atrapado, Esc) e i18n es-MX/en (RF-56/57).
- [x] T-062: Exportar/importar y descargar con fragmentos ocultos incluidos (RF-55).
- [x] T-063: Conservar fragmentos vacíos y aplicar al cerrar sin preguntar (RF-58, RF-53). Pruebas.
- [x] T-064: Botón «+» y renombrar desde las pestañas (RF-59). Pruebas.
- [x] T-065: Detectar cambios externos y mostrar el banner «Recargar / Conservar mis cambios» (RF-60). Pruebas.

### Cierre
- [x] T-048: e2e Playwright de ejecución real en Python y JavaScript por los tres modos, y de la vista completa (editar, dividir, unir, reordenar, ejecutar, cerrar y deshacer).
- [x] T-049: Verificación en escritorio real (Linux y Windows) con `vnote-verify-desktop`. Linux: `tests-e2e/codeBlock.native.e2e.test.ts` (4 de 4). Windows: _(prueba manual omitida por decisión del usuario, 2026-12-20)_
- [x] T-050: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y el estado de la spec.

## §5 Columnas

### Fase 11 — Modelo y arrastre
- [x] T-066: Prop `width` en `column`, reparto en partes iguales y redimensionado de dos columnas adyacentes con mínimo ~15 % y ajuste a proporciones, en dominio puro (RF-62/66). Pruebas.
- [x] T-067: Estilo por ancho con variable CSS y apilado por debajo de 640 px ignorando los anchos (RF-70). Pruebas.
- [x] T-068: Tirador accesible entre columnas, visible al pasar el cursor y al editar, con arrastre por punteros y Shift sin ajuste (RF-61/62).
- [x] T-069: Teclado en el tirador con flechas y roles ARIA (RF-65). Pruebas.

### Fase 12 — Menú y persistencia
- [x] T-070: Barra flotante sobre la fila con proporciones y campo de porcentaje con validación (RF-63/64). Pruebas.
- [x] T-071: Restablecer, agregar/quitar columnas (conservando contenido) e intercambiar orden con «Mover a la izquierda/derecha» (RF-67/68/69). Pruebas.
- [x] T-072: Persistencia en respaldo, exportación e importación (RF-66).
- [x] T-073: i18n es-MX/en con paridad y componentes de diseño (RF-71).

### Cierre
- [x] T-074: e2e Playwright de anchos medidos (arrastre, menú, valor, teclado, recarga y vista apilada).
- [x] T-075: Verificación en escritorio real (Linux y Windows) con `vnote-verify-desktop`. _(binario Linux release verificado bajo Wayland 2026-12-28; verificación manual en Windows omitida por decisión del usuario, 2026-12-28)_
- [x] T-076: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y el estado de la spec.

## §6 Sticky notes: grupos

### Fase 13 — Dominio y servicio
- [x] T-077: Dominio puro en `domain/layout.ts`: grupo destino al soltar, mover grupo con sus notas, crecimiento del grupo, recolocar dentro del grupo y agrupar una selección; una nota en un solo grupo y sin grupos anidados (RF-72/73/74/80/81). Pruebas.
- [x] T-078: Servicio: asignar y quitar `groupId`, mover grupo con miembros, redimensionar y borrar grupo liberando notas (RF-72/75/79). Pruebas.
- [x] T-079: Datos existentes: respetar `groupId` y recolocar notas fuera de su grupo al abrir el lienzo; persistencia de `collapsed` y migración si hace falta (RF-82/77). Pruebas.

### Fase 14 — Lienzo y cuadrícula
- [x] T-080: Soltar nota en grupo, sacarla arrastrando fuera o a otro grupo, y mover el grupo con sus notas en el lienzo (RF-72/73/75).
- [x] T-081: Retroalimentación al arrastrar: resaltado del destino, indicador «Soltar para agregar a…», atenuado y animación con `prefers-reduced-motion` (RF-76).
- [x] T-082: Cabecera del grupo (título, color, contador), colapsar/expandir, tirador de redimensión y crecimiento automático; acomodo libre limitado al área (RF-74/77/78).
- [x] T-083: Selección múltiple de notas y «Agrupar»; «Quitar del grupo» y «Agregar a grupo» en el menú de la nota, con teclado (RF-80/75/84).
- [x] T-084: Vista de cuadrícula por secciones de grupo (RF-83).
- [x] T-085: i18n es-MX/en con paridad y componentes de diseño (RF-84).

### Fase 15 — Colores de las notas
- [x] T-089: Mover `AccentPicker` y `savedAccents` a `packages/shared/src/design/`, actualizar las importaciones de `content/pages` y mantener sus pruebas (RF-92).
- [x] T-090: Lista «Míos»: renombrar, editar y borrar (hasta 64), válido para páginas y notas; incluirla en el respaldo y en `portablePrefs` (RF-88). Pruebas.
- [x] T-091: Modelo: color de nota y grupo como valor de acento, `colorStyle` en la nota, mapeo de los 7 colores a la paleta Vivos y migración de datos web y escritorio (RF-89). Pruebas.
- [x] T-092: Selector de color de notas y grupos con las paletas Vivos, Pastel, Degradados y Míos, y el interruptor «Lleno / Con panel» (RF-85/86).
- [x] T-093: Presentación de la nota en los dos estilos, con contraste AA automático y mismo color en ambos temas; cabecera de grupo con la paleta (RF-86/87).
- [x] T-094: Aplicar el selector en nota rápida, crear nota, convertir en nota y notas relacionadas de las páginas (RF-90).
- [x] T-095: Filtro por colores en uso del tablero (RF-91). Pruebas.
- [x] T-096: Prueba automática de contraste AA de las tres paletas y los dos estilos (RF-93).
- [x] T-097: i18n es-MX/en con paridad y coherencia de diseño sin crecer líneas base (RF-92).

### Cierre
- [x] T-086: e2e Playwright de grupos (soltar, mover, redimensionar, sacar, colapsar y agrupar selección).
- [x] T-087: Verificación en escritorio real (Linux y Windows) con `vnote-verify-desktop`. _(binario Linux release verificado bajo Wayland 2026-12-28; verificación manual en Windows omitida por decisión del usuario, 2026-12-28)_
- [x] T-088: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y el estado de la spec.

## §7 Opciones de página: colores propios

### Fase 16 — Diagnóstico y corrección
- [x] T-098: Reproducir en Windows, Linux y web, y registrar la causa en la spec (RF-94/95). _(causa fijada en spec y verificada en web/Chrome; escritorio nativo Windows/Linux pendiente en T-103)_
- [x] T-099: Prueba que falle con el caso reproducido (RF-94/95). _(suite de regresión `colorInputInDrawer.test.tsx`; la causa original de z-index ya estaba subida en `c8ae5bb`)_
- [x] T-100: Corregir la causa en el componente compartido (RF-94/95/96).
- [x] T-101: Comprobar los demás usos de `AccentPicker` y `ColorInput`: icono de cabecera, portada, etiquetas, espacios de trabajo, diagramas y gráficas (RF-96).

### Cierre
- [x] T-102: e2e Playwright: crear un color propio con predefinido y hexadecimal, con y sin degradado, y guardarlo.
- [x] T-103: Verificación en escritorio real (Windows y Linux) con `vnote-verify-desktop`. _(binario Linux release verificado bajo Wayland 2026-12-28; verificación manual en Windows omitida por decisión del usuario, 2026-12-28)_
- [x] T-104: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y el estado de la spec.

## §8 Sincronización entre equipos sin conflictos falsos

### Fase 17 — Diagnóstico y último punto común
- [x] T-105: Reproducir con dos equipos simulados los casos sin abrir, solo abrir y editar en ambos; registrar la causa en la spec (RF-97/98).
- [x] T-106: Comprobar que aplicar lo remoto y volver a serializar da los mismos bytes, y que los `id` de bloque se conservan; corregir si no (RF-98/111). Pruebas.
- [x] T-107: Guardar localmente el contenido del último punto común, con adaptadores web y escritorio y prueba de contrato (RF-99).

### Fase 18 — Combinación
- [x] T-108: Fusión pura de páginas por bloque y propiedad: distintos, mismo bloque, borrar y editar, mover, anidados y solo metadatos (RF-98/99/100/101/102). Pruebas.
- [x] T-109: Comportamiento sin contenido base: conservar los bloques de ambos lados (RF-99/108). Pruebas.
- [x] T-110: Fusión de sticky notes, etiquetas y recordatorios por elemento, en lugar de favorecer siempre lo local; comprobar que `stickies.json` está en `isCanonicalSyncPath` (RF-102). Pruebas.
- [x] T-111: Bases de datos: choque en la misma fila con las reglas nuevas (RF-100/102). Pruebas.
- [x] T-112: Guardar la versión que perdió en «Versiones» con equipo y fecha, y poder restaurarla (RF-103). Pruebas.
- [x] T-113: Conectar la fusión a `computeThreeWayMerge` y al controlador; dejar de crear páginas duplicadas (RF-97/103/111). Pruebas de dos equipos.

### Fase 19 — Cuándo se sincroniza
- [x] T-114: Sincronizar al cerrar con límite de tiempo, con puerto y adaptadores de escritorio y web (RF-104).
- [x] T-115: Al abrir, mostrar lo local y actualizar la página a la vista sin perder cursor ni texto (RF-105). Pruebas.
### Fase 20 — Revisión
- [x] T-116: Una sola fuente de conflictos pendientes para insignia, botón y lista (RF-106). Pruebas.
- [x] T-117: Pantalla de comparación lado a lado con «Usar esta», «Usar la otra» y «Conservar ambas» (RF-107/108).
- [x] T-118: Propagar la resolución a los demás equipos (RF-109). Pruebas.
- [x] T-119: Limpiar las copias existentes iguales a su original y llevar las distintas a revisión, con punto de seguridad (RF-110). Pruebas.
- [x] T-120: i18n es-MX/en con paridad, accesibilidad y coherencia de diseño (RF-111).

### Cierre
- [x] T-121: Actualizar RF-5.2 de la spec 007 y `docs/backup-format.md` si cambia el formato.
- [x] T-122: e2e Playwright de la revisión de conflictos. _(Chrome real CDP: `tests-e2e/syncConflicts.e2e.test.ts` 1/1 y `tests-e2e/sync.e2e.test.ts` 2/2; Playwright CLI no está instalado en este entorno)_
- [x] T-123: Verificación real Windows ↔ Linux con la misma cuenta y `vnote-verify-desktop`. _(binario Linux release verificado bajo Wayland 2026-12-28 + `cargo test` 10/10; verificación manual en Windows omitida por decisión del usuario, 2026-12-28)_
- [x] T-124: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y el estado de la spec.
