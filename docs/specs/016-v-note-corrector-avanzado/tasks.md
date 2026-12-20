# Tareas — Spec 016: Corrector avanzado y bilingüe

## Fase 1 — Clic/menú y autocorrección segura
- [x] T-001: Crear ficha ODD (`odd/tasks/corrector-avanzado-y-bilingue.md`) y Spec 016 (`spec.md`, `plan.md`, `tasks.md`).
- [x] T-002: Crear `domain/sentenceStart.ts` y pruebas unitarias (excepciones de listas, títulos, tablas y abreviaturas).
- [x] T-003: Ampliar `domain/autoCorrect.ts` con `SAFE_CORRECTIONS_ES`, `SAFE_CORRECTIONS_EN`, `looksLikeEnglishContext` y `resolveAutoCorrect`, más pruebas.
- [x] T-004: Crear `domain/autoCorrectLearning.ts` (umbral de 2 reversiones, serialización determinista) y pruebas.
- [x] T-005: Encender `autoCorrect: true` por defecto en `domain/spellSettings.ts` y actualizar pruebas.
- [x] T-006: Añadir `autoCorrectSkip` en `application/spellPrefs.ts`, `application/spellSession.ts` (con `markAsEnglish`), `backup/domain/portablePrefs.ts`, `shell/ui/app/portablePreferences.ts` y apps (`desktop`/`web`).
- [x] T-007: Actualizar colores en `editor.css` (`.vn-spell-doubt` punteado gris), `spellPlugin.ts` (quitar clic izquierdo, añadir `Ctrl+.`/`Cmd+.`, `Backspace` que revierte y aprende, código inline), `spellExtension.ts`, `SpellField.tsx`, `SpellMenu.tsx` (flechas y «Es inglés»), `PageEditor.tsx`, `SpellSettingsPanel.tsx` e `i18n`.
- [x] T-008: Verificar `bun run typecheck` y `bun run test` en verde y cerrar Fase 1 con evidencia (4 fallos corregidos y re-ejecutados en verde: `brand-hardcode`, `sentenceStart`, `spellPlugin`, `SpellField`).

## Fase 2 — Omisión técnica, diccionario técnico y bilingüe por fragmento
- [x] T-009: Ampliar `domain/skip.ts` (rutas Unix/Windows, comandos CLI sin backticks, flags, extensiones, versiones, hex, IPs, nombres de archivo y siglas hasta 6 letras) + `skip.test.ts`.
- [x] T-010: Crear `domain/techVocabulary.ts` (diccionario técnico CS/redes/SO/BD/cloud/matemáticas + reconocedor morfológico de Spanglish conjugado en `-ear`/`-izar`) + `techVocabulary.test.ts`.
- [x] T-011: Crear `domain/languageDetect.ts` (clasificación por oración/fragmento ES/EN siempre activa, compatible con comentarios/cadenas de `maskCode`) + `languageDetect.test.ts`.
- [x] T-012: Actualizar `application/checkText.ts`, `personalDictionary.ts`, `spellSession.ts` y UI (`spellPlugin.ts`, `PageEditor.tsx`, `SpellField.tsx`) para revisión bilingüe por fragmento, colisión ES/EN tratada como error español (R1), sugerencias inglesas en préstamos mal escritos (#6) y alcance por aparición concreta en «Es inglés» (R3).

## Fase 3 — Gramática ampliada, mayúsculas compartidas, ranking, tiempos y corpus
- [x] T-013: Ampliar `domain/spanishGrammar.ts`, `domain/spanishDoubts.ts` y crear `domain/englishGrammar.ts` (concordancia género/número y sujeto-verbo, diacríticas, homófonos, pronombres/laísmo, puntuación y estilo/dudas, respetando `protectedSpans`).
- [x] T-014: Conectar `domain/sentenceStart.ts` con `domain/textRules.ts` y pasar `allowBlockStart` desde bloques `paragraph` fuera de tablas.
- [x] T-015: Crear `domain/rankSuggestions.ts` (prioridad a tildes, transposiciones, letras dobles, teclas vecinas QWERTY/fonética y frecuencia léxica) e integrarlo en `checkText.ts`.
- [x] T-016: Mejorar tiempos de revisión en `ui/spellPlugin.ts`: nunca subrayar la palabra activa mientras se escribe, ortografía rápida al cerrar palabra y gramática al cerrar oración o tras ~800 ms de pausa.
- [x] T-017: Crear corpus de calidad y no-regresión (`domain/corpusFixtures.ts`, `application/corpusEvaluator.ts`, `application/corpus.test.ts` y `packages/platform-web/src/spellcheck/corpusReal.test.ts` con diccionarios Hunspell reales `es-MX` y `en-US` y línea base estricta).

## Fase 4 — Puerto `GrammarEngine`, Harper WASM y LanguageTool Cloud
- [x] T-018: Definir `ports/grammarEngine.ts`, suite de contrato `ports/grammarEngine.contract.ts` (exportada en `packages/modules/package.json`) y `domain/mergeFindings.ts` (fusión sin duplicados priorizando sugerencias de la nube), conectados opcionalmente en `checkText.ts` y `spellSession.ts`.
- [x] T-019: Integrar adaptador Harper (WASM) en el Web Worker para fragmentos en inglés.
- [x] T-020: Implementar adaptador HTTP de LanguageTool Cloud apagado por defecto, aviso de privacidad, rate limit y degradación silenciosa.
- [x] T-021: Conectar configuración UI de LanguageTool Cloud en Ajustes.

## Fase 5 — Panel de revisión, ajustes por página/bloque y diccionario con sync
- [x] T-022: Mejorar `ReviewPanel.tsx` (agrupado por tipo, conteo, teclado y «Corregir todo lo seguro» reutilizando `autoCorrect.ts`).
- [x] T-023: Añadir ajustes por página («Solo español», «No enviar a la nube») y migración desde ajustes actuales.
- [x] T-024: Añadir override de idioma/desactivar por bloque y persistencia de «Ignorar en página» + etiquetas de idioma en diccionario personal.
- [x] T-025: Pruebas finales E2E, `typecheck`, `test` (544/544, 4959/4959) y builds de producción web/desktop en verde.

## Fase 6 — Endurecimiento, integración, E2E real y entrega
- [x] T-026: Corregir resolución de `blockMode` en `spellPlugin.ts` y añadir pruebas unitarias para overrides por bloque (`off`/`es`/`en`) y opciones de página en `spellSession.test.ts`.
- [x] T-027: Añadir pruebas de integración en `SpellReviewHost.test.tsx` («Corregir N seguras») y `pageSpellOptions.test.tsx` («Solo español» y «No enviar a la nube»).
- [x] T-028: Añadir pruebas unitarias del protocolo RPC de `GrammarEngine` en `spellWorker.test.ts` (`createRemoteSpellClient`).
- [x] T-029: Verificar y ampliar `tests-e2e/spellcheck.e2e.test.ts` en Chrome real (clic libre vs `Ctrl+.`, inglés/técnico sin subrayado rojo) — PASS (`1/1`, 33.8s).
- [x] T-030: Ejecutar `bun run typecheck` y `bun run test` en verde, actualizar ficha ODD/spec y hacer commit y push a `origin/main`.
