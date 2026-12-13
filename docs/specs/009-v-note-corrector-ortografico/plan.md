# Plan de Implementación — Spec 009: Corrector ortográfico

> Deriva de `spec.md` (S1–S12). Tareas en `tasks.md`.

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
