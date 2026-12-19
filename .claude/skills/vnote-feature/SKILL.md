---
name: vnote-feature
description: Úsala SIEMPRE al empezar una funcionalidad nueva o un cambio que cree archivos o módulos. Recorre el flujo ODD del proyecto en orden: ficha ODD, estructura del módulo, puertos y adaptadores, i18n, pruebas y cierre con evidencia.
---

# vnote-feature: de la idea al cierre (flujo ODD)

Primero lee `docs/constitution.md` y `docs/architecture.md`. Sigue los pasos en orden y no te saltes ninguno.

## 1. Ficha ODD
- **Explora antes de cambiar:** localiza el módulo dueño y el código parecido que ya existe. Reutiliza antes de crear.
- **Clasifica** la tarea como **Lectura** (solo responder), **Acotado** (cambio pequeño y cerrado) o **Seguimiento** (varios pasos o archivos).
- Para Acotado o Seguimiento, crea `odd/tasks/<slug-en-español>.md` con: `# Tarea ODD: <título>`, `**Clasificación:**`, `**Fecha:**`, `**Objetivo:**`, plan con archivos concretos y criterio de cierre verificable. Usa como modelo `odd/tasks/sticky-notes-rediseño-e-integracion.md`.
- Si la funcionalidad es grande, escribe una spec en `docs/specs/NNN-v-note-<nombre>/{spec.md,plan.md,tasks.md}` con requisitos EARS («Cuando…, el sistema deberá…», numerados RF-n) y tareas T-nnn con casilla.
- Si dejas algo pendiente, va a `odd/backlog.md` como `- [ ] …`; el hook SessionStart lo muestra.
- Cada dependencia nueva se justifica en el plan (constitución §1).

## 2. Estructura del módulo
- Ubicación: `packages/modules/src/<modulo>/` (sustantivo de dominio en inglés). Si es parte del contenido (páginas, bloques, búsqueda, bases de datos…), va en `content/<submodulo>/`; si es de la superficie del editor, en `editor/<submodulo>/`.
- Crea solo las capas que uses: `domain/` (TS puro, sin React/DOM/Tauri), `application/` (casos de uso, solo puertos), `ports/`, `ui/` (con `ui/index.ts`), `i18n/` e `index.ts` (API pública).
- Otros módulos importan solo `@vnote/modules/<modulo>` o `@vnote/modules/<modulo>/ui`, nunca rutas internas. No hagas ciclos ni carpetas `utils`/`helpers`/`components`/`hooks` en la raíz.
- Lo que usen 2 o más módulos va a `packages/shared`.
- Si el módulo es nuevo, agrega sus entradas en `exports` de `packages/modules/package.json`, siguiendo las que ya existen.

## 3. Puertos y adaptadores (si toca la plataforma)
- Interfaz en `ports/<capacidad>.ts`, más su suite de contrato `ports/<capacidad>.contract.ts` (ejemplo: `spellcheck/ports/personalDictionaryStore{,.contract}.ts`), exportada en `package.json` como `./<modulo>/contract/<capacidad>`.
- Implementa el puerto en `packages/platform-tauri/src/<modulo>/` y en `packages/platform-web/src/<modulo>/`. Exporta cada adaptador desde el `index.ts` de su plataforma y corre la suite de contrato en el `*.test.ts` de cada uno.
- Conecta los adaptadores en `apps/desktop/src/main.tsx` y `apps/web/src/main.tsx`, sin lógica de negocio.
- Comando Rust nuevo: va en `apps/desktop/src-tauri/src/commands/*.rs`, se registra en `generate_handler![…]` de `main.rs` y, si usa un plugin, se le da permiso en `src-tauri/capabilities/default.json`.
- Si se comporta distinto por SO, aplica la skill `vnote-platform`.

## 4. i18n
- Cada texto visible pasa por i18n, en es-MX y en, con las mismas claves. Aplica la skill `vnote-i18n`.
- Si hay UI, aplica antes la skill `vnote-ui`.

## 5. Pruebas (primero, cuando el resultado sea verificable)
- Escribe la prueba junto al archivo (`x.test.ts`) antes de implementar. Toda regla de datos lleva prueba (constitución §4).
- Los hooks de `.claude/settings.json` corren las pruebas de arquitectura (y la paridad i18n) tras cada edición en `packages/` o `apps/`, y bloquean si crece una línea base (`tests/architecture.legacy.json` y las de `shared/design`). No las edites para pasar.
- Si el flujo es de extremo a extremo, agrega su prueba en `tests-e2e/*.e2e.test.ts` (`bun run test:e2e`).

## 6. Cierre
- Corre `bun run typecheck` y `bun run test` en verde. El hook Stop también lo exige.
- Si tocaste el escritorio, sigue la skill `vnote-verify-desktop`.
- Cierra solo con evidencia observada: marca las casillas en `tasks.md` o la ficha y anota qué comprobaste.
- Guarda en Engram las decisiones de arquitectura. Para releases, usa la skill `vnote-release` (`bun run changeset`).
