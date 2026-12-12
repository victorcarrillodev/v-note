---
feature: corrector-ortografico
status: draft
created: 2026-12-12
updated: 2026-12-12
authorized-by: pendiente (spec y plan listos, falta «adelante» para implementar)
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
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

## Plan
**Módulo** `packages/modules/src/spellcheck/` (`domain/`, `application/`, `ports/`, `ui/`, `i18n/`, `index.ts`). Los módulos `editor`, `settings` y `backup` lo usan solo por su `index.ts`.

**Capas y puertos**
- `domain/`: tokenizador, heurísticas de omisión (S9), `isMisspelled(word, langs)`, fusión de listas personales. TS puro.
- `ports/`: `SpellEngine` (cargar idiomas, `check`, `suggest`), `PersonalDictionaryStore` (leer/escribir lista global).
- `application/`: `checkText` (tokeniza, omite, consulta motor y personal), `addWord`, `ignoreOnce`, `ignoreInPage`, `importWords`, `exportWords`.
- Adaptadores: motor Hunspell-WASM en worker (`platform-web/src/spellcheck/`, reutilizado por Tauri); almacén personal en `platform-tauri/src/spellcheck/` y `platform-web/src/spellcheck/`.
- Decoración del editor (subrayado) en `ui/`; el editor monta el plugin importando `@vnote/modules/spellcheck/ui`.

**Decisiones**
- Un solo motor (nspell/Hunspell-WASM) detrás de `SpellEngine`; cambiarlo no toca el dominio.
- Dependencia nueva (justificación): motor Hunspell + diccionarios es-MX, es-ES, en-US, en-GB. Sin ellos no hay corrector offline (S5). Verificar licencia (MPL/LGPL/GPL) en T-3.
- El override por página es una prop nueva `spellLangs` (opcional; ausente = ajuste global), sin migración.
- Respaldo: archivo `personal-dictionary` con palabras ordenadas y sin duplicados (determinista).
- Orden: dominio → puertos/casos de uso → adaptadores → UI → respaldo. Cada tarea deja `typecheck` y `test` en verde.

**Riesgos**: peso del instalador (+5-10 MB), licencias, rendimiento en páginas largas, formato del respaldo.

## Tareas
Cada tarea es pequeña y su primer paso es escribir la prueba (que falla); luego el código mínimo para pasarla.

**Dominio**
- [ ] T-1 (S9) Test de tokenizador (palabras con tildes, apóstrofes, guiones) → `tokenize`. Risk: none
- [ ] T-2 (S9) Test de omisión (URL, email, @mención, CamelCase, snake_case, dígitos, SIGLAS) → `shouldSkip`. Risk: falsos negativos en SIGLAS largas
- [ ] T-3 (S2) Test de `isMisspelled` con motor falso: es, en y «ambos» (válida si está en alguno) → implementación. Risk: none

**Puertos y casos de uso**
- [ ] T-4 (S6) Test de lista personal (agregar, quitar, sin duplicados, ignorar en sesión, ignorar en página) con almacén en memoria → `PersonalDictionary`. Risk: none
- [ ] T-5 (S6) Test de importar/exportar `.txt` (líneas vacías, mayúsculas, duplicados, orden estable) → `importWords`/`exportWords`. Risk: none
- [ ] T-6 (S2,S8) Test de `checkText` (devuelve rangos y sugerencias, aplica omisión y personal) → caso de uso. Risk: none

**Motor y diccionarios**
- [ ] T-7 (S5,S3) Test de contrato del puerto `SpellEngine` (`check`/`suggest` con es-MX y en-US reales, carga perezosa) → adaptador Hunspell. Risk: dependencia nueva y licencia
- [ ] T-8 (S5) Test de que existen los 4 diccionarios empaquetados y su licencia documentada → assets + `THIRD_PARTY`. Risk: peso del instalador
- [ ] T-9 (S11) Test de worker: mismo resultado que el motor directo y respuesta a mensajes fuera de orden → worker. Risk: none

**Persistencia del personal**
- [ ] T-10 (S6) Test de `PersonalDictionaryStore` (guardar/leer/persistir) → adaptador web. Risk: none
- [ ] T-11 (S6) Mismo test de contrato → adaptador Tauri. Risk: archivo local solo en el workspace del usuario

**Editor**
- [ ] T-12 (S11) Test de revisión incremental (solo bloques editados, debounce) → planificador de revisión. Risk: lag en páginas largas
- [ ] T-13 (S10,S8) Test de decoración: subraya errores en párrafos, títulos, celdas y comentarios → plugin de subrayado. Risk: interacción con el editor
- [ ] T-14 (S8) Test de bloques de código: solo comentarios y strings → extractor por lenguaje. Risk: lenguajes sin gramática (se omite el bloque)
- [ ] T-15 (S10) Test del menú (sugerencias reemplazan, «Agregar», «Ignorar», «Ignorar todas») → menú contextual. Risk: none
- [ ] T-16 (S10) Test del panel de revisión (lista, siguiente/anterior, saltar al error) → panel. Risk: none

**Ajustes e idioma por página**
- [ ] T-17 (S3,S4) Test de ajuste global (es, en, ambos, variantes) y persistencia → ajustes. Risk: none
- [ ] T-18 (S4) Test de override por página (`spellLangs` gana al global; ausente = global) → prop de página + selector. Risk: propiedad nueva en el formato de página
- [ ] T-19 (S6) Test de pantalla del diccionario (listar, buscar, borrar, importar, exportar) → UI de ajustes. Risk: none

**Respaldo**
- [ ] T-20 (S7) Test de serialización determinista (mismo contenido = mismos bytes) → archivo `personal-dictionary`. Risk: formato del respaldo
- [ ] T-21 (S7) Test de restauración y fusión sin duplicados con la lista local → integración con `backup`. Risk: pérdida de palabras si falla la fusión
- [ ] T-22 (S7) Test de incrementalidad (sin cambios no se reescribe el destino) → ajuste en `backup`. Risk: none

**Cierre**
- [ ] T-23 (S12) Test de paridad de claves es/en → i18n. Risk: none
- [ ] T-24 (S12) Sección en la guía de bienvenida y prueba de que existe. Risk: none
- [ ] T-25 E2E (Playwright): escribir mezcla es/en, ver subrayado, agregar al diccionario, que desaparezca. Risk: none
- [ ] T-26 `tests/architecture.test.ts` en verde sin tocar `architecture.legacy.json`; `bun run typecheck && bun run test`. Risk: none

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|

## Log
