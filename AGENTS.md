# AGENTS.md - v-note

## Proyecto

Aplicación de notas y apuntes profesional. Una aplicación con funciones avanzadas para poder crear notas de estudio enfocado a sistemas computacionales o estudio en general.

## Comandos

### Desarrollo

```bash
bun install
bun run dev            # app web en el navegador
bun run tauri dev      # app de escritorio
```

### Tests

```bash
bun run typecheck
bun run test           # unitarias (Vitest)
bun run test:e2e       # Playwright
```

### Empaquetado

```bash
bun run tauri build    # AppImage/.deb/.rpm en Linux, .msi/.exe en Windows
```

## Estilo

- Typescript estricto en toddo el proyecto; React19 + Vite + Vite Plus + sass
- Monorepo con bun workspaces (sin Turborepo). El núcleo de dominio (páginas, bloques, propiedades, fórmulas) es TypeScript puro, sin dependencias de UI ni de Tauri.
- Lo específico de plataforma (almacenamiento, llavero, planificador, ventana, OAuth) va solo en la capa adaptador, para poder cambiar Tauri por Electron sin tocar el editor ni el núcleo.
- Identificadores en inglés; textos de interfaz en español, con i18n desde el inicio (es/en).
- El nombre del proyecto vive en un solo lugar de configuración; no lo escribas a mano en varios archivos.
- El proyecto debe tener una arquitectura estilo scream arquitecture contando con un directorio "/shared" para componentes, codigo y utils reutilizables.

## Arquitectura (obligatoria al crear o mover archivos)

Spec completa: `docs/architecture.md`. Scream architecture con módulos verticales; lee ese documento antes de crear archivos.

- Estructura: `apps/*` (solo ensamblan) → `packages/platform-*` y `packages/modules` → `packages/shared`.
- Cada funcionalidad es un módulo `packages/modules/src/<modulo>/` con `domain/` (TS puro), `application/` (casos de uso, solo puertos), `ports/`, `ui/` (React responsivo, una sola UI), `i18n/` e `index.ts` (API pública).
- Un módulo solo importa a otro por su `index.ts`. Sin ciclos. `domain` y `application` nunca importan React, DOM, Tauri ni `platform-*`.
- Lo que depende de plataforma/SO: un puerto en `ports/` del módulo y su implementación en `platform-tauri/src/<modulo>/` y `platform-web/src/<modulo>/`. Nunca `if (os)` ni imports de Tauri dentro de un módulo.
- Páginas, bloques, búsqueda, bases de datos y afines viven en el módulo agrupado `content/<submodulo>/`; solo se importa su `index.ts` desde fuera.
- Algo va a `packages/shared` solo si lo usan 2+ módulos. Sin carpetas técnicas sueltas (`utils`, `helpers`, `components`, `hooks`) en la raíz de un módulo.
- `packages/core` y `packages/ui` ya no existen (la marca `brand` vive en `packages/shared`; la interfaz restante en `modules/editor` (superficie de trabajo) y `modules/shell` (composición)). La UI de un módulo se importa por `@vnote/modules/<modulo>/ui`. Código nuevo va al módulo dueño.
- `tests/architecture.test.ts` hace cumplir estas reglas; no lo debilites ni agregues excepciones a `tests/architecture.legacy.json` (solo puede encogerse).

## Reglas

- **Antes de crear o cambiar cualquier UI** (componente, pantalla, panel, menú, diálogo o estilo) invoca la skill `vnote-ui` (`.claude/skills/vnote-ui/`): usa los componentes y tokens de `@vnote/shared/design`, nunca botones/campos/modales/CSS propios. Las pruebas de coherencia (`packages/shared/src/design/coherence.test.ts`) fallan si te saltas el sistema; sus líneas base solo pueden encogerse. Spec: `docs/specs/011-v-note-coherencia-ui`.
- Lee `docs/constitution.md` antes de tocar código y sigue el flujo **ODD** (`v-ia`, `odd/tasks/`).
- Usa **Engram** para memoria persistente de decisiones/arquitectura y **Codegraph** (cuando esté disponible en el entorno) para explorar dependencias, según lo dictado en `v-ia`.
- Respaldo multi-destino: los tokens y credenciales van solo en el llavero del sistema, nunca en el repo, en logs ni en archivos de configuración. Exporta de forma determinista e incremental al destino configurado por el usuario (Carpeta local, Google Drive, Dropbox, GitHub, etc.) actualizando in-place sin copias basura.
- Nunca escribas datos del usuario fuera de su workspace local ni los envíes a servicios externos no configurados explícitamente por el usuario para respaldo o funciones opcionales (Unsplash).

## Flujo con subagentes (siempre)

Toda sección de spec o cambio de código que no sea trivial se hace con los subagentes de `.claude/agents/`. La sesión principal coordina: reparte, integra, revisa el diff y es la única que marca tareas y hace commit (cuando la persona lo pida).

| Subagente | Se encarga de |
|---|---|
| `vnote-programador` | Código: dominio, casos de uso, puertos, adaptadores y conexión con la interfaz. |
| `vnote-disenador` | Evaluar la interfaz actual, proponer el diseño y construir estilos, animaciones y componentes visuales. |
| `vnote-qa` | Reproducir errores con pruebas que fallen y verificar cada requisito con evidencia. No corrige código de producto. |

1. **Preparar (en paralelo):** QA reproduce los errores con pruebas rojas; el diseñador evalúa y entrega su propuesta sin editar código de producto.
2. **Construir:** el programador y el diseñador implementan. Solo en paralelo si no comparten archivos; cada uno recibe su lista de tareas, RF y archivos.
3. **Verificar:** QA revisa todos los RF y responde «Aprobado» o «Devuelto». Lo devuelto vuelve a quien corresponda y QA lo revisa otra vez.
4. **Cerrar:** la sesión principal corre `bun run typecheck` y `bun run test`, marca `[x]` solo lo que tiene evidencia, y actualiza la ficha ODD y `odd/backlog.md`.

## Skills y hooks

Skills en `.claude/skills/<nombre>/SKILL.md`. Invócalas antes de empezar el trabajo que cubren:

| Skill | Cuándo usarla |
|---|---|
| `vnote-feature` | Al empezar una funcionalidad o un cambio que cree archivos o módulos: ficha ODD → estructura del módulo → puertos y adaptadores → i18n → pruebas → cierre. |
| `vnote-ui` | Antes de crear o cambiar cualquier interfaz o estilo. |
| `vnote-i18n` | Al agregar, cambiar o borrar textos visibles, o al crear el `i18n/` de un módulo. |
| `vnote-platform` | Antes de tocar `platform-*`, `src-tauri`, atajos, arrastre, rutas o procesos hijos (diferencias entre Windows, Linux y macOS). |
| `vnote-verify-desktop` | Para comprobar en la app de escritorio real (Linux y Windows) un cambio que la afecte. |
| `vnote-release` | Para preparar o consultar releases, versiones y notas de versión. |
| `ponytail` | Para cualquier tarea de código: el cambio completo más pequeño. |

Hooks en `.claude/settings.json` (scripts en `scripts/claude/`). Corren solos; no los desactives:

- **SessionStart:** muestra los pendientes abiertos de `odd/backlog.md`.
- **PreToolUse (Edit/Write):** `guardBaselines.ts` bloquea la edición si crece una línea base (`tests/architecture.legacy.json`, `coherence.baseline.json`, `looseValues.baseline.json`, `cssAllowlist.json`).
- **PostToolUse (Edit/Write):** `packages/shared/src/design/check-file.ts` avisa de infracciones de coherencia visual nuevas. `postEdit.ts` corre las pruebas de arquitectura tras editar TS de `packages/` o `apps/`, y la paridad es/en si el archivo está en `i18n/`.
- **Stop:** `stopCheck.ts` corre `tsc -b` y `vitest related` sobre los TS cambiados antes de dar la tarea por terminada.

## Al terminar cualquier tarea

- Ejecuta `bun run typecheck` y `bun run test` y confirma en tu respuesta que todo pasa.
