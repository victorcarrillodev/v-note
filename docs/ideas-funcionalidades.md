# Ideas de nuevas funcionalidades

- **Fecha:** 2026-12-29
- **Última actualización:** 2026-12-30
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

## 5. Más ideas nuevas (estudio, trabajo y programación)

- [ ] **17. Modo «Enfoque / Sesión cronometrada» (Pomodoro contextual + registro de tiempo)**
  - Temporizador discreto vinculado a una página, materia o proyecto, con registro de tiempo acumulado por página/etiqueta/espacio y modo «Sin distracciones» que oculta la barra lateral y controles secundarios.
- [ ] **18. Bloque «Línea de tiempo / Cronología visual»**
  - Componente ligero dentro de cualquier página (horizontal o vertical) con hitos, fechas, etiquetas de estado y enlaces a páginas — útil para estudiar historia o procesos, y para *roadmaps* o *postmortems* de incidentes en el trabajo.
- [ ] **19. Bloque «Matriz de comparación y decisión» (Pros/Contras, FODA, Eisenhower, ponderada)**
  - Más estructurada que una tabla simple y más ligera que una base de datos completa: permite puntuar criterios con pesos automáticos (elegir una librería/arquitectura o comparar teorías) y resaltar la opción ganadora.
- [ ] **20. Bloque «Cuaderno de ejercicios con autocomprobación»**
  - Preguntas de opción múltiple, verdadero/falso, relacionar columnas o ejercicios de código con **casos de prueba ocultos** (`input → output esperado`) para crear guías de estudio interactivas, simulacros de examen o retos de programación locales.
- [ ] **21. Bloque «Lógica, tablas de verdad y calculadora en línea con unidades»**
  - Escribir una expresión booleana (`(A AND B) OR NOT C`) y generar su tabla de verdad o mapa de Karnaugh, además de cálculos rápidos en línea con unidades y bases numéricas (`120 ms * 60 fps`, `2.5 GB a MiB`, `0xFF → bin/dec`).
- [ ] **22. Bóveda / páginas protegidas con contraseña**
  - Reutilizar la base criptográfica existente (AES-GCM + PBKDF2 del respaldo cifrado) para proteger con contraseña o PIN páginas o carpetas sensibles (finanzas, diario personal, documentación confidencial de trabajo) con bloqueo automático por inactividad.
- [ ] **23. Modo «Lectura y revisión» (sin edición accidental)**
  - Vista limpia para repasar apuntes largos o revisar documentos de trabajo con tipografía ajustable, barra de progreso/tiempo de lectura, resaltado rápido y notas al margen sin activar el cursor de edición.
- [ ] **24. Plantillas dinámicas con variables al crear página**
  - Al crear una nota desde plantilla (*Apunte de clase*, *Spec técnica*, *Minuta*, *Reporte de bug*, *Ficha de lectura*), pedir valores iniciales (`Materia`, `Proyecto`, `Fecha`, `Autor`) que rellenan automáticamente título, propiedades, etiquetas y bloques.
- [ ] **25. Bloque de dibujo libre / escritura a mano**
  - Lienzo ligero de trazo libre (bolígrafo, marcador, borrador y fondos cuadriculado/punteado/rayado) para fórmulas manuscritas, bocetos rápidos de arquitectura o esquemas en clase con tableta, stylus o ratón.

## 6. Ideas que complementan lo que ya existe (sinergias entre módulos)

- [ ] **26. Código ejecutable (`runner`) → Gráficas (`charts`) y tablas en vivo**
  - Cuando un bloque de Python o JS genere datos JSON/CSV estructurados (o use un helper `vnote.chart(...)`), ofrecer un botón «Graficar resultado» que alimente o actualice un bloque de **Gráfica** en la misma página (estilo mini-Jupyter local).
- [ ] **27. Oclusión visual completa (`diagrams` + imágenes + `flashcards`)**
  - Evolucionar `StudyOcclusionOverlay` (que hoy tapa etiquetas en diagramas y crea 1 tarjeta de texto) para: (a) generar **tarjetas visuales reales** en `flashcards` (una por etiqueta o grupo, mostrando la tapa y revelándola al voltear), y (b) extender la oclusión a cualquier **imagen o recorte de PDF**.
- [ ] **28. Puente bidireccional entre Diagramas, Bases de datos y Código**
  - Generar un **diagrama ER** automáticamente desde las relaciones entre tus **Bases de datos**, generar diagramas **Mermaid** desde bloques de código de la página, y convertir listas jerárquicas o mapas mentales ↔ estructura de encabezados de la página (ampliando `ListToDiagramButton`).
- [ ] **29. Post-its (`stickies`) ↔ Kanban, Tareas y Mapas mentales**
  - Ampliar `StickyConvertDialog` para convertir un grupo de post-its directamente en tarjetas de un tablero Kanban (base de datos), en una lista de tareas con recordatorios o en un mapa mental conservando colores y agrupaciones.
- [ ] **30. Grafo de conocimiento (`graph`) con capas de estudio y trabajo**
  - Superponer indicadores de otros módulos en el grafo: **mapa de calor de retención** (temas con flashcards vencidas o falladas), **páginas con tareas vencidas**, **notas huérfanas** sin enlaces y un panel lateral de **grafo local** (vecindario a 1–2 saltos de la página actual).
- [ ] **31. Captura rápida (`capture`) + Ligas web (`weblinks`) → Biblioteca «Leer después» offline**
  - Al guardar una URL desde el recortador web o `QuickCaptureView`, permitir guardar una **copia limpia en Markdown** del artículo para leerlo, subrayarlo, comentarlo y enlazarlo sin depender de conexión ni de que el sitio siga en línea.
- [ ] **32. Asistente IA (`assistant`) conectado a acciones del propio espacio (opt-in)**
  - Complementar el asistente actual con flujos sobre módulos existentes: generar flashcards o cuestionarios de la página actual, explicar el error de la última ejecución de código, resumir cambios entre versiones del historial o sugerir enlaces a páginas relacionadas.
- [ ] **33. Historial de versiones (`history`) con comparador visual y restauración parcial**
  - Añadir una vista **diff bloque a bloque** entre dos versiones de una página (párrafos, código y propiedades) con opción de restaurar **solo un bloque o sección** sin sobreescribir toda la página.

## 7. Mejoras dentro de las funcionalidades actuales

- [ ] **34. Editor de bloques y escritura**
  - **Encabezados plegables** (colapsar todo el contenido bajo un H1–H3 para navegar notas largas).
  - **Buscar y reemplazar en la página** (`Ctrl+H`) con soporte de expresiones regulares y coincidencia exacta.
  - **Notas al pie (`[^1]`)** y **contador en vivo** de palabras, caracteres y tiempo de lectura (con meta opcional para ensayos o reportes).
  - **Selección múltiple de bloques** (`Shift+clic` o recuadro) para mover, borrar, colorear o convertir varios bloques a la vez.
  - **Bloque de pestañas (Tabs)** dentro de una nota (ideal para comparar el mismo ejemplo en Python / JS / Rust, o *Teoría / Ejemplo / Ejercicio*).
- [ ] **35. Bloques de código (`spec 018 §4` y `runner`)**
  - **Resaltado de líneas específicas** (`highlight: 3,7-10`) y líneas de diff (`+` / `-`) en modo lectura.
  - **Métricas y snapshots de salida:** mostrar tiempo de ejecución, guardar la salida esperada junto al bloque y avisar si al re-ejecutar cambió.
  - **Auto-formateo con un clic** (JSON, JS/TS, HTML, CSS, SQL, Python) y **snippets personales reutilizables** por lenguaje.
  - **Argumentos (`argv`) y variables de entorno temporales** en el menú de ejecución, además de `stdin`.
- [ ] **36. Bases de datos y fórmulas (`content/databases` y `content/formulas`)**
  - **Rollups / agregaciones desde relaciones** (ej. porcentaje de tareas completadas de un proyecto, suma de horas o promedio de calificaciones).
  - **Agrupación en Tabla/Lista** y **fila de resumen al pie** (suma, promedio, conteo, mín/máx).
  - **Motor de fórmulas más rico** (funciones de texto, fechas `dateDiff`/`formatDate`, listas y condicionales) con autocompletado y vista previa del resultado en vivo.
  - **Plantillas de fila por base de datos** e **importación/exportación CSV y JSON** con mapeo de columnas sobre tablas existentes.
- [ ] **37. Flashcards y repetición espaciada (`flashcards`)**
  - **Algoritmo FSRS** como opción más precisa para optimizar intervalos y reducir repasos innecesarios.
  - **Modo estudio intensivo (Cram)** filtrado por etiqueta, carpeta o «más falladas» antes de un examen sin alterar la programación normal.
  - **Tarjetas bidireccionales** (anverso ↔ reverso automático, clave para idiomas y definiciones) y soporte rico de **código resaltado, ecuaciones y diagramas** dentro de las tarjetas.
- [ ] **38. Diagramas y mapas mentales (`diagrams`)**
  - **Grupos colapsables, capas y minimapa** para diagramas grandes de arquitectura o mapas mentales extensos.
  - **Alineación inteligente y auto-layout** (distribuir nodos horizontal/verticalmente u ordenar árbol/flujo con un clic).
  - **Biblioteca personal de componentes** para guardar sub-estructuras de nodos reutilizables.
- [ ] **39. Gráficas (`charts`)**
  - **Líneas de tendencia/regresión, líneas de referencia (meta/umbral) y anotaciones** sobre puntos clave.
  - **Pegado directo desde Excel / Google Sheets / CSV** en el `DataSheet` y enlace vivo a una vista filtrada de **Base de datos**.
- [ ] **40. Búsqueda global, etiquetas y navegación**
  - **Búsquedas guardadas (vistas inteligentes)** fijables en la barra lateral (ej. `etiqueta:#examen estado:pendiente`).
  - **Etiquetas jerárquicas** (`#uni/sistemas/redes`, `#trabajo/cliente-x`) y renombrado/fusión masiva de etiquetas.
  - **Historial de navegación (`Alt+←` / `Alt+→`)**, páginas recientes en la paleta de comandos y favoritos por espacio.
- [ ] **41. Corrector ortográfico y gramatical (`spellcheck`)**
  - **Perfiles de estilo por contexto** (académico/formal, técnico/código que ignora `camelCase`/`snake_case` e identificadores, o informal) y detección de muletillas, repeticiones cercanas y oraciones demasiado largas.
- [ ] **42. Respaldos, sincronización y espacios de trabajo (`backup` y `workspaces`)**
  - **Registro y diagnóstico de sincronización** (historial de archivos sincronizados, tamaño del respaldo y simulación *dry-run* antes de restaurar).
  - **Exportación/importación selectiva de espacios** (empaquetar una sola materia o proyecto con adjuntos y flashcards para compartirlo o archivarlo).
  - **Auto-updater e instaladores con marca** (ver `odd/backlog.md` `B-17`) para completar la experiencia profesional en escritorio.

---

## Top 3 sugerido para arrancar

Por impacto diario en **estudio + trabajo + programación** y encaje sobre lo ya construido:

1. **Pestañas + Vista dividida (Split View)** — incluye abrir un PDF o una segunda nota al lado y multiplica el valor de lo que ya existe.
2. **Vista «Hoy» + Agregador global de tareas + Nota diaria** — convierte v-note en un centro de trabajo y estudio diario real.
3. **Modo Presentación vivo** o **Proyectos multiarchivo + Preview Web** — el primero brilla para estudio y trabajo en general; el segundo refuerza el diferencial de programación.

Cuando decidas qué idea priorizar, puede promoverse a una especificación formal en `docs/specs/019-...`.
