# Spec 014 — Post-its (tableros de notas rápidas y lienzo libre)

## 1. Objetivo

Incorporar un sistema de **Post-its** (*Sticky notes*) como entidad independiente dentro del espacio de trabajo de `v-note`, combinando la agilidad de notas breves tipo Apple Notes / Google Keep con la libertad espacial de un tablero de post-its. Las notas se organizan en múltiples tableros con dos modos de vista intercambiables (**Cuadrícula** y **Lienzo libre 2D**), edición directa en el sitio, captura rápida global, listas de verificación interactivas, recordatorios, búsqueda global, respaldo multi-destino y exportación a Markdown.

---

## 2. Requisitos funcionales

### A. Modelo de datos y tableros
- **RF-1 Entidad independiente (`stickies`):** los post-its viven en el módulo vertical `stickies` dentro del espacio de trabajo activo (no son bloques dentro de una página), con opción de convertir cualquier post-it en una página completa de `v-note`.
- **RF-2 Múltiples tableros:** el espacio de trabajo admite varios tableros de post-its accesibles desde una sección dedicada **«Post-its»** en la barra lateral, con un tablero predeterminado creado automáticamente al inicializar. Se pueden crear, renombrar, reordenar y eliminar tableros.
- **RF-3 Contenido de cada post-it:** título opcional (si queda vacío se muestra directamente el cuerpo), cuerpo en Markdown ligero (negrita, cursiva, listas, casillas `- [ ]`/`- [x]`, etiquetas `#etiqueta` y enlaces internos `[[página]]`), lista de etiquetas y recordatorio opcional.
- **RF-4 Paleta y apariencia:** cada post-it usa un color de la paleta del tema (`yellow`, `blue`, `green`, `pink`, `purple`, `orange`, `gray`) aplicado como fondo completo suavemente teñido mediante los tokens `--block-*-bg`, `--block-*-text` y bordes del tema, respetando modo claro, oscuro y temas personalizados.

### B. Vistas y acomodo en el tablero
- **RF-5 Alternancia Cuadrícula / Lienzo libre:** cada tablero recuerda su modo de vista activo (`grid` o `canvas`) y permite alternar entre ambos sin perder datos ni posiciones.
- **RF-6 Vista de cuadrícula:** tarjetas con altura adaptable al contenido, reordenables por arrastre, con sección superior fija para notas **fijadas (pin)**.
- **RF-7 Vista de lienzo libre 2D:** post-its posicionados en coordenadas `(x, y)` con zoom y desplazamiento (pan), ajuste opcional a rejilla magnética (*snap*), redimensionado libre desde la esquina (con tamaño mínimo) y **grupos/secciones visuales** opcionales para agrupar notas en el lienzo.
- **RF-8 Filtros y organización:** barra superior del tablero para filtrar por texto, color y etiqueta, además de cambiar entre notas activas, **Archivo** y **Papelera**.

### C. Creación, edición e interacciones rápidas
- **RF-9 Captura rápida global:** atajo global (`Ctrl+Shift+N`) y comando en la paleta (`Ctrl+K`) para abrir un diálogo de creación rápida de post-it desde cualquier vista de la aplicación, eligiendo tablero y color.
- **RF-10 Edición inline y ampliada:** al hacer clic en un post-it se edita directamente en el sitio; incluye un botón para abrirlo ampliado en un `Dialog` con edición cómoda, selector de recordatorio y enlaces a páginas.
- **RF-11 Checklists interactivos:** las casillas de verificación (`- [ ]` / `- [x]`) dentro de un post-it pueden marcarse y desmarcarse con un clic directo desde el tablero sin entrar en modo de edición completo.
- **RF-12 Menú de acciones rápidas y papelera:** cada post-it ofrece acciones para cambiar color, fijar/desfijar, archivar/desarchivar, duplicar, copiar texto, **convertir en página**, mover a papelera (con aviso temporal para deshacer) y eliminar definitivamente previa confirmación (`ConfirmDialog`).

### D. Integración con el ecosistema `v-note`
- **RF-13 Recordatorios y búsqueda global:** los post-its con fecha de recordatorio se integran con el módulo `reminders`; el buscador global (`Ctrl+K`) indexa título, cuerpo y etiquetas de los post-its activos/archivados y navega al tablero correspondiente.
- **RF-14 Persistencia, respaldo y exportación:** tableros, grupos y post-its se almacenan en SQLite local del espacio de trabajo, se incluyen en el respaldo multi-destino (`backup`) y pueden exportarse (tablero completo o nota individual) a Markdown.

---

## 3. Requisitos no funcionales

- **RNF-1 Stack mínimo:** cero dependencias npm o crates nuevas (`docs/constitution.md` art. 1).
- **RNF-2 Coherencia visual:** toda UI usa exclusivamente componentes y tokens de `@vnote/shared/design` (`skill vnote-ui`, spec 011); `coherence.test.ts` y `looseValues.test.ts` en verde sin ampliar líneas base.
- **RNF-3 Arquitectura modular:** fronteras estrictas (`tests/architecture.test.ts`); `domain/` y `application/` en TypeScript puro sin React, DOM ni Tauri; el resto de módulos solo importa `stickies` vía `@vnote/modules/stickies` o `@vnote/modules/stickies/ui`.
- **RNF-4 Privacidad, i18n y accesibilidad:** 100 % local (respaldo solo al destino configurado por la persona); textos completos en `es-MX` y `en`; operación completa por teclado y contraste AA en todos los temas.

---

## 4. Fuera de alcance (v1)

- Dibujo a mano alzada sobre los post-its.
- Ventanas flotantes a nivel de sistema operativo fuera de la app.
- Colaboración en tiempo real sobre el tablero.

---

## 5. Decisiones de diseño

| Tema | Decisión |
|------|----------|
| Nombre en interfaz | **«Post-its»** (`es-MX`) / **«Sticky notes»** (`en`) |
| Vistas del tablero | Alternancia `grid` (reordenable, altura adaptable) ↔ `canvas` (X/Y, zoom/pan, snap, redimensión, grupos) |
| Color de tarjeta | Fondo completo con tokens `--block-*-bg` / `--block-*-text` del tema |
| Edición | Inline directa + `Dialog` ampliado (`StickyDetailDialog`) + captura rápida (`Ctrl+Shift+N`) |
| Borrado | Papelera recuperable + deshacer; `ConfirmDialog` en borrado definitivo |


---

## Actualización (2026-12-18): Rediseño a Sticky notes e integración total

- **Nomenclatura unificada:** el módulo pasa a llamarse **Sticky notes** en toda la interfaz (`es-MX` y `en`), barra lateral, paleta de comandos y captura rápida.
- **UI/UX renovada (`StickiesView`, `StickyComposer`, `StickyCard`, `StickyDetailDialog`, `StickyCanvas`):**
  - Cabecera en 2 niveles con gestión directa de tableros (crear, renombrar, eliminar), buscador con ícono y bolitas clicables para filtrar por color en 1 clic.
  - Barra rápida superior estilo Google Keep con botón de **Checklist en 1 clic**, selector de color y enlace a páginas.
  - Tarjetas pastel limpias sin asa de arrastre muerta en Cuadrícula, botón real de **Fijar** arriba a la derecha, acciones discretas en hover/foco y `#etiquetas` sin duplicar como chips clicables al pie.
  - Edición en modal centrado teñido con el color de la nota y **autoguardado al cerrar**.
  - Lienzo libre con barra flotante abajo a la derecha, visible incluso vacío y creación con **doble clic**.
- **Conectividad con el resto de la aplicación:**
  - **Convertir en página o subpágina (`StickyConvertDialog`):** conserva todo el contenido (párrafos, viñetas y checklists como bloques reales) permitiendo elegir raíz o subpágina y archivar la sticky note original.
  - **Enlace bidireccional con páginas/subpáginas (`StickyPageLinkPicker`, `PageRelatedStickies`):** selector buscable + autocompletado `@`/`[[`, creación opcional si la página no existe y sección de **Sticky notes vinculadas** al pie de cada página con botón para crear una nueva ligada a ella.
  - **Búsqueda (`Ctrl+K`), Etiquetas, Recordatorios y Grafo:** abrir una sticky note desde `Ctrl+K` despliega directamente su modal; las etiquetas y recordatorios aparecen en las vistas globales de **Etiquetas** y **Recordatorios**; y el **Grafo** ofrece el interruptor **Mostrar sticky notes**.
