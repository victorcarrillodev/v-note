# Plan técnico — Spec 016: Corrector avanzado y bilingüe

## Arquitectura y fronteras de módulos
Se mantiene el módulo vertical `packages/modules/src/spellcheck/` cumpliendo `docs/architecture.md`:
- `domain/` (TypeScript puro, sin React/DOM/Tauri):
  - **Fase 1:** `sentenceStart.ts` (detector único de inicio de oración y abreviaturas), `autoCorrect.ts` (catálogos seguros ES/EN, contexto inglés y `resolveAutoCorrect`), `autoCorrectLearning.ts` (estado y serialización de reversiones y palabras suprimidas), `spellSettings.ts` (`autoCorrect: true` por defecto).
  - **Fase 2:** `skip.ts` (omisión técnica ampliada), `techVocabulary.ts` (diccionario técnico y Spanglish conjugado), `languageDetect.ts` (clasificador por fragmento ES/EN), colisión ES/EN como español y sugerencias inglesas en préstamos mal escritos.
  - **Fase 3:** `rankSuggestions.ts` (ranking propio), `spanishGrammar.ts` y `spanishDoubts.ts` ampliados, `englishGrammar.ts`, `textRules.ts` conectado a `sentenceStart.ts`, `corpusFixtures.ts` y evaluador con línea base real en `platform-web`.
- `application/` (casos de uso):
  - **Fase 1:** `spellPrefs.ts` (`createAutoCorrectSkipStore`, clave `spellAutoCorrectSkip`), `spellSession.ts` (expone `primaryLang`, `isSpanishPrimary`, `isAutoCorrectSuppressed`, `recordAutoCorrectRevert`, `markAsEnglish`).
  - **Fases 2–4:** orquestación de revisión bilingüe en `checkText.ts`, alcance por aparición concreta en `personalDictionary.ts`, `corpusEvaluator.ts` y fusión nube/local (`mergeFindings.ts`).
- `ports/`:
  - **Fase 4:** nuevo puerto `GrammarEngine` (con suite de contrato `ports/grammarEngine.contract.ts`) para Harper WASM y LanguageTool en la nube opcional.
- `ui/`:
  - **Fase 1:** `spellPlugin.ts` (quita apertura por clic izquierdo, agrega `Ctrl+.`/`Cmd+.`, `Backspace` que revierte y aprende, mayúsculas y código inline), `SpellField.tsx` (mismo comportamiento en campos), `SpellMenu.tsx` (navegación con flechas y «Es inglés»), `SpellSettingsPanel.tsx` (interruptor de autocorrección visible en todos los idiomas), `i18n/{es-MX,en}.ts`.
  - **Fase 5:** `ReviewPanel.tsx` mejorado y ajustes por página/bloque.
- Integración en otros módulos:
  - `editor/editing/ui/spellExtension.ts` y `PageEditor.tsx`: conectan los nuevos callbacks de `spellSession` y devuelven foco al editor al cerrar/reemplazar.
  - `editor/editing/ui/editor.css`: actualiza `.vn-spell-doubt` a subrayado punteado gris (`var(--c-text-muted)`). Sin `.css` nuevos.
  - `backup/domain/portablePrefs.ts` y `shell/ui/app/portablePreferences.ts`: agregan `spellAutoCorrectSkip` a la lista blanca portable para respaldo/sync.
  - `apps/desktop/src/main.tsx` y `apps/web/src/main.tsx`: inyectan `autoCorrectSkip` en `SpellServices`.

## Decisiones clave de Fase 1
1. **Un solo catálogo seguro:** `SAFE_CORRECTIONS_ES` y `SAFE_CORRECTIONS_EN` se exportan desde `domain/autoCorrect.ts` para que Fase 1 (autocorrección al escribir) y Fase 5 («Corregir todo lo seguro») compartan exactamente la misma definición de «seguro».
2. **Sin colisiones ES/EN:** se excluyen del mapa español palabras que existen en inglés o código (`version`, `decision`, `conclusion`, `extension`, `util`, `modulo`, etc.) y palabras ambiguas en español (`esta`, `mas`, `solo`, `seria`, `titulo`, etc.).
3. **Detección de «Es inglés» con colisión:** `markAsEnglish` compara la forma normalizada sin tildes con las sugerencias; si hay coincidencia solo cambia la tilde y la ignora únicamente en la sesión; en otro caso la añade globalmente al diccionario personal.
4. **Sin dependencias nuevas en Fase 1:** solo TypeScript, ProseMirror y `@vnote/shared/design` ya presentes.
5. **Dependencia prevista en Fase 4 (justificación §1):** `harper.js` (Apache-2.0, Rust compilado a WASM, ~5–10 MB en worker) para gramática inglesa offline sin escribir reglas inglesas a mano.
