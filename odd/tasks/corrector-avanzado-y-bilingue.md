# Tarea ODD: Rediseño del corrector ortográfico, gramatical y bilingüe

- **Clasificación:** Seguimiento
- **Estado:** Cerrada (2026-12-20)
- **Fecha:** 2026-12-19
- **Spec:** `docs/specs/016-v-note-corrector-avanzado/`
- **Objetivo:** Rehacer el corrector de la aplicación en 5 fases para que no bloquee la edición manual con el clic izquierdo, autocorrija solo errores inequívocos (con reversión mediante Retroceso y aprendizaje persistente), entienda notas técnicas y bilingües por fragmento (ES/EN), amplíe la gramática local en español, integre Harper (WASM) para inglés y ofrezca LanguageTool en la nube opcional y apagado por defecto.

## Arquitectura acordada
- **Base local y ligera por defecto:** Hunspell + reglas propias en TypeScript puro para español + Harper (WASM en Web Worker) para fragmentos en inglés. Funciona sin internet en escritorio y web.
- **LanguageTool en la nube opcional:** apagado por defecto detrás del puerto `GrammarEngine` (LanguageTool local queda descartado por consumo de RAM/Java).
- **Resolución de conflictos (R1–R14):** palabras que chocan entre inglés y español sin tilde («conclusion», «decision») se marcan como español en oración española; detección por fragmento siempre activa (ajuste «Solo español» por página); «Es inglés» global salvo en colisiones (solo sesión); autocorrección segura encendida por defecto en ES y EN; colores rojo/azul/gris punteado; lista de omisión aprendida y diccionario personal en respaldo/sync.

## Fases

### Fase 1 — Clic/menú y autocorrección segura (completada)
- **Archivos:**
  - `packages/modules/src/spellcheck/domain/sentenceStart.ts` (+ `.test.ts`)
  - `packages/modules/src/spellcheck/domain/autoCorrect.ts` (+ `.test.ts`)
  - `packages/modules/src/spellcheck/domain/autoCorrectLearning.ts` (+ `.test.ts`)
  - `packages/modules/src/spellcheck/domain/spellSettings.ts` (+ `.test.ts`)
  - `packages/modules/src/spellcheck/index.ts`
  - `packages/modules/src/spellcheck/application/spellPrefs.ts` (+ `.test.ts`)
  - `packages/modules/src/spellcheck/application/spellSession.ts` (+ `.test.ts`)
  - `packages/modules/src/spellcheck/ui/spellPlugin.ts` (+ `.test.ts`)
  - `packages/modules/src/spellcheck/ui/SpellField.tsx` (+ `.test.tsx`)
  - `packages/modules/src/spellcheck/ui/SpellMenu.tsx` (+ `.test.tsx`)
  - `packages/modules/src/spellcheck/ui/SpellSettingsPanel.tsx` (+ `.test.tsx`)
  - `packages/modules/src/spellcheck/i18n/{es-MX,en}.ts`
  - `packages/modules/src/editor/editing/ui/{spellExtension.ts,PageEditor.tsx,editor.css}`
  - `packages/modules/src/backup/domain/portablePrefs.ts` (+ `.test.ts`)
  - `packages/modules/src/backup/ui/themeNotInBackup.test.ts`
  - `packages/modules/src/shell/ui/app/portablePreferences.ts`
  - `apps/desktop/src/main.tsx`, `apps/web/src/main.tsx`
- **Criterio de cierre:** clic izquierdo solo mueve el cursor; clic derecho y `Ctrl+.`/`Cmd+.` abren `SpellMenu` (con flechas y «Es inglés»); 3 colores correctos (rojo/azul/gris punteado); autocorrección segura ES/EN encendida por defecto, respetando excepciones de mayúscula inicial, reversible con Retroceso y aprendizaje tras 2 reversiones sincronizado en respaldo; `bun run typecheck` y `bun run test` en verde.

### Fase 2 — Omisión técnica, diccionario técnico y bilingüe por fragmento (completada)
- Omisión de rutas, comandos sin backticks, flags, extensiones, versiones, hex, IPs, nombres de archivo y siglas hasta 6 letras.
- Diccionario técnico integrado + Spanglish conjugado (`es-tech`).
- Clasificación por fragmento siempre activa, colisión ES/EN tratada como español en oración española y comentarios de código por fragmento.

### Fase 3 — Gramática española, ranking propio, mayúsculas y corpus (completada)
- Reglas de concordancia, diacríticas, homófonos, pronombres, puntuación y estilo (sin explicaciones en el menú).
- Ranking propio de sugerencias (teclas vecinas QWERTY, tildes, letras dobles, frecuencia).
- Detector de mayúsculas compartido y corpus con línea base de aciertos/falsos positivos (`540/540` archivos y `4925/4925` tests en verde).

### Fase 4 — Harper (WASM) y LanguageTool en la nube opcional (completada)
- Puerto `GrammarEngine` en `spellcheck/ports/` (con `createCompositeGrammarEngine`).
- Adaptador Harper WASM embebido en el Web Worker para fragmentos en inglés (`harper.js`).
- Adaptador HTTP de LanguageTool Cloud apagado por defecto, CSP (`api.languagetool.org`), límite de frecuencia, caché, degradación silenciosa, aviso de privacidad en Ajustes y exclusión «No enviar a la nube» por página.

### Fase 5 — Panel de revisión, ajustes por página/bloque y diccionario con sync (completada)
- Panel agrupado por tipo con navegación por teclado, conteo y «Corregir todo lo seguro» reutilizando el catálogo de Fase 1.
- Ajustes por página («Solo español», «No enviar a la nube») y por bloque (forzar español / inglés / desactivar).
- Diccionario personal con etiqueta de idioma por palabra (`es`/`en`/`tech`) y «Ignorar en página» persistido en metadatos de página.
- E2E de 3 niveles actualizado (`tests-e2e/spellcheck.e2e.test.ts`), `bun run typecheck`, `bun run test` (`544/544` archivos, `4959/4959` tests) y builds de producción web y escritorio en verde.

### Fase 6 — Endurecimiento, integración, E2E real y entrega (completada)
- Corrección de `blockMode` en `spellPlugin.ts` (`doc.resolve(pos + 1)` en `blocksOf` y `primaryIsEnglish` según override por bloque en `handleTextInput`).
- Nuevas pruebas unitarias e integración: `blockMode` (`off`/`es`/`en`) en `spellPlugin.test.ts`, opciones de página y `noCloud` en `spellSession.test.ts`, «Corregir 2 seguras» en `SpellReviewHost.test.tsx`, interruptores «Solo español» y «No enviar a la nube» en `pageSpellOptions.test.tsx`, y protocolo RPC de `GrammarEngine` en `spellWorker.test.ts`.
- Verificación E2E en navegador Chrome real (`tests-e2e/spellcheck.e2e.test.ts`, `1/1` PASS en 33.8s): 3 niveles de subrayado, inglés y CLI sin subrayado rojo, clic izquierdo libre, `Ctrl+.` abre menú, «Cambiar por» y revisión de todo el espacio.
- Verificación final de cierre: `bun run typecheck` y `bun run test` (`547/547` archivos, `4986/4986` pruebas) en verde; entrega en `main`.
