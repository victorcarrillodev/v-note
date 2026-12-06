# Arquitectura de v-note

Estado: **spec aprobada, migración incremental** (ver `odd/tasks/arquitectura-modular.md`).
Objetivo: scream architecture. Al abrir el repo se lee qué hace la app (páginas, respaldo, tareas…), no qué framework usa. Debe crecer a desktop, web y mobile (Tauri 2 mobile) y a varios sistemas operativos sin tocar los módulos.

## Mapa del repositorio

```
apps/                      ensamblado por destino (solo composición, sin lógica)
  desktop/  web/  mobile/
packages/
  modules/                 el producto: un módulo vertical por funcionalidad
    src/<modulo>/
      domain/              TypeScript puro: entidades, reglas, fórmulas
      application/         casos de uso y orquestación (usa solo puertos)
      ports/               interfaces que el módulo necesita de la plataforma
      ui/                  React responsivo (una sola UI por módulo)
      i18n/                textos del módulo (es/en)
      index.ts             API pública: lo único que otros módulos pueden importar
  shared/                  transversal sin dueño: kernel (Result, ids, reloj), design system, utils, i18n base
  platform-tauri/          implementa los puertos: src/<modulo>/… (desktop y mobile, con variantes por SO)
  platform-web/            implementa los puertos: src/<modulo>/…
  platform-mobile/         solo si Tauri mobile exige código aparte (hoy no existe)
```

## Reglas de dependencia (dirección única)

`apps` → `platform-*` y `modules` → `shared`.

1. `domain` no importa nada fuera de `shared/kernel` y de su propio módulo. Sin React, DOM, Tauri, `window`, `document`.
2. `application` importa `domain` y `ports` de su módulo. Nunca una plataforma.
3. `ui` puede importar `application`, `domain`, `shared/design` y la API pública (`index.ts`) de otros módulos. Nunca los internos de otro módulo.
4. Un módulo importa a otro **solo por su `index.ts`**. Sin ciclos entre módulos.
5. `platform-*` implementa `ports` de los módulos; jamás lo contrario. Los módulos no saben que existe Tauri, la web o un SO.
6. `apps/*` solo cablea: elige los adaptadores de la plataforma, los inyecta y monta el shell. Cero reglas de negocio.
7. `shared` no importa de `modules`, `platform-*` ni `apps`. Entra a `shared` solo lo que ya usan **2 o más** módulos; si lo usa uno, vive en ese módulo.
8. Sin carpetas por tipo técnico en la raíz de un módulo (`utils`, `helpers`, `components`, `hooks` sueltos). Se nombra por lo que hace.

## Módulos agrupados (`content`)

Cuando varias piezas del dominio se importan entre sí en ciclo (páginas, bloques, búsqueda, bases de datos…), forman un **módulo agrupado**: `packages/modules/src/content/<submodulo>/{domain,application,ports}`. Hacia afuera es un solo módulo (`@vnote/modules/content`, un único `index.ts`); entre submódulos de `content` se permiten imports directos y ciclos. Los grupos se declaran en `GROUPED` de `tests/architecture.modules.test.ts`. Un grupo nuevo exige justificar el ciclo en su tarea ODD.

Submódulos de `content`: `pages`, `blocks`, `links`, `docs`, `search`, `diagrams`, `tasks`, `planning`, `assets`, `databases`, `formulas`, `db` (esquema, migraciones y puertos de persistencia).

Puntos de entrada de apoyo a pruebas (solo desde tests): `@vnote/modules/<modulo>/testing[/*]` y `@vnote/modules/content/contract/*` (suites de contrato de puertos).

## Entrada de interfaz, módulos `editor` y `shell`

- La UI de cada módulo se publica aparte, en `@vnote/modules/<modulo>/ui` (`<modulo>/ui/index.ts`), para que importar el `index.ts` de dominio no arrastre React ni librerías de DOM (workers, tests de Node).
- `shell` es la **raíz de composición** de la interfaz: el shell `App`, panel lateral, ajustes, cabecera, identidad y la composición de los diccionarios (`createI18n`). Importa a los demás módulos y solo lo importan `apps/*` (lo vigila `tests/architecture.modules.test.ts`). Las tres apps comparten el mismo shell, por eso vive en un módulo y no se copia a cada `apps/*`.
- `editor` es un módulo **agrupado** (como `content`) con la superficie de trabajo: `editor/{editing,page,databases,diagram,canvas,session}` (editor de bloques, páginas, bases de datos, diagramas, lienzo y el controlador del espacio). Sus submódulos se importan entre sí; hacia afuera se usa `@vnote/modules/editor/ui` (y `editor/testing/*` en pruebas). Sus textos están en `editor/editing/i18n`.
- Cada UI declara en su `ports/` el puerto mínimo que necesita del espacio de trabajo (`TagsUiPort`, `TrashUiPort`, `StudyUiPort`, `GraphUiPort`, `PaletteUiPort`); el controlador del espacio (`editor/session`) los cumple de forma estructural, sin que los módulos lo importen.
- Nota: `packages/modules` compila con `exactOptionalPropertyTypes: false` (heredado de la UI migrada; BlockNote no lo soporta). Código nuevo de `domain/application` debería seguir sin depender de ello.

## Plataformas y mobile

- Un puerto = una capacidad (`Keychain`, `WorkspaceStorage`, `OAuthPort`, `FolderPicker`, `Scheduler`…). Cada plataforma implementa los que soporta; la app declara capacidades y el módulo degrada si falta una (por ejemplo, sin `FolderPicker` no ofrece carpeta local).
- Variantes por SO dentro de `platform-*` (`src/<modulo>/linux|windows|macos|android|ios`), nunca con `if (os)` en un módulo.
- Mobile usa la misma UI responsiva. Navegación, gestos y tamaños se resuelven con breakpoints y el shell de `apps/mobile`; no se duplica `ui/` por factor de forma.

## Cómo se crea un módulo o un archivo

- Módulo nuevo: carpeta `packages/modules/src/<modulo>/` con `index.ts` y solo las capas que use. Nombre en inglés, sustantivo de dominio (`backup`, `pages`, `flashcards`).
- Lógica nueva → `domain/` o `application/` del módulo dueño. Pantalla nueva → `ui/` del mismo módulo. Dependencia de plataforma nueva → un puerto en `ports/` y su implementación en cada `platform-*`.
- Código usado por 2+ módulos → `shared/`. Nunca copiar entre módulos.
- Prueba junto al archivo (`x.test.ts`). Toda regla pública se exporta desde `index.ts`.
- `packages/core` y `packages/ui` fueron retirados: el test de arquitectura falla si vuelve a aparecer un archivo en ellos.

## Cumplimiento

`tests/architecture.test.ts` (Vitest, entra en `bun run test`) falla si:
- una capa importa a otra en contra de las reglas de arriba;
- un módulo importa internos de otro módulo;
- hay ciclos entre módulos;
- se crea un archivo fuera de `modules/<m>/{domain,application,ports,ui,i18n}`, `shared`, `platform-*` o `apps`;
- `packages/core` o `packages/ui` reciben archivos (ya no existen; la lista de excepciones está vacía).

La **lista de excepciones** (`tests/architecture.legacy.json`) enumera lo aún no migrado. Solo puede **encogerse**: el test falla si crece.

## Migración

Incremental, un módulo por tarea ODD, con `bun run typecheck` y `bun run test` verdes en cada paso. Piloto: `backup`. Orden y estado en `odd/tasks/arquitectura-modular.md`.
