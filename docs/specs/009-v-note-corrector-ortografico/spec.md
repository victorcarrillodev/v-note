# Especificación 009 — Corrector ortográfico y diccionario

> **Estado:** implementada; pendiente T-25 (E2E en Chrome real) y verificación manual en la app. · Novena parte de v-note.
> **Alcance:** el QUÉ y el POR QUÉ. El diseño técnico está en `plan.md` y las tareas en `tasks.md`.

## Objetivo
Corregir la ortografía mientras se escribe, sin conexión desde el primer arranque, en español e inglés, con un diccionario personal que viaja en el respaldo/sincronización.

## Requisitos (S1–S12)
- S1: «agregues un diccionario y corrector ortográfico»
- S2: soporta inglés, español o ambos a la vez. Con «ambos», una palabra es error solo si no existe en ninguno.
- S3: variantes seleccionables: es-MX, es-ES, en-US, en-GB.
- S4: idioma por defecto en ajustes y sobrescribible por página (guardado en las props de la página).
- S5: diccionarios Hunspell empaquetados en la app (offline desde el primer arranque).
- S6: diccionario personal **global del usuario**: agregar palabras, «Ignorar» solo en la sesión, «Ignorar todas» en la página, pantalla en ajustes (listar, buscar, borrar), importar/exportar `.txt`.
- S7: el personal entra en el respaldo/sync como archivo propio, determinista e incremental, fusionado sin duplicados al restaurar.
- S8: alcance: bloques de texto, títulos de página, celdas de bases de datos y comentarios. En código se revisan solo comentarios y strings.
- S9: omisión automática: URLs, emails, código inline, @menciones, CamelCase, snake_case, tokens con dígitos y SIGLAS cortas.
- S10: UI: subrayado ondulado, menú con sugerencias (reemplazar con un clic) y panel de revisión del documento (anterior/siguiente).
- S11: rendimiento: Web Worker con revisión incremental (solo bloques modificados, con debounce).
- S12: textos de interfaz en es/en (i18n).
- Fuera de alcance: autocorrección al escribir, detección de idioma por párrafo, descarga de diccionarios, patrones de exclusión editables.
