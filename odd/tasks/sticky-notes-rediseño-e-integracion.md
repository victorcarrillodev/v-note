# Tarea ODD: Rediseño de Sticky notes e integración con la aplicación

- **Clasificación:** Seguimiento
- **Fecha:** 2026-12-18
- **Objetivo:** Renombrar globalmente el módulo a **Sticky notes**, modernizar su UI/UX al estilo Google Keep integrado a `@vnote/shared/design` eliminando íconos muertos y ruido visual, y conectarlo de punta a punta con páginas, subpáginas, búsqueda global (`Ctrl+K`), Etiquetas, Recordatorios y Grafo.

## Cambios de UI y UX
1. **Nomenclatura global:** Todas las cadenas `es-MX` y `en` pasan a **Sticky notes** (`packages/modules/src/stickies/i18n/*`).
2. **Marco y cabecera en 2 niveles (`StickiesView.tsx`):**
   - Contenedor centrado con márgenes consistentes (`max-w-6xl mx-auto px-6 py-6`).
   - Nivel 1: título **Sticky notes**, selector de tableros visible con acciones para **crear** y **renombrar** tableros, pestañas compactas (*Activas · Archivo · Papelera*), alternancia *Cuadrícula / Lienzo libre* y menú `...`.
   - Nivel 2: buscador limpio con ícono (sin etiqueta flotante), **bolitas de color clicables** (`StickyColorPicker allowAll`) para filtrar en 1 clic, selector de etiquetas (solo si existen) y botón *Limpiar filtros*.
3. **Compositor rápido (`StickyComposer.tsx`):** Barra fija superior estilo Google Keep que se despliega al hacer clic con título, texto, botón de **Checklist en 1 clic**, selector de color y botón buscable **Vincular página** + autocompletado `@`/`[[`.
4. **Tarjetas limpias (`StickyCard.tsx`, `StickyGrid.tsx`):**
   - Fondo pastel suave adaptado al tema claro/oscuro, borde fino y sombra en hover.
   - Sin asa de arrastre muerta en vista Cuadrícula (se arrastra la tarjeta entera).
   - Botón real de **Fijar / Desfijar** arriba a la derecha (visible siempre si está fijada; en hover/foco si no).
   - Barra de acciones discreta al pie en hover/foco (*Color, Editar, Más `...`*).
   - Etiquetas `#tag` sin duplicar: se muestran una sola vez como chips clicables al pie para filtrar por etiqueta.
5. **Edición en modal centrado con autoguardado (`StickyDetailDialog.tsx`):** Superficie teñida con el color de la nota, checklist en 1 clic, vincular página + `@`/`[[`, botones de Fijar/Archivar, recordatorio y guardado automático al cerrar.
6. **Lienzo libre pulido (`StickyCanvas.tsx`):** Barra flotante compacta abajo a la derecha (*Ajustar a rejilla, Nuevo grupo, Zoom*), visible incluso cuando está vacío y **doble clic en el lienzo para crear una sticky note** en esas coordenadas.

## Integraciones con el resto de la aplicación
1. **Convertir en página o subpágina (`StickyConvertDialog.tsx`, `App.tsx`):** Conserva todo el contenido (párrafos, viñetas y checklists como bloques reales) mediante `commitImport`, eligiendo destino (**raíz** o **subpágina** de una página existente) y opción para archivar la sticky note original.
2. **Vincular páginas y crear faltantes (`StickyPageLinkPicker.tsx`, `StickiesView.tsx`):** Selector buscable + autocompletado `@`/`[[` y diálogo de confirmación para crear páginas inexistentes al hacer clic en `[[Título]]`.
3. **Sticky notes vinculadas en Páginas/Subpáginas (`PageRelatedStickies.tsx`, `PageArea.tsx`):** Sección discreta al pie de cada página mostrando mini-tarjetas clicables de sticky notes que la enlazan + botón **Nueva sticky note para esta página**.
4. **Búsqueda global (`Ctrl+K`):** Seleccionar una sticky note navega a su tablero y abre directamente su modal de edición (`initialNoteId`).
5. **Recordatorios (`RemindersView.tsx`):** Muestra la sección *Recordatorios de Sticky notes* con acceso directo y descarte.
6. **Etiquetas globales (`TagsView.tsx`):** Al expandir una etiqueta muestra también las sticky notes que la usan.
7. **Grafo de ideas (`GraphView.tsx`):** Interruptor *Mostrar sticky notes* para renderizar sticky notes enlazadas como nodos conectados a sus páginas.
