# @vnote/desktop

## 0.5.3-beta.0

### Patch Changes

- Release 0.5.3-beta.0:
  
  - Pantalla de bienvenida editorial renovada a sangre completa: mitad izquierda de borde a borde con 5 videos dinámicos HD optimizados (`1080×1080 @ 30fps`, 30 s c/u, sin barra superpuesta) en selección aleatoria inicial y reproducción secuencial continua, y mitad derecha con logotipo protagonista (`52px`), títulos ampliados y sin etiqueta de privacidad redundante.
  - Cada video abre las ventanas y funciones desde el primer cuadro (`0.0s`), rota entre 3 mundos de patrones geométricos y orgánicos (Bauhaus, Pop-Modern, Memphis, Chevron y Material 3) y muestra transiciones orgánicas claro ↔ oscuro.
  - Carga más rápida y robusta: activos empaquetados mediante importación estática explícita, prioridad a MP4 H.264 `+faststart` con respaldo WebM VP9, póster WebP inmediato sin parpadeos y compatibilidad verificada en Windows (WebView2, respaldo sin códecs N/KN, `prefers-reduced-motion` y binarios en `.gitattributes`).
- Updated dependencies []:
  - @vnote/modules@0.5.3-beta.0
  - @vnote/platform-tauri@0.5.3-beta.0
  - @vnote/platform-web@0.5.3-beta.0
  - @vnote/shared@0.5.3-beta.0

## 0.5.2-beta.0

### Patch Changes

- Release 0.5.2-beta.0:
  
  - Lanzador minimalista al inicio (cuando no hay página abierta en el espacio): encabezado del espacio, buscador rápido centrado con atajo (`Ctrl+K` / `⌘K`), acciones de creación rápida (*Nueva página*, *Nueva base de datos*, *Nuevo tablero*, *Sticky note* y *Captura rápida*), lista de hasta 6 páginas recientes con tiempo relativo y pie discreto de atajos multiplataforma.
  - Compatibilidad Windows verificada: atajos en formato `Ctrl+…` (sin `⌘`), protección contra falsos disparos con `AltGr` en teclado español, pruebas unitarias y E2E en Chromium/Blink.
  - Paridad completa i18n (`es-MX` / `en`) y coherencia visual con `@vnote/shared/design`.
- Updated dependencies []:
  - @vnote/modules@0.5.2-beta.0
  - @vnote/platform-tauri@0.5.2-beta.0
  - @vnote/platform-web@0.5.2-beta.0
  - @vnote/shared@0.5.2-beta.0

## 0.5.1-beta.0

### Patch Changes

- Release 0.5.1-beta.0:
  
  - Respaldo con Google Drive: soporte para secreto OAuth propio en el llavero, guardado directo al conectar, descarga de carpetas y mensajes de error claros en español.
  - Ejecución de código: entrada interactiva (`stdin`) línea por línea, soporte interactivo en Python, semilla aleatoria y descarga de salida de texto.
  - Compatibilidad Windows de spec 018: correcciones en manejo de archivos, sincronización, ejecución de código, lector y pruebas E2E.
  - Sistema de diseño y catálogo: unificación de estilos en `@vnote/shared/design`, paletas de acento ampliadas (4×84 + grises) y catálogo de diseño en 3 pilares.
  - Mejoras generales en sticky notes, corrector ortográfico, importación/exportación y controles de superposición (modales, popovers y gestión de foco).
- Updated dependencies []:
  - @vnote/modules@0.5.1-beta.0
  - @vnote/platform-tauri@0.5.1-beta.0
  - @vnote/platform-web@0.5.1-beta.0
  - @vnote/shared@0.5.1-beta.0

## 0.5.0-beta.2

### Minor Changes

- Spec 018 (Fixtures — correcciones y pulido, §1–§8):
  
  - Corrector ortográfico por alcance (página, espacio y global), campo «Cambiar por» y panel animado.
  - Copiar, cortar y duplicar bloques preservando formato, adjuntos y bases de datos.
  - Encabezados H1–H6 alineados sin saltos al convertir.
  - Bloque de código con selector de archivos, menú de ejecución y vista de archivo completo.
  - Columnas redimensionables por arrastre, menú, porcentaje y teclado.
  - Sticky notes con grupos encapsulados, paletas Vivos/Pastel/Degradados/Míos y estilos Lleno/Con panel.
  - Creador de colores propios corregido en opciones de página y compartido en toda la app.
  - Sincronización entre equipos sin conflictos falsos: fusión por bloque y propiedad con punto común local, versiones desplazadas en «Versiones», sincronización al cerrar, limpieza de copias heredadas idénticas con punto de seguridad y pantalla de revisión lado a lado.

### Patch Changes

- Updated dependencies []:
  - @vnote/modules@0.5.0-beta.2
  - @vnote/platform-tauri@0.5.0-beta.2
  - @vnote/platform-web@0.5.0-beta.2
  - @vnote/shared@0.5.0-beta.1

## 0.5.0-beta.1

### Minor Changes

- Bloques de código que forman un solo archivo: varios bloques con el mismo nombre de archivo en una página se ven fragmentados (`n/total`, borde y números de línea continuos), heredan el lenguaje del primero y se ejecutan juntos con «Ejecutar» (o solo el fragmento desde el menú de la flecha). Se exportan e importan en Markdown con `file=` y se pueden descargar como un solo archivo. Además, Tab completa la sugerencia de autocompletado del bloque de código.

### Patch Changes

- Updated dependencies []:
  - @vnote/modules@0.5.0-beta.1
  - @vnote/platform-tauri@0.4.1-beta.1
  - @vnote/platform-web@0.4.1-beta.1

## 0.4.1-beta.0

### Patch Changes

- Diagramas: 16 figuras nuevas de infraestructura (servidor, cortafuegos, router, computadora, móvil, persona, internet, disco, balanceador de carga, API, caché, candado, servicio, correo, paquete y monitor), atajos S y U, y panel «Formato» en la vista ampliada (Ctrl/Cmd+Mayús+K lo oculta).
- Updated dependencies []:
  - @vnote/modules@0.4.1-beta.0
  - @vnote/platform-tauri@0.4.1-beta.0
  - @vnote/platform-web@0.4.1-beta.0
  - @vnote/shared@0.4.1-beta.0

## 0.4.0-beta.0

### Minor Changes

- Diagramas unificados (spec 017): galería de plantillas, familias Mermaid 12.3, temas y estilos coherentes, Modo repaso con tarjetas, subpágina desde nodo, título y pie de figura, exportación individual y migración de diagramas a la versión 3. Mejoras de accesibilidad en la edición de etiquetas de conectores.

### Patch Changes

- Updated dependencies []:
  - @vnote/modules@0.4.0-beta.0
  - @vnote/platform-tauri@0.4.0-beta.0
  - @vnote/platform-web@0.4.0-beta.0
  - @vnote/shared@0.4.0-beta.0

## 0.3.2-beta.0

### Patch Changes

- Bienvenida visual sin tecnicismos con tour Spotlight interactivo y guía renovada, rediseño completo a Sticky notes con conexión total a páginas/búsqueda/etiquetas/recordatorios/grafo, mejoras del corrector ortográfico, corrección del modal de respaldo al iniciar desde cero y correcciones de selectores y movimiento de componentes en Windows.
- Updated dependencies []:
  - @vnote/modules@0.3.2-beta.0
  - @vnote/platform-tauri@0.3.2-beta.0
  - @vnote/platform-web@0.3.2-beta.0
  - @vnote/shared@0.3.2-beta.0

## 0.3.0-beta.1

### Minor Changes

- Visor a pantalla completa para imágenes y PDFs, colores semánticos en la barra de formato, nuevo módulo de Post-its (cuadrícula y lienzo libre 2D, captura rápida, respaldo y búsqueda) y cierre de refactor ponytail.

### Patch Changes

- Updated dependencies []:
  - @vnote/modules@0.3.0-beta.1
  - @vnote/platform-tauri@0.3.0-beta.1
  - @vnote/platform-web@0.3.0-beta.1
  - @vnote/shared@0.3.0-beta.1

## 0.2.1-beta.0

### Minor Changes

- - **Bienvenida y primeros pasos (Spec 012):** nueva pantalla inicial para elegir almacenamiento local, Google Drive o GitHub; creación automática de «Mis apuntes» y Espacio de Bienvenida con «Introducción rápida» y «Guía completa a detalle»; modal de bienvenida en 4 pasos y rediseño de Espacios de Trabajo en tarjetas.
  - **Atajos de teclado en texto (`<kbd>`):** soporte para escribir `[[kbd:Ctrl+K]]`, `<kbd>...</kbd>`, `/atajo` y botón en la barra de formato, con exportación `<kbd>` en Markdown y HTML.
  - **Corrector ortográfico estilo Word:** español como idioma principal, palabras en inglés permitidas sin marcarse como error, clasificación por tipo (ortografía, duda, posible inglés, preguntas en español) y panel lateral estilo Word.
  - **Respaldo y sincronización:** renovación automática de token OAuth ante HTTP 401, recuperación inmediata al volver la conexión y botón directo de reconexión en sesiones expiradas.
  - **Escritorio Windows:** habilitado el reposicionamiento y arrastrar/soltar de listas de verificación y bloques (`dragDropEnabled: false`).

### Patch Changes

- Updated dependencies []:
  - @vnote/modules@0.1.0-beta.1
  - @vnote/platform-tauri@0.1.0-beta.1
  - @vnote/platform-web@0.1.0-beta.1
  - @vnote/shared@0.1.0-beta.1
