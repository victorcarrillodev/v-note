---
"@vnote/desktop": patch
"@vnote/mobile": patch
"@vnote/web": patch
"@vnote/modules": patch
"@vnote/platform-tauri": patch
"@vnote/platform-web": patch
"@vnote/shared": patch
---

Release 0.5.1-beta.0:

- Respaldo con Google Drive: soporte para secreto OAuth propio en el llavero, guardado directo al conectar, descarga de carpetas y mensajes de error claros en español.
- Ejecución de código: entrada interactiva (`stdin`) línea por línea, soporte interactivo en Python, semilla aleatoria y descarga de salida de texto.
- Compatibilidad Windows de spec 018: correcciones en manejo de archivos, sincronización, ejecución de código, lector y pruebas E2E.
- Sistema de diseño y catálogo: unificación de estilos en `@vnote/shared/design`, paletas de acento ampliadas (4×84 + grises) y catálogo de diseño en 3 pilares.
- Mejoras generales en sticky notes, corrector ortográfico, importación/exportación y controles de superposición (modales, popovers y gestión de foco).
