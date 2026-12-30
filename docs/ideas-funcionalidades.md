# Ideas de nuevas funcionalidades

- **Fecha:** 2026-12-29
- **Contexto:** rama `features` (estado posterior a `docs/specs/018-v-note-fixtures/`)
- **Enfoque:** notas para estudio general, trabajo profesional y soporte avanzado para programación

## Base actual

La aplicación ya cuenta con una base sólida: editor de bloques con columnas, ecuaciones, Mermaid, código ejecutable fragmentado, bases de datos tipo Notion, diagramas unificados, gráficas, post-its con grupos, flashcards con racha, corrector bilingüe, historial, grafo, PDF con anotaciones y sincronización cifrada.

---

## 1. Programación y sistemas

- [ ] **1. Proyectos multiarchivo + vista previa Web en vivo** *(evolución natural de la spec 018 §4)*
  - Permitir que varios archivos de código de la misma página (`utils.py` → `main.py`, o `index.html` + `styles.css` + `app.js`) se importen entre sí mediante un sistema de archivos virtual en el runner.
  - Agregar un modo **Preview HTML/CSS/JS** en sandbox aislado para notas de frontend.
- [ ] **2. Bloque «Recorrido de código / Diff interactivo» (Code Walkthrough)**
  - **Diff lado a lado / unificado** para documentar refactors, bugs o comparar dos algoritmos.
  - **Pasos enlazados a líneas** (`Paso 1 → líneas 4–9`, `Paso 2 → líneas 15–20`): al hacer clic en cada explicación se resaltan esas líneas en el código.
- [ ] **3. Bloque «SQL / Explorador de datos» offline**
  - Consultar archivos CSV/JSON adjuntos o bases de datos propias con SQL (SQLite/DuckDB en WASM local).
  - Conectar el resultado directamente al módulo de **Gráficas** (`charts`) para análisis y estudio de bases de datos o ciencia de datos.
- [ ] **4. Bloque «API / HTTP Playground» embebido**
  - Documentar endpoints (`GET`/`POST`, headers, body JSON y variables locales sin secretos).
  - Probar peticiones o guardar respuestas de ejemplo (*mocks*) para estudiar/documentar APIs offline, con exportación a `curl` / `fetch`.

## 2. Estudio general

- [ ] **5. Lectura activa: PDF en panel dividido ↔ citas ancladas en el apunte**
  - Abrir un libro, paper o diapositivas en PDF fijado a un lado de la nota.
  - Subrayar un fragmento o región y crear una **cita clicable** en el apunte que, al pulsarla, abre el PDF justo en esa página y zona.
- [ ] **6. Oclusión en imágenes/diagramas + «Tapar para recordar» en la nota**
  - **Oclusión visual:** tapar etiquetas sobre una imagen o diagrama (anatomía, topología de red, mapas, química) para convertirla en tarjetas de repaso.
  - **Huecos en línea (`{{respuesta}}`):** activar un «Modo estudio» en cualquier página que oculta los conceptos clave para repasarla leyendo sin salir de la nota.
- [ ] **7. Layout Cornell + conversión automática a flashcards**
  - Vista/plantilla de página estilo **Método Cornell** (columna de preguntas/palabras clave a la izquierda, apuntes a la derecha, resumen abajo).
  - Enviar las preguntas de la columna izquierda con un clic al mazo de **Flashcards**.
- [ ] **8. Grabación de audio local con marcas de tiempo sincronizadas**
  - Grabar una clase o reunión localmente en el workspace mientras se escribe.
  - Insertar con un atajo marcas como `[14:32]` vinculadas al audio para saltar directo a lo que se dijo al escribir esa línea.
- [ ] **9. Gestor ligero de fuentes y citas (`@cita`)**
  - Catálogo de referencias (libros, papers, artículos web, videos con minuto) citables dentro de cualquier nota.
  - Exportación como bibliografía (APA / IEEE / BibTeX).

## 3. Trabajo y productividad profesional

- [ ] **10. Vista «Hoy / Centro de mando» + Nota diaria**
  - Pantalla principal opcional que agrupa automáticamente tareas pendientes de todas las páginas (`TaskBlock` globales), eventos de `planning`, repasos de flashcards del día y elementos en el buzón (`InboxTriage`).
  - Nota diaria con plantilla que arrastra pendientes del día anterior.
- [ ] **11. Modo Presentación instantáneo (diapositivas vivas desde la nota)**
  - Presentar cualquier página a pantalla completa dividiendo por encabezados o separadores.
  - Mantener **gráficas, diagramas, ecuaciones y bloques de código ejecutables en vivo** para exposiciones académicas y juntas de trabajo.
- [ ] **12. Bloques sincronizados / Transclusión (`![[Página#Sección]]`)**
  - Incrustar un bloque, definición, tabla o diagrama de otra página en tiempo real (editar en el origen se refleja en todas las notas que lo usan).
  - Útil para glosarios, specs, plantillas de cliente o teoremas compartidos.
- [ ] **13. Minutas de reunión y Runbooks accionables**
  - Plantillas/bloques estructurados (asistentes, agenda, decisiones, responsables y fechas).
  - Integración de acciones con el agregador global de tareas y los recordatorios.
- [ ] **14. Exportar árbol de páginas como mini-wiki estática navegable**
  - Exportar una carpeta o espacio entero como un paquete HTML estático con índice lateral, buscador local, enlaces entre páginas resueltos y temas.
  - Útil para entregar documentación, portafolios o guías de estudio.

## 4. Experiencia transversal (multitarea y lienzo)

- [ ] **15. Pestañas + Vista dividida (Split View)**
  - Abrir dos paneles en paralelo dentro de la ventana (por ejemplo, un apunte a la izquierda y una base de datos, grafo, tablero de post-its, PDF o segunda página a la derecha).
- [ ] **16. Pizarra de conocimiento (post-its + páginas y bloques vivos)**
  - Evolucionar el módulo `stickies` para arrastrar al lienzo libre tarjetas vivas de páginas, imágenes, fragmentos de código o gráficas y conectarlas con flechas para lluvia de ideas, mapas de proyectos o investigación.

---

## Top 3 sugerido para arrancar

Por impacto diario en **estudio + trabajo + programación** y encaje sobre lo ya construido:

1. **Pestañas + Vista dividida (Split View)** — incluye abrir un PDF o una segunda nota al lado y multiplica el valor de lo que ya existe.
2. **Vista «Hoy» + Agregador global de tareas + Nota diaria** — convierte v-note en un centro de trabajo y estudio diario real.
3. **Modo Presentación vivo** o **Proyectos multiarchivo + Preview Web** — el primero brilla para estudio y trabajo en general; el segundo refuerza el diferencial de programación.

Cuando decidas qué idea priorizar, puede promoverse a una especificación formal en `docs/specs/019-...`.
