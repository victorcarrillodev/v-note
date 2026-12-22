# Tareas — Spec 018: Fixtures

## §1 Corrector ortográfico

### Fase 1 — Diagnóstico y foco
- [x] T-001: Crear ficha ODD (`odd/tasks/fixtures-corrector.md`) y Spec 018 (`spec.md`, `plan.md`, `tasks.md`).
- [ ] T-002: Reproducir con prueba el subrayado que persiste tras agregar/corregir palabras y fijar la causa.
- [ ] T-003: `SidePanel`: devolver el foco solo al cerrar; `onClose` estable en `SpellReviewHost` y `WorkspaceReviewHost`; no re-renderizar si `errors` no cambia.
- [ ] T-004: `ChangeBox`: precarga de la primera sugerencia sin pisar lo escrito, clic en sugerencia rellena, teclado Enter / Ctrl+Enter / Esc / ↑↓. Pruebas.

### Fase 2 — Diccionario por alcance
- [ ] T-005: `PersonalDictionary` con alcances página/espacio/global (precedencia: cualquiera), notificación y refresco inmediato en editor, panel, `SpellField` y revisión del espacio.
- [ ] T-006: Puerto y adaptadores web/Tauri por espacio y por página; incluir en respaldo/sync.
- [ ] T-007: Botón dividido «Agregar al diccionario» y marcar inglés permitido (`markAsEnglish`) según RF-5.
- [ ] T-008: Lista de palabras por alcance en Ajustes del corrector (quitar y mover).

### Fase 3 — Animaciones y UI
- [ ] T-009: `SidePanel` con salida animada y keyframes `v-sidepanel-out` en `build-css.ts`; pruebas.
- [ ] T-010: Transiciones de tarjeta, chips y botones con tokens de motion.
- [ ] T-011: Rediseño de la tarjeta (RF-12), navegación Anterior/Siguiente con contador (RF-13), aviso de inglés corto y sección «posible inglés» (RF-14).
- [ ] T-012: i18n es-MX/en y paridad.

### Cierre
- [ ] T-013: e2e Playwright de los 3 bugs.
- [ ] T-014: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y estado de la spec.

## §2 Copiar y pegar bloques

### Fase 4 — Diagnóstico y copia
- [ ] T-015: Matriz de pruebas por tipo de bloque (copiar → pegar) para reproducir y listar qué falla y en qué formato.
- [ ] T-016: `copyBlock`: `try/catch`, aviso de error y mismo mecanismo para Cortar y Duplicar. Pruebas.
- [ ] T-017: Selección por arrastre y por asa + Ctrl/Cmd+C copian el bloque completo. Pruebas.

### Fase 5 — Pegado
- [ ] T-018: El evento `copy` emite `blocknote/html`; añadir serialización en `schema.tsx` donde falte.
- [ ] T-019: `pasteHandler` consume `blocknote/html` validado contra el esquema; ida y vuelta por tipo de bloque.
- [ ] T-020: `sanitizeHtml` sigue bloqueando HTML externo peligroso; pruebas de no regresión.
- [ ] T-021: Texto + HTML con formato al pegar en otras aplicaciones.
- [ ] T-022: Solo si hace falta: puerto de portapapeles y adaptadores web/Tauri (`vnote-platform`).

- [ ] T-026: Copiar varios bloques con sus hijos conservando orden y jerarquía (RF-25). Pruebas.
- [ ] T-027: Pegado de vista de base de datos: enlace en el mismo espacio y duplicado con filas en otro espacio (RF-26). Pruebas.
- [ ] T-028: Copiar adjuntos (imágenes y archivos) al espacio destino y marcar enlaces rotos (RF-27). Pruebas.
- [ ] T-029: Posición del pegado y aviso «Copiado» / error, con i18n es-MX/en (RF-28).

### Cierre
- [ ] T-023: e2e Playwright (tres vías, cortar, duplicar; misma página y otra página).
- [ ] T-024: Verificación en escritorio real (Linux y Windows) con `vnote-verify-desktop`.
- [ ] T-025: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y el estado de la spec.

## §3 Encabezados

### Fase 6 — Medición y alineación
- [ ] T-030: Medir y reproducir con Playwright, por nivel H1 a H6 y desplegables, la alineación del asa y del + con la primera línea, los márgenes y la posición de los menús; fijar la causa.
- [ ] T-031: Alinear asa de 6 puntos y botón + con la primera línea de cada nivel (RF-29). Pruebas.
- [ ] T-032: Espaciado por nivel con tokens, más arriba que abajo, sin cambiar tamaños (RF-30/34). Pruebas.

### Fase 7 — Selectores y robustez
- [ ] T-033: Anclar el selector de nivel y el menú «/» al bloque (RF-31). Pruebas.
- [ ] T-034: Encabezados desplegables: flecha y contenido anidado (RF-32).
- [ ] T-035: Matriz de fuente de encabezados por página, tema claro/oscuro y zoom (RF-33).

- [ ] T-039: Reproducir y medir el salto de cursor, texto y espacio al convertir un párrafo por «/», selector de nivel, Markdown y «Convertir en…» (RF-36).
- [ ] T-040: Eliminar el retraso: estilo, espacio y cursor se actualizan en el mismo fotograma, sin transiciones.
- [ ] T-041: Prueba e2e que compara medidas del cursor y del bloque en fotogramas consecutivos tras convertir.

### Cierre
- [ ] T-036: e2e de medidas en Playwright (H1 a H6) y coherencia de diseño sin crecer líneas base.
- [ ] T-037: Verificación en escritorio real (Linux y Windows) con `vnote-verify-desktop` y revisión visual de la persona (RF-35).
- [ ] T-038: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y el estado de la spec.

## §4 Bloque de código

### Fase 8 — Menú de ejecución
- [ ] T-042: Reproducir con prueba el fallo del menú de flecha de «Ejecutar» dentro del editor y fijar la causa.
- [ ] T-043: Arreglar el menú: abre, responde al clic y ejecuta la opción elegida; ejecución directa en bloques independientes (RF-37/38). Pruebas.

### Fase 9 — Selector de archivos
- [ ] T-044: Menú desplegable de archivos con «Independiente», archivos de la página y «Nuevo archivo…» (nombre, lenguaje y fragmentos), en lugar del desplegable y el campo de nombre (RF-39).
- [ ] T-045: «Nuevo archivo…» en línea, renombrar en todos los fragmentos y rechazo de nombres vacíos o duplicados (RF-40). Pruebas.
- [ ] T-046: Lenguaje heredado al elegir archivo y desaparición de archivos sin fragmentos (RF-41/42). Pruebas.
- [ ] T-047: i18n es-MX/en con paridad (RF-44).

### Fase 10 — Vista de archivo completo
- [ ] T-051: Decidir el motor del editor de la vista (extender el propio o añadir una dependencia) y documentarlo en la ficha.
- [ ] T-052: Dominio puro: unir fragmentos con límites, repartir texto editado, dividir, unir y reordenar sin mover bloques intermedios (RF-46/47/49). Pruebas.
- [ ] T-053: Prop `hidden` en `codeBlock`, colapsar (temporal) y ocultar con línea compacta y «Mostrar» (RF-55). Pruebas.
- [ ] T-054: Vista a pantalla completa: apertura desde el botón y doble clic en la etiqueta, pestañas, margen con numeración continua, separadores «fragmento n/total» ocultables (RF-45/46/48).
- [ ] T-055: Barra de estado, plegado, resalte de línea, buscar/reemplazar e ir a línea (RF-50).
- [ ] T-056: Autocompletado y pares, comentar y mover líneas, Tab/Shift+Tab y sangría automática (RF-51).
- [ ] T-057: Dividir, unir y reordenar desde la vista, con deshacer (RF-49).
- [ ] T-058: Ejecutar el archivo con el texto actual y panel de salida (RF-52).
- [ ] T-059: Historial propio y aplicación como un solo paso al cerrar (RF-53).
- [ ] T-060: Ajustes por persona: tema, tamaño de fuente, ajuste de línea y sangría (RF-54).
- [ ] T-061: Accesibilidad (teclado, lector de pantalla, foco atrapado, Esc) e i18n es-MX/en (RF-56/57).
- [ ] T-062: Exportar/importar y descargar con fragmentos ocultos incluidos (RF-55).
- [ ] T-063: Conservar fragmentos vacíos y aplicar al cerrar sin preguntar (RF-58, RF-53). Pruebas.
- [ ] T-064: Botón «+» y renombrar desde las pestañas (RF-59). Pruebas.
- [ ] T-065: Detectar cambios externos y mostrar el banner «Recargar / Conservar mis cambios» (RF-60). Pruebas.

### Cierre
- [ ] T-048: e2e Playwright de ejecución real en Python y JavaScript por los tres modos, y de la vista completa (editar, dividir, unir, reordenar, ejecutar, cerrar y deshacer).
- [ ] T-049: Verificación en escritorio real (Linux y Windows) con `vnote-verify-desktop`.
- [ ] T-050: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y el estado de la spec.

## §5 Columnas

### Fase 11 — Modelo y arrastre
- [ ] T-066: Prop `width` en `column`, reparto en partes iguales y redimensionado de dos columnas adyacentes con mínimo ~15 % y ajuste a proporciones, en dominio puro (RF-62/66). Pruebas.
- [ ] T-067: Estilo por ancho con variable CSS y apilado por debajo de 640 px ignorando los anchos (RF-70). Pruebas.
- [ ] T-068: Tirador accesible entre columnas, visible al pasar el cursor y al editar, con arrastre por punteros y Shift sin ajuste (RF-61/62).
- [ ] T-069: Teclado en el tirador con flechas y roles ARIA (RF-65). Pruebas.

### Fase 12 — Menú y persistencia
- [ ] T-070: Barra flotante sobre la fila con proporciones y campo de porcentaje con validación (RF-63/64). Pruebas.
- [ ] T-071: Restablecer, agregar/quitar columnas (conservando contenido) e intercambiar orden con «Mover a la izquierda/derecha» (RF-67/68/69). Pruebas.
- [ ] T-072: Persistencia en respaldo, exportación e importación (RF-66).
- [ ] T-073: i18n es-MX/en con paridad y componentes de diseño (RF-71).

### Cierre
- [ ] T-074: e2e Playwright de anchos medidos (arrastre, menú, valor, teclado, recarga y vista apilada).
- [ ] T-075: Verificación en escritorio real (Linux y Windows) con `vnote-verify-desktop`.
- [ ] T-076: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y el estado de la spec.

## §6 Sticky notes: grupos

### Fase 13 — Dominio y servicio
- [ ] T-077: Dominio puro en `domain/layout.ts`: grupo destino al soltar, mover grupo con sus notas, crecimiento del grupo, recolocar dentro del grupo y agrupar una selección (RF-72/73/74/80). Pruebas.
- [ ] T-078: Servicio: asignar y quitar `groupId`, mover grupo con miembros, redimensionar y borrar grupo liberando notas (RF-72/75/79). Pruebas.
- [ ] T-079: Datos existentes: respetar `groupId` y recolocar notas fuera de su grupo al abrir el lienzo; persistencia de `collapsed` y migración si hace falta (RF-82/77). Pruebas.

### Fase 14 — Lienzo y cuadrícula
- [ ] T-080: Soltar nota en grupo, sacarla arrastrando fuera o a otro grupo, y mover el grupo con sus notas en el lienzo (RF-72/73/75).
- [ ] T-081: Retroalimentación al arrastrar: resaltado del destino, indicador «Soltar para agregar a…», atenuado y animación con `prefers-reduced-motion` (RF-76).
- [ ] T-082: Cabecera del grupo (título, color, contador), colapsar/expandir, tirador de redimensión y crecimiento automático; acomodo libre limitado al área (RF-74/77/78).
- [ ] T-083: Selección múltiple de notas y «Agrupar»; «Quitar del grupo» y «Agregar a grupo» en el menú de la nota, con teclado (RF-80/75/84).
- [ ] T-084: Vista de cuadrícula por secciones de grupo (RF-83).
- [ ] T-085: i18n es-MX/en con paridad y componentes de diseño (RF-84).

### Fase 15 — Colores de las notas
- [ ] T-089: Mover `AccentPicker` y `savedAccents` a `packages/shared/src/design/`, actualizar las importaciones de `content/pages` y mantener sus pruebas (RF-92).
- [ ] T-090: Lista «Míos»: renombrar, editar y borrar (hasta 64), válido para páginas y notas; incluirla en el respaldo y en `portablePrefs` (RF-88). Pruebas.
- [ ] T-091: Modelo: color de nota y grupo como valor de acento, `colorStyle` en la nota, mapeo de los 7 colores a la paleta Vivos y migración de datos web y escritorio (RF-89). Pruebas.
- [ ] T-092: Selector de color de notas y grupos con las paletas Vivos, Pastel, Degradados y Míos, y el interruptor «Lleno / Con panel» (RF-85/86).
- [ ] T-093: Presentación de la nota en los dos estilos, con contraste AA automático y mismo color en ambos temas; cabecera de grupo con la paleta (RF-86/87).
- [ ] T-094: Aplicar el selector en nota rápida, crear nota, convertir en nota y notas relacionadas de las páginas (RF-90).
- [ ] T-095: Filtro por colores en uso del tablero (RF-91). Pruebas.
- [ ] T-096: Prueba automática de contraste AA de las tres paletas y los dos estilos (RF-93).
- [ ] T-097: i18n es-MX/en con paridad y coherencia de diseño sin crecer líneas base (RF-92).

### Cierre
- [ ] T-086: e2e Playwright de grupos (soltar, mover, redimensionar, sacar, colapsar y agrupar selección).
- [ ] T-087: Verificación en escritorio real (Linux y Windows) con `vnote-verify-desktop`.
- [ ] T-088: `bun run typecheck` y `bun run test` en verde; actualizar `odd/backlog.md` y el estado de la spec.
