---
feature: corrector-ortografico
status: in-progress
created: 2026-12-12
updated: 2026-12-12
authorized-by: usuario / 2026-12-12 / «haz los grupos de dominio, casos de uso y motor» (T-1 a T-9) y «continúa con los siguientes 3 grupos» (T-10 a T-19) y «continúa con los siguientes 2 grupos» (T-20 a T-26, 2026-12-12)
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
- [x] T-1 (S9) Test de tokenizador (palabras con tildes, apóstrofes, guiones) → `tokenize`. Risk: none
- [x] T-2 (S9) Test de omisión (URL, email, @mención, CamelCase, snake_case, dígitos, SIGLAS) → `shouldSkip`. Risk: falsos negativos en SIGLAS largas
- [x] T-3 (S2) Test de `isMisspelled` con motor falso: es, en y «ambos» (válida si está en alguno) → implementación. Risk: none

**Puertos y casos de uso**
- [x] T-4 (S6) Test de lista personal (agregar, quitar, sin duplicados, ignorar en sesión, ignorar en página) con almacén en memoria → `PersonalDictionary`. Risk: none
- [x] T-5 (S6) Test de importar/exportar `.txt` (líneas vacías, mayúsculas, duplicados, orden estable) → `importWords`/`exportWords`. Risk: none
- [x] T-6 (S2,S8) Test de `checkText` (devuelve rangos y sugerencias, aplica omisión y personal) → caso de uso (async; las sugerencias se piden aparte con `suggestFor`). Risk: none

**Motor y diccionarios**
- [x] T-7 (S5,S3) Test de contrato del puerto `SpellEngine` (`check`/`suggest` con es-MX y en-US reales, carga perezosa) → adaptador Hunspell. Risk: dependencia nueva y licencia
- [x] T-8 (S5) Test de que existen los 4 diccionarios empaquetados y su licencia documentada → assets + `THIRD_PARTY`. Risk: peso del instalador
- [x] T-9 (S11) Test de worker: mismo resultado que el motor directo y respuesta a mensajes fuera de orden → worker. Risk: none

**Persistencia del personal**
- [x] T-10 (S6) Test de `PersonalDictionaryStore` (guardar/leer/persistir) → adaptador web. Risk: none
- [x] T-11 (S6) Mismo test de contrato → adaptador Tauri. Risk: archivo local solo en el workspace del usuario

**Editor**
- [x] T-12 (S11) Test de revisión incremental (solo bloques editados, debounce) → planificador de revisión. Risk: lag en páginas largas
- [x] T-13 (S10,S8) Test de decoración: subraya errores en los bloques del editor (párrafos, títulos, listas, tablas, texto con comentarios) → plugin de subrayado. Risk: interacción con el editor
- [x] T-14 (S8) Test de bloques de código: solo comentarios y strings → extractor por lenguaje. Risk: lenguajes sin gramática (se omite el bloque)
- [x] T-15 (S10) Test del menú (sugerencias reemplazan, «Agregar», «Ignorar», «Ignorar todas») → menú contextual. Risk: none
- [x] T-16 (S10) Test del panel de revisión (lista, siguiente/anterior, saltar al error) → panel. Risk: none

**Ajustes e idioma por página**
- [x] T-17 (S3,S4) Test de ajuste global (es, en, ambos, variantes) y persistencia → ajustes. Risk: none
- [x] T-18 (S4) Test de override por página (`spellLangs` gana al global; ausente = global) → prop de página + selector. Risk: propiedad nueva en el formato de página
- [x] T-19 (S6) Test de pantalla del diccionario (listar, buscar, borrar, importar, exportar) → UI de ajustes. Risk: none

**Respaldo**
- [x] T-20 (S7) Test de serialización determinista (mismo contenido = mismos bytes) → archivo `personal-dictionary`. Risk: formato del respaldo
- [x] T-21 (S7) Test de restauración y fusión sin duplicados con la lista local → integración con `backup`. Risk: pérdida de palabras si falla la fusión
- [x] T-22 (S7) Test de incrementalidad (sin cambios no se reescribe el destino) → ajuste en `backup`. Risk: none

**Cierre**
- [x] T-23 (S12) Test de paridad de claves es/en → i18n. Risk: none
- [x] T-24 (S12) Sección en la guía de bienvenida y prueba de que existe. Risk: none
- [ ] T-25 E2E en Chrome real (`tests-e2e/spellcheck.e2e.test.ts`): escribir mezcla es/en, ver subrayado, agregar al diccionario, que desaparezca. ESCRITO, NO EJECUTADO (ver L9). Risk: none
- [x] T-27 (S8) Corrección en títulos de página, celdas de texto de bases de datos y comentarios: `SpellField` (capa espejo `aria-hidden` con subrayado, menú con clic derecho). Risk: accesibilidad y alineado de texto
- [x] T-26 `tests/architecture.test.ts` en verde sin tocar `architecture.legacy.json`; `bun run typecheck && bun run test`. Risk: none

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-1..T-3 | `bun run test packages/modules/src/spellcheck` (tokenize, skip, misspelled) | 31 pruebas pasan; fallaban antes de implementar | 2026-12-12 |
| T-4..T-6 | `personalDictionary`, `wordList`, `checkText` | 52 pruebas del módulo pasan | 2026-12-12 |
| T-7..T-9 | `bun run test packages/platform-web/src/spellcheck` | 34 pruebas: contrato `SpellEngine` con es-MX/en-US reales, 4 variantes, worker por `MessageChannel` | 2026-12-12 |
| T-10, T-11 | `webPersonalDictionaryStore.test`, `tauriPersonalDictionaryStore.test` | contrato `PersonalDictionaryStore` en ambos; .txt ordenado; escritura atómica | 2026-12-12 |
| T-12..T-16 | `reviewCache`, `maskCode`, `spellPlugin` (ProseMirror real), `SpellMenu`, `ReviewPanel` | 29 pruebas pasan | 2026-12-12 |
| T-17..T-19 | `spellSettings`, `spellPrefs`, `pageChoice`, `SpellSettingsPanel`, `PageSpellSelect`, `PersonalDictionaryPanel`, `style`/`pageProps` | pasan; `resetStyle` conserva `spellLangs` | 2026-12-12 |
| T-20..T-22 | `appBackupDictionary`, `syncMergeDictionary`, `applyRemoteSync` (+ `bun run test packages/modules/src/backup`) | 528 pruebas del respaldo pasan; unión sin duplicados; igual = no sube | 2026-12-12 |
| T-23, T-24 | `spellcheck/i18n/i18n.test`, `guide/ui/guideSpellcheck.test` | paridad es/en, textos en el shell, sección en la guía | 2026-12-12 |
| Cableado | `spellSession`, `SpellcheckSettings`, `personalDictionary.replaceAll`; `bun run typecheck` | pasan; web y escritorio montan motor, worker y diccionario | 2026-12-12 |
| T-1..T-9 | `bun run typecheck && bun run test` | typecheck ok; 436 archivos, 4278 pruebas pasan | 2026-12-12 |

## Log
- L1: `SpellEngine` pasó a ser asíncrono y por lotes (`check(lang, words[])`) porque el worker no puede responder en síncrono. `checkText` y `suggestFor` son `async`.
- L2: los diccionarios se copiaron al repo (2.8 MB, `platform-web/src/spellcheck/dictionaries/`) porque el `index.js` de `dictionary-*` solo funciona en Node. Se quitó esa dependencia; queda `nspell`. Licencias: en = MIT/BSD; es = GPL/LGPL/MPL a elección (se usa MPL/LGPL). Aviso en `THIRD_PARTY.md`.
- L3: «ignorar en la página» vive solo en memoria (se pierde al cerrar).
- L5: el idioma por página se guarda en `PageStyle.spellLangs` (decisión del usuario, sin migración). «Restablecer estilo» lo conserva. La lista de códigos se repite en `content/pages/domain/style.ts` (`SPELL_LANG_IDS`) para no importar `spellcheck` desde `content`.
- L6: T-13 cubre los bloques del editor. Títulos de página, celdas de bases de datos y el panel de comentarios son `<input>`/`<textarea>` y no admiten subrayado por decoración: quedan pendientes (tarea nueva, ver T-27).
- L7: (en su mayor parte resuelto en L8; ver L11 para lo que falta).
- L8: cableado hecho: `spellExtension` en `PageEditor`, menú contextual, `SpellcheckProvider` en `apps/web` y `apps/desktop` (worker propio, `TauriPersonalDictionaryStore` sobre el mismo almacén local que el estado de sync), sección «Corrector ortográfico» en Ajustes, CSS en `editor.css`, respaldo/sync/restauración del diccionario en `App.tsx`. `apps/desktop` ahora depende de `@vnote/platform-web` solo para el motor (nspell + diccionarios), que es código de WebView común.
- L9: el E2E y los existentes (p. ej. `underline.e2e.test.ts`) no se pueden correr en este entorno: Chrome headless se queda en `about:blank` y nunca llega a `http://localhost`. No es un fallo del corrector; correrlo en tu equipo con `bun run test:e2e tests-e2e/spellcheck.e2e.test.ts`.
- L12: `SpellField` coloca la capa espejo con `offsetLeft/Top` y copia la tipografía del campo; solo campos controlados. Los campos de descripción de página, números, enlaces, correos y teléfonos no se corrigen a propósito.
- L13: auditoría final contra S1–S12: `resolveInitialSync` ignoraba `onPersonalDictionaryApplied` (el spread en `App.tsx` no lo detectó el typecheck), así que al conectar un destino (pull_replace/merge) el diccionario remoto no llegaba al equipo. Corregido con pruebas en `syncOnboarding.test.ts` y T-60 de dos equipos en `twoDeviceSync.integration.test.ts`.
- L10: la unión del diccionario en sync no propaga borrados cuando los dos equipos editaron a la vez (comentario `shortcut:` en `syncMerge.ts`). Si solo un lado cambió, sí se propaga.
- L11: montados: `PageSpellSelect` y «Revisar la ortografía de la página» en Opciones de la página (`PageOptionsMenu`), `SpellReviewHost` (panel) en `PageEditor`, y `SpellField` en el título de página, las celdas de tipo texto y los comentarios. Sigue sin verificarse a mano en la app.
- L4: (resuelto en L8) el Worker real y su cableado en `apps/*` ya existen.
