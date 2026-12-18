# Spec 012 — Bienvenida de primera instalación, sincronización inicial y atajos en texto

## 1. Objetivo

1. **Anotación de atajos de teclado en texto (`shortcut` / `<kbd>`):** permitir documentar combinaciones de teclas dentro de las notas con apariencia de teclas físicas individuales (`[Ctrl] + [Shift] + [P]`), insertables por sintaxis rápida en texto, comando `/` y barra de formato, y exportables como `<kbd>` en Markdown y HTML.
2. **Experiencia de primera apertura, dispositivo nuevo y gestión de espacios:** guiar a la persona desde el primer arranque para elegir dónde vivirán sus datos (**Solo en este equipo**, **Google Drive** o **GitHub**, más acceso discreto a Dropbox/Carpeta local), recuperar o activar sincronización continua sin fricción en dispositivos nuevos, aterrizar en un **Espacio de Bienvenida** estructurado en **2 niveles** (*«Introducción rápida»* y *«Guía completa a detalle»*) con un **Modal de bienvenida por pasos**, contar desde el inicio con su espacio personal **«Mis apuntes»**, y ofrecer una vista de **Espacios de trabajo** rediseñada con tarjetas visuales y sugerencias rápidas.

---

## 2. Requisitos funcionales

### A. Atajos de teclado en línea (`shortcut`)
- **RF-1 Inserción triple:** un atajo de teclado en línea puede crearse de tres maneras:
  1. **Sintaxis rápida al escribir:** `[[kbd:Ctrl+K]]` o `<kbd>Ctrl+K</kbd>` convierte automáticamente el texto en un nodo inline `shortcut`.
  2. **Menú `/`:** comando `/atajo` (alias: `shortcut`, `kbd`, `tecla`, `combinacion`) inserta un nodo `shortcut` en modo edición.
  3. **Barra de formato:** botón de teclado (`Icon name="keyboard"`); si hay texto seleccionado (ej. `Ctrl+Shift+P`) lo convierte en `shortcut`, y si no hay selección inserta uno vacío en edición.
- **RF-2 Representación visual por teclas:** combinaciones separadas por `+` (ej. `Ctrl + Shift + P`) se dividen y muestran como teclas físicas individuales (`<kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>P</kbd>`). La tecla `+` literal se admite escribiendo `Ctrl++`. Al hacer clic sobre cualquier atajo existente se puede editar en el sitio (`Enter` confirma, `Escape` cancela).
- **RF-3 Literalidad y alias `Mod`:** todas las teclas escritas por la persona (`Ctrl`, `Cmd`, `Alt`, `Option`, `Shift`, `F5`, etc.) se conservan literales para respetar apuntes técnicos exactos. Solo el alias explícito `Mod` (sin distinción de mayúsculas) se adapta a `⌘` en macOS/iOS y `Ctrl` en Windows/Linux/Android.
- **RF-4 Persistencia, búsqueda y exportación:** el nodo `shortcut` persiste en Yjs (`<shortcut keys="..." />`), aporta su texto al índice de búsqueda FTS (`plainText`) y se exporta en Markdown y HTML como `<kbd>Tecla1</kbd>+<kbd>Tecla2</kbd>` sin alterar la salida ni el CSS de páginas que no contienen atajos.

### B. Pantalla de bienvenida inicial y sincronización en dispositivo nuevo
- **RF-5 Pantalla de primera instalación (`WelcomeScreen`):** cuando la aplicación arranca sin espacios de trabajo (`0` espacios), muestra una pantalla de bienvenida centrada con identidad de marca y **3 tarjetas principales**:
  1. **Solo en este equipo (Local)** — almacenamiento 100 % en SQLite local sin cuenta ni conexión.
  2. **Google Drive** — inicio de sesión OAuth PKCE.
  3. **GitHub** — inicio de sesión por GitHub Device Flow (o token).
  Debajo incluye un enlace discreto **«Otras opciones (Dropbox o carpeta local)»** que lleva a la configuración avanzada/restauración.
- **RF-6 Detección en dispositivo nuevo con respaldo existente:** si al conectar Google Drive o GitHub (desde la bienvenida o desde Espacios de trabajo) el destino remoto ya contiene un manifiesto de respaldo, se abre `SyncOnboardingDialog` mostrando un resumen claro (`N espacios`, `M páginas`, `fecha de última sincronización` y `dispositivo origen`) y tarjetas de acción:
  1. **Traer mis espacios de la nube** (acción recomendada en equipo nuevo: descarga los espacios, activa sincronización continua y abre el espacio principal).
  2. **Combinar con datos locales** (visible cuando ya existen datos locales).
  3. **Empezar limpio / cambiar destino** (con doble confirmación si implica sobrescribir la nube).
- **RF-7 Cuenta nueva sin respaldo previo:** si la persona inicia sesión en Google Drive o GitHub durante la bienvenida y la cuenta aún no tiene respaldo previo, la aplicación activa automáticamente la sincronización continua (`continuous: true`, creando la carpeta `v-note-backup` en Drive o el repositorio privado `v-note-backup` en GitHub), crea los espacios iniciales y ejecuta el primer respaldo en segundo plano sin pasos manuales extra.

### C. Espacio de Bienvenida, espacio personal y Modal por pasos
- **RF-8 Espacios iniciales automáticos:** al completar el arranque inicial sin restaurar desde la nube (ya sea en modo *Solo local* o con cuenta nueva vacía), la aplicación crea dos espacios de trabajo:
  1. **«Mis apuntes»** (`My notes`): espacio personal vacío, marcado como predeterminado para captura rápida (`isCaptureDefault`).
  2. **Espacio de Bienvenida** (`Guía de la app`): espacio interactivo que se abre en primer lugar para recibir a la persona.
- **RF-9 Estructura en 2 niveles del Espacio de Bienvenida:** la raíz de la barra lateral del Espacio de Bienvenida contiene únicamente **2 páginas raíz**:
  1. **«Introducción rápida»** (abierta por defecto): lectura de ~2 minutos con explicación breve de Espacio/Página/Bloque, lista de verificación interactiva, ejemplos vivos de `/` y atajos `<kbd>`, aviso de que *«Mis apuntes»* ya está creado, y enlace directo (`mention`) a la guía detallada.
  2. **«Guía completa a detalle»**: página índice que agrupa como subpáginas las 22 páginas profundas del manual (cubriendo las 19 secciones de `docs/manual`).
- **RF-10 Modal de bienvenida por pasos (`WelcomeModal`):** al aterrizar por primera vez en el Espacio de Bienvenida se muestra un modal asistente (`Dialog`) de **4 pasos** (*1. Estructura espacio/página/bloque*, *2. Editor ágil y atajos en texto*, *3. Estudio técnico y corrector*, *4. Datos locales y respaldo*) con botones `Anterior`, `Omitir`, `Siguiente` / `Empezar`. Al cerrarlo o completarlo guarda `welcome_modal_seen = "1"` en preferencias, y puede reabrirse en cualquier momento desde la paleta de comandos (`Ctrl+K` → *«Ver pasos de bienvenida»*).

### D. Pantalla de Espacios de trabajo (`WorkspaceManagerView`)
- **RF-11 Diseño en tarjetas y creación guiada:** la vista de espacios presenta cada espacio como una tarjeta visual (`Card`) con avatar, selector de color de acento, estado (*Abierto*, *Captura rápida*), ubicación local y acciones accesibles, además de chips de sugerencia rápida al crear un espacio nuevo (*«Mis apuntes»*, *«Universidad»*, *«Sistemas / Código»*, *«Proyectos»*).
- **RF-12 Banner de sincronización en dispositivo nuevo:** cuando no hay destino de sincronización configurado y la persona no ha elegido *Solo local* (ni ha descartado el aviso), `WorkspaceManagerView` muestra un banner destacado con botones directos para conectar **Google Drive** o **GitHub** (o descartarlo para quedarse solo en local).

---

## 3. Requisitos no funcionales
- **RNF-1 Stack mínimo:** cero dependencias npm o crates nuevas (`docs/constitution.md` art. 1).
- **RNF-2 Coherencia visual:** toda UI usa exclusivamente componentes y tokens de `@vnote/shared/design` (`skill vnote-ui`, spec 011); `coherence.test.ts` en verde sin ampliar líneas base.
- **RNF-3 Arquitectura modular:** fronteras respetadas (`tests/architecture.test.ts`); parser de atajos en `content` (TS puro), exportación en `export`, UI del editor en `editor`, bienvenida/modal en `guide` y `settings`, sincronización en `backup`, composición en `shell`.
- **RNF-4 Privacidad e i18n:** ninguna conexión externa salvo que la persona pulse explícitamente conectar Google Drive, GitHub o Dropbox; credenciales solo en llavero del sistema; todos los textos en `es-MX` y `en`; accesibilidad AA y operación completa por teclado.

---

## 4. Decisiones de diseño
| Tema | Decisión |
|------|----------|
| Inserción de atajos | Sintaxis `[[kbd:...]]` y `<kbd>...</kbd>` + `/atajo` + botón en barra de formato |
| Visualización y exportación | Teclas separadas `[Ctrl] + [Shift] + [P]` y `<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>` |
| Adaptación al SO | Literal por defecto; solo `Mod` se traduce a `⌘` (Apple) o `Ctrl` (resto) |
| Flujo de 1.ª apertura | `WelcomeScreen` (Local / Drive / GitHub) → Espacio de Bienvenida (*Introducción rápida*) + `WelcomeModal` encima |
| Espacio personal inicial | Se crea *«Mis apuntes»* automáticamente junto al Espacio de Bienvenida |
| Raíz de Bienvenida | 2 páginas raíz: *«Introducción rápida»* y *«Guía completa a detalle»* (con las 22 subpáginas dentro) |
| Cuenta nube vacía en 1.ª vez | Activa sincronización continua automáticamente (`v-note-backup`) y respalda sin pasos extra |

---

## 5. Criterios de finalización
- Pruebas unitarias y de UI para RF-1..RF-12 en verde.
- `guidePlan.test.ts` verifica cobertura de las 19 secciones del manual y las 2 páginas raíz en `seedGuide.test.ts`.
- `golden.test.ts`, `exportCss.test.ts`, `coherence.test.ts` y `tests/architecture.test.ts` en verde.
- `bun run typecheck` y `bun run test` pasan sin errores.


---

## Actualización (2026-12-18): Bienvenida visual, tour Spotlight y guía interactiva

Se rediseñó la primera experiencia del usuario eliminando tecnicismos y haciéndola visual e interactiva:

- **Primera pantalla limpia a pantalla completa (`WelcomeScreen` + `WelcomePreview`):** sin barra lateral ni controles de sincronización antes de elegir almacenamiento; diseño en 2 columnas con simulación animada en bucle suave (*«Escribe rápido, organiza sin esfuerzo»*), selector rápido de **Tema (Claro/Oscuro)** e **Idioma (ES/EN)** y 2 opciones principales (*Guardar solo en este equipo* vs *Conectar con la nube* → sub-flujo con Google Drive recomendado, Dropbox, Carpeta en tu equipo y GitHub en bloque desplegable avanzado).
- **Tour Spotlight interactivo (`SpotlightTour`):** recorrido no bloqueante de 4 pasos reales (**Espacio**, **Nueva página**, **Comando `/`** y **Búsqueda rápida `Ctrl+K`**) que avanza automáticamente al realizar la acción indicada con feedback celebratorio y botón de Ayuda (`?`) en `AppHeader` para repetir el recorrido o abrir la guía.
- **Guía interactiva y ejemplos iniciales (`GuideInteractivePanel`, `quickIntroPage`, `seedPersonalStarterPages`):** limpieza de sintaxis cruda (`[[kbd:...]]`), tarjetas visuales de **Espacio / Página / Bloque**, retos prácticos con micro-celebración y botón **Empezar en Mis apuntes**, tarjetas con demos animadas ampliables en *Guía completa a detalle* y 2 notas de ejemplo iniciales (*Apuntes de ejemplo* y *Lista de pendientes*) en *Mis apuntes*.
