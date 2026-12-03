import { assetUrl, brand, defaultProps, newId, type Block, type ImportPlan, type Inline, type PlanPage } from "@vnote/core";

export type GuideLang = "es" | "en";
/** Captura ya hasheada (SHA-256 del contenido) y sus bytes, lista para guardarse como adjunto. */
export type GuideShot = { hash: string; bytes: Uint8Array };
export type GuideShots = Record<string, GuideShot>;

/** Bloques que la guía debe mostrar funcionando (la prueba comprueba que todos aparecen). */
export const GUIDE_BLOCK_TYPES = ["heading", "paragraph", "bulletListItem", "numberedListItem", "checkListItem", "quote", "callout", "table", "codeBlock", "equation", "mermaid", "mindmap", "timeline", "divider", "toc", "flashcard"] as const;

/** Qué página de la guía cubre cada sección del manual (docs/manual): una prueba exige las 19. */
export const GUIDE_COVERAGE: Record<number, string> = {
  1: "start", 2: "workspaces", 3: "pages", 4: "editor", 5: "search", 6: "links", 7: "databases", 8: "databases", 9: "tasks", 10: "diagrams",
  11: "capture", 12: "importexport", 13: "importexport", 14: "backup", 15: "settings", 16: "desktop", 17: "faq", 18: "style", 19: "style",
};

/** Clave de cada página de la guía, en el mismo orden que las hijas de la raíz (la prueba de cobertura las contrasta). */
export const GUIDE_PAGE_KEYS = ["start", "workspaces", "pages", "editor", "study", "search", "links", "databases", "tasks", "diagrams", "capture", "media", "style", "importexport", "backup", "settings", "desktop", "faq"] as const;

type L = { es: string; en: string };
const text = (t: string, styles: Record<string, true | string> = {}): Inline => ({ type: "text", text: t, styles });
const mk = (type: string, props: Record<string, unknown>, content?: Block["content"]): Block => ({ id: newId(), type, props, content, children: [] });
const base = { textColor: "default", textAlignment: "left", backgroundColor: "default" };

/** Contenido de la guía, en el idioma elegido. Todo el texto vive aquí para que los dos idiomas queden a la par. Con `shots` lleva capturas reales de la app. */
export function buildGuidePlan(lang: GuideLang, shots: GuideShots = {}): ImportPlan {
  const l = (x: L) => x[lang];
  const assets = new Map<string, Uint8Array>();
  const N = brand.name;
  const h = (level: number, s: L) => mk("heading", { level, isToggleable: false, ...base }, [text(l(s))]);
  const p = (s: L) => mk("paragraph", { ...base }, [text(l(s))]);
  const ul = (s: L) => mk("bulletListItem", { ...base }, [text(l(s))]);
  const ol = (s: L) => mk("numberedListItem", { ...base }, [text(l(s))]);
  const todo = (s: L, checked = false) => mk("checkListItem", { checked, ...base }, [text(l(s))]);
  const quote = (s: L) => mk("quote", { textColor: "default", backgroundColor: "default" }, [text(l(s))]);
  const callout = (variant: string, s: L) => mk("callout", { variant }, [text(l(s))]);
  const code = (language: string, source: string) => mk("codeBlock", { language }, [text(source)]);
  const table = (rows: L[][]) => mk("table", { textColor: "default" }, { type: "table", rows: rows.map((r) => r.map((c) => [text(l(c))])) });
  const divider = () => mk("divider", {});
  const both = (s: string): L => ({ es: s, en: s });
  /** Captura real; sin ella (p. ej. en pruebas) simplemente no se pone. */
  const shot = (id: string, caption: L): Block[] => {
    const s = shots[id];
    if (!s) return [];
    assets.set(s.hash, s.bytes);
    return [mk("image", { ...defaultProps("image"), url: assetUrl(s.hash), name: `${id}.png`, caption: l(caption) })];
  };
  const page = (title: L, blocks: Block[], children: PlanPage[] = []): PlanPage => ({ id: newId(), title: l(title), blocks, children });
  const intro = (title: L, lead: L): Block[] => [h(1, title), p(lead)];

  const start = page({ es: "Empieza aquí", en: "Start here" }, [
    h(1, { es: `Bienvenida a ${N}`, en: `Welcome to ${N}` }),
    p({ es: `${N} es una aplicación de notas hecha para estudiar y documentar temas técnicos: bloques, diagramas, fórmulas, código que se ejecuta y tarjetas de repaso, todo en un mismo lugar y guardado en tu equipo.`, en: `${N} is a notes app built for studying and documenting technical topics: blocks, diagrams, formulas, runnable code and review cards in one place, stored on your computer.` }),
    callout("info", { es: "Este espacio es una guía viva: edita, prueba y borra lo que quieras. Tus propios apuntes van en tu otro espacio de trabajo.", en: "This workspace is a living guide: edit, try and delete anything. Your own notes go in your other workspace." }),
    ...shot("02-espacio-vacio", { es: "Un espacio nuevo: barra lateral a la izquierda y la página a la derecha.", en: "A new workspace: sidebar on the left and the page on the right." }),
    h(2, { es: "Cómo recorrerla", en: "How to explore it" }),
    ol({ es: "Abre cada página de la barra lateral, en el orden que prefieras.", en: "Open each page in the sidebar, in any order you like." }),
    ol({ es: "Escribe «/» en una línea vacía para ver todos los bloques.", en: "Type “/” on an empty line to see every block." }),
    ol({ es: "Pulsa Ctrl + K para buscar páginas y ejecutar comandos.", en: "Press Ctrl + K to search pages and run commands." }),
    h(2, { es: "Tu primera tarea", en: "Your first task" }),
    todo({ es: "Marcar esta casilla", en: "Tick this box" }),
    todo({ es: "Crear una página nueva desde la barra lateral", en: "Create a new page from the sidebar" }),
    todo({ es: "Escribir «/» y probar un bloque", en: "Type “/” and try a block" }),
    todo({ es: "Cambiar entre tema claro y oscuro en Ajustes", en: "Switch between light and dark theme in Settings" }),
    divider(),
    p({ es: "Contenido de esta guía:", en: "In this guide:" }),
    mk("toc", {}),
  ]);

  const workspaces = page({ es: "Espacios de trabajo", en: "Workspaces" }, [
    ...intro({ es: "Espacios de trabajo", en: "Workspaces" }, { es: "Un espacio de trabajo es un cuaderno independiente: tiene sus propias páginas, adjuntos, papelera y respaldo. La búsqueda y los enlaces nunca cruzan de un espacio a otro.", en: "A workspace is an independent notebook: its own pages, attachments, trash and backup. Search and links never cross between workspaces." }),
    ...shot("01-espacios", { es: "Pantalla de espacios de trabajo.", en: "The workspaces screen." }),
    table([[{ es: "Acción", en: "Action" }, { es: "Cómo", en: "How" }], [{ es: "Crear", en: "Create" }, { es: "Escribe el nombre y pulsa «Crear espacio».", en: "Type a name and press “Create workspace”." }], [{ es: "Cambiar", en: "Switch" }, { es: "Con el selector de espacios, arriba a la izquierda.", en: "With the workspace switcher, top left." }], [{ es: "Renombrar o eliminar", en: "Rename or delete" }, { es: "En «Gestionar espacios». Eliminar pide escribir el nombre exacto.", en: "In “Manage workspaces”. Deleting asks you to type the exact name." }], [{ es: "Predeterminado", en: "Default" }, { es: "Recibe la captura rápida.", en: "Receives quick capture." }]]),
    callout("warning", { es: "Si abres el mismo espacio en dos ventanas, solo una puede editar; la otra queda en solo lectura.", en: "If you open the same workspace in two windows, only one can edit; the other becomes read-only." }),
  ]);

  const pages = page({ es: "Páginas y barra lateral", en: "Pages and sidebar" }, [
    ...intro({ es: "Páginas y barra lateral", en: "Pages and sidebar" }, { es: "Las páginas forman un árbol sin límite de profundidad. Arrastra una página para moverla con todas sus hijas.", en: "Pages form a tree of any depth. Drag a page to move it along with its children." }),
    ...shot("03-menu-barra", { es: "El menú de bloques y la barra lateral.", en: "The block menu and the sidebar." }),
    h(2, { es: "La cabecera de cada página", en: "Each page's header" }),
    ul({ es: "Título editable, ícono y portada.", en: "Editable title, icon and cover." }),
    ul({ es: "Favorita: aparece en la sección «Favoritos».", en: "Favorite: shows in the “Favorites” section." }),
    ul({ es: "Duplicar (con o sin hijas), exportar y eliminar.", en: "Duplicate (with or without children), export and delete." }),
    ul({ es: "Las migas de pan muestran la ruta; pulsa una para subir.", en: "Breadcrumbs show the path; press one to go up." }),
    h(2, { es: "Papelera", en: "Trash" }),
    p({ es: "Eliminar nunca borra de inmediato: la página va a la papelera 30 días. Desde ahí puedes restaurarla, eliminarla definitivamente o vaciar la papelera.", en: "Deleting never erases right away: the page goes to the trash for 30 days. From there you can restore it, delete it for good or empty the trash." }),
    ...shot("10-papelera", { es: "La papelera con los días que le quedan a cada elemento.", en: "The trash with the days each item has left." }),
  ]);

  const editor = page({ es: "El editor de bloques", en: "The block editor" }, [
    ...intro({ es: "El editor de bloques", en: "The block editor" }, { es: "Cada párrafo es un bloque. Todo se guarda solo, y puedes deshacer y rehacer con Ctrl+Z y Ctrl+Shift+Z. Arrastra los bloques por el asa de la izquierda.", en: "Every paragraph is a block. Everything saves itself, and you can undo and redo with Ctrl+Z and Ctrl+Shift+Z. Drag blocks by the handle on the left." }),
    ...shot("04-pagina-editor", { es: "Una página con distintos bloques.", en: "A page with different blocks." }),
    h(2, { es: "Atajos de Markdown", en: "Markdown shortcuts" }),
    table([[{ es: "Escribes", en: "You type" }, { es: "Obtienes", en: "You get" }], [both("# ## ###"), { es: "Encabezado 1, 2 o 3", en: "Heading 1, 2 or 3" }], [both("-"), { es: "Lista con viñetas", en: "Bulleted list" }], [both("1."), { es: "Lista numerada", en: "Numbered list" }], [both("[]"), { es: "Lista de tareas", en: "To-do list" }], [both(">"), { es: "Cita", en: "Quote" }]]),
    ul({ es: "Una viñeta", en: "A bullet" }), ol({ es: "Un paso numerado", en: "A numbered step" }), todo({ es: "Una tarea pendiente", en: "A pending task" }), todo({ es: "Una tarea terminada", en: "A finished task" }, true),
    quote({ es: "Una idea que vale la pena recordar.", en: "An idea worth remembering." }),
    h(2, { es: "Avisos", en: "Callouts" }),
    callout("info", { es: "Información: datos útiles.", en: "Info: helpful facts." }), callout("success", { es: "Éxito: algo salió bien.", en: "Success: something went well." }), callout("warning", { es: "Advertencia: un riesgo.", en: "Warning: a risk." }), callout("danger", { es: "Peligro: algo grave.", en: "Danger: something serious." }),
    ...shot("texto/aviso.light", { es: "Un aviso destacado.", en: "A callout." }),
    h(2, { es: "Tablas", en: "Tables" }),
    table([[{ es: "Concepto", en: "Concept" }, { es: "Definición", en: "Definition" }], [{ es: "Pila", en: "Stack" }, { es: "Estructura LIFO", en: "LIFO structure" }], [{ es: "Cola", en: "Queue" }, { es: "Estructura FIFO", en: "FIFO structure" }]]),
    h(2, { es: "Formato y otros bloques", en: "Formatting and other blocks" }),
    p({ es: "Selecciona texto para la barra de formato: negrita, cursiva, subrayado con estilo, tachado, código, enlace, color y resaltado. Desde «/» también hay desplegables, tarjetas de enlace web, imágenes, archivos, divisores e índice. Lo que pegas desde otras fuentes se limpia: nunca se ejecuta.", en: "Select text for the formatting bar: bold, italic, styled underline, strikethrough, code, link, color and highlight. From “/” you also get toggles, web link cards, images, files, dividers and a table of contents. Whatever you paste from elsewhere is cleaned: it never runs." }),
  ]);

  const run = (language: string, label: L, source: string): Block[] => [h(3, label), code(language, source)];
  const study = page({ es: "Estudio y código", en: "Study and code" }, [
    ...intro({ es: "Estudio y código", en: "Study and code" }, { es: "Herramientas pensadas para aprender: fórmulas, diagramas, código que se ejecuta dentro de la página y tarjetas de repaso.", en: "Tools built for learning: formulas, diagrams, code that runs inside the page and review cards." }),
    h(2, { es: "Ecuaciones", en: "Equations" }),
    p({ es: "Escribe «/ecuación» y teclea LaTeX. Se compone sin conexión.", en: "Type “/equation” and enter LaTeX. It is typeset offline." }),
    mk("equation", { formula: "T(n) = 2\\,T\\left(\\frac{n}{2}\\right) + O(n) = O(n \\log n)" }),
    p({ es: "También en línea dentro del texto, con $…$.", en: "Also inline within text, with $…$." }),
    h(2, { es: "Diagramas por texto", en: "Diagrams from text" }),
    mk("mermaid", { code: "graph TD\n  A[Inicio] --> B{¿Entendido?}\n  B -- Sí --> C[Siguiente tema]\n  B -- No --> D[Repasar]\n  D --> B" }),
    ...shot("estudio/diagrama-texto.light", { es: "Un diagrama Mermaid dibujado desde su texto.", en: "A Mermaid diagram drawn from its text." }),
    h(2, { es: "Código que se ejecuta", en: "Code that runs" }),
    p({ es: "Elige el lenguaje del bloque y pulsa «Ejecutar»: la salida aparece debajo, con tiempo máximo y botón para detener. Cada ejecución parte de cero.", en: "Pick the block's language and press “Run”: the output appears below, with a time limit and a stop button. Every run starts fresh." }),
    table([[{ es: "Lenguaje", en: "Language" }, { es: "Qué hace «Ejecutar»", en: "What “Run” does" }, { es: "Dónde", en: "Where" }],
      [both("JavaScript, TypeScript"), { es: "Ejecuta el programa", en: "Runs the program" }, { es: "Siempre (aislado)", en: "Always (sandboxed)" }],
      [both("Python"), { es: "Ejecuta el programa", en: "Runs the program" }, { es: "Siempre (aislado)", en: "Always (sandboxed)" }],
      [both("SQL"), { es: "Ejecuta sobre una base SQLite nueva", en: "Runs on a fresh SQLite database" }, { es: "Siempre", en: "Always" }],
      [both("JSON, YAML, XML"), { es: "Valida y muestra el resultado", en: "Validates and shows the result" }, { es: "Siempre", en: "Always" }],
      [both("HTML, Markdown"), { es: "Vista previa aislada", en: "Isolated preview" }, { es: "Siempre", en: "Always" }],
      [both("CSS"), { es: "Lista sus reglas", en: "Lists its rules" }, { es: "Siempre", en: "Always" }],
      [both("Bash, Rust, Go, Java, C++, PHP"), { es: "Ejecuta con las herramientas instaladas en tu equipo", en: "Runs with the tools installed on your computer" }, { es: "Solo escritorio", en: "Desktop only" }]]),
    callout("info", { es: "En escritorio, si falta una herramienta (por ejemplo «go»), el bloque dice cuál instalar.", en: "On desktop, if a tool is missing (for example “go”), the block tells you which one to install." }),
    ...run("javascript", { es: "JavaScript", en: "JavaScript" }, "const cuadrados = [1, 2, 3].map((n) => n * n);\nconsole.log(cuadrados);"),
    ...run("typescript", { es: "TypeScript", en: "TypeScript" }, "interface Punto { x: number; y: number }\nconst d = (p: Punto): number => Math.hypot(p.x, p.y);\nconsole.log(d({ x: 3, y: 4 }));"),
    ...run("python", { es: "Python", en: "Python" }, "def suma(a, b):\n    return a + b\n\nprint(suma(2, 3))"),
    ...run("sql", { es: "SQL", en: "SQL" }, "CREATE TABLE notas(id INTEGER, titulo TEXT);\nINSERT INTO notas VALUES (1, 'Pilas'), (2, 'Colas');\nSELECT * FROM notas;"),
    ...run("json", { es: "JSON", en: "JSON" }, '{"curso": "Estructuras", "temas": ["pilas", "colas"]}'),
    ...run("markdown", { es: "Markdown", en: "Markdown" }, "# Título\n\n- uno\n- dos\n\n**negrita** y *cursiva*"),
    ...run("bash", { es: "Bash (escritorio)", en: "Bash (desktop)" }, 'for i in 1 2 3; do echo "paso $i"; done'),
    ...run("rust", { es: "Rust (escritorio)", en: "Rust (desktop)" }, 'fn main() {\n    println!("{}", 6 * 7);\n}'),
    ...shot("estudio/ecuacion.light", { es: "Una ecuación compuesta con KaTeX.", en: "An equation typeset with KaTeX." }),
    h(2, { es: "Tarjetas de repaso y plantillas", en: "Review cards and templates" }),
    p({ es: "Una tarjeta tiene pregunta y respuesta. La vista Repaso las programa con repetición espaciada y muestra tu racha y tus estadísticas. Desde «/» inserta plantillas: apuntes de clase, algoritmo y comparativa de estructuras.", en: "A card has a question and an answer. The Review view schedules them with spaced repetition and shows your streak and stats. From “/” insert templates: class notes, algorithm and data-structure comparison." }),
    mk("flashcard", {}),
  ]);

  const search = page({ es: "Buscar y paleta de comandos", en: "Search and command palette" }, [
    ...intro({ es: "Buscar y paleta de comandos", en: "Search and command palette" }, { es: "Pulsa Ctrl+K (o Ctrl+Shift+F para buscar). Sin texto muestra tus páginas recientes; al escribir busca en vivo por título y contenido, incluido el texto de tus PDF adjuntos.", en: "Press Ctrl+K (or Ctrl+Shift+F to search). With no text it shows your recent pages; as you type it searches live by title and content, including the text of your attached PDFs." }),
    ...shot("05-paleta-recientes", { es: "La paleta con páginas recientes.", en: "The palette with recent pages." }),
    ...shot("06-paleta-busqueda", { es: "Búsqueda en vivo.", en: "Live search." }),
    ul({ es: "Navega con las flechas y Enter.", en: "Navigate with the arrows and Enter." }),
    ul({ es: "Filtra por etiqueta, tipo de página o fecha de modificación, e incluye la papelera si quieres.", en: "Filter by tag, page type or modification date, and include the trash if you want." }),
    ul({ es: "También ejecuta acciones: crear página, cambiar tema, abrir ajustes…", en: "It also runs actions: create a page, switch theme, open settings…" }),
  ]);

  const links = page({ es: "Enlaces y grafo", en: "Links and graph" }, [
    ...intro({ es: "Enlaces entre páginas y grafo", en: "Links between pages and graph" }, { es: "Escribe «@» o «[[» y el nombre de una página para mencionarla. Cada página muestra al pie sus retroenlaces: quién la menciona.", en: "Type “@” or “[[” and a page's name to mention it. Each page shows its backlinks at the bottom: who mentions it." }),
    ul({ es: "Si la página enlazada se elimina, el enlace se ve como roto y puedes restaurarla.", en: "If the linked page is deleted, the link shows as broken and you can restore it." }),
    ul({ es: "Las etiquetas agrupan páginas de cualquier parte del árbol.", en: "Tags group pages from anywhere in the tree." }),
    ...shot("11-grafo", { es: "El grafo dibuja tus páginas y cómo se enlazan.", en: "The graph draws your pages and how they link." }),
  ]);

  const databases = page({ es: "Bases de datos y tableros", en: "Databases and boards" }, [
    ...intro({ es: "Bases de datos y tableros", en: "Databases and boards" }, { es: "Una base de datos es una colección de filas (cada una es una página completa) con propiedades. Créala con «Nueva base de datos» o insértala en una nota con el bloque de vista.", en: "A database is a collection of rows (each a full page) with properties. Create one with “New database” or insert it in a note with the view block." }),
    ...shot("07-base-de-datos", { es: "Una base de datos en vista de tabla.", en: "A database in table view." }),
    ul({ es: "Propiedades: texto, número, selección, fecha, casilla, enlace, archivos, estado, relación, rollup y fórmula.", en: "Properties: text, number, select, date, checkbox, link, files, status, relation, rollup and formula." }),
    ul({ es: "Vistas guardadas: tabla, lista, galería, calendario y línea de tiempo.", en: "Saved views: table, list, gallery, calendar and timeline." }),
    ul({ es: "Las fórmulas calculan por fila, por ejemplo prop(\"Costo\") * prop(\"Cantidad\").", en: "Formulas compute per row, for example prop(\"Cost\") * prop(\"Quantity\")." }),
    h(2, { es: "Tableros kanban", en: "Kanban boards" }),
    p({ es: "«Nuevo tablero» crea columnas Por hacer, En curso y Hecho. Arrastra las tarjetas entre columnas; cada tarjeta es una página completa.", en: "“New board” creates To do, In progress and Done columns. Drag cards between columns; each card is a full page." }),
    ...shot("08-tablero-kanban", { es: "Un tablero kanban.", en: "A kanban board." }),
  ]);

  const tasks = page({ es: "Tareas y recordatorios", en: "Tasks and reminders" }, [
    ...intro({ es: "Tareas, recordatorios y agenda", en: "Tasks, reminders and agenda" }, { es: "Una tarea es una casilla con fecha límite, recordatorio y repetición. Créala con el bloque «Tarea con fecha».", en: "A task is a checkbox with a due date, reminder and recurrence. Create one with the “Dated task” block." }),
    ul({ es: "Repetición: cada día, semana, mes o año; completar una tarea recurrente programa la siguiente.", en: "Recurrence: daily, weekly, monthly or yearly; completing a recurring task schedules the next." }),
    ul({ es: "«Recordatorios» resume lo vencido y lo de hoy de todos los espacios: abrir, marcar hecho o posponer.", en: "“Reminders” summarizes what is overdue and due today across all workspaces: open, mark done or snooze." }),
    ul({ es: "Si hay muchos avisos a la vez, se agrupan en una sola notificación.", en: "If many alerts fire at once, they are grouped into a single notification." }),
    ...shot("13-recordatorios", { es: "Recordatorios y agenda.", en: "Reminders and agenda." }),
  ]);

  const diagrams = page({ es: "Diagramas y organizadores", en: "Diagrams and organizers" }, [
    ...intro({ es: "Diagramas y organizadores gráficos", en: "Diagrams and graphic organizers" }, { es: "Desde «/» inserta lienzos visuales: diagrama de flujo, mapa mental, organigrama, línea de tiempo y matriz.", en: "From “/” insert visual canvases: flowchart, mind map, org chart, timeline and matrix." }),
    ...shot("17-diagrama-estilo", { es: "Diagrama de flujo con una forma seleccionada: puntos de unión y panel de estilo.", en: "Flowchart with a shape selected: connection points and style panel." }),
    ul({ es: "Conecta formas desde sus 8 puntos de unión; el trazado puede ser recto, a 90°, redondeado o curvo.", en: "Connect shapes from their 8 connection points; routing can be straight, 90°, rounded or curved." }),
    ul({ es: "Colores, contornos y estilo predeterminado por espacio; copiar y pegar formas con sus conectores.", en: "Colors, outlines and a per-workspace default style; copy and paste shapes with their connectors." }),
    ul({ es: "Vista ampliada, cuadrícula y alto ajustable.", en: "Expanded view, grid and adjustable height." }),
    ...shot("18-diagrama-conector", { es: "Un conector seleccionado: asas de los extremos y panel de trazado.", en: "A selected connector: endpoint handles and routing panel." }),
    h(2, { es: "Mapa mental y línea de tiempo", en: "Mind map and timeline" }),
    mk("mindmap", { data: "" }),
    mk("timeline", { data: "" }),
  ]);

  const capture = page({ es: "Captura rápida y recortador", en: "Quick capture and clipper" }, [
    ...intro({ es: "Captura rápida y recortador web", en: "Quick capture and web clipper" }, { es: "Anota una idea al instante sin abrir el espacio: se guarda en la Bandeja de entrada del espacio predeterminado, y después la mueves a su sitio.", en: "Jot an idea down instantly without opening the workspace: it goes to the Inbox of the default workspace, and you move it to its place later." }),
    ul({ es: "Dentro de la app: «Captura rápida» en la barra lateral o Ctrl+Shift+Espacio.", en: "Inside the app: “Quick capture” in the sidebar or Ctrl+Shift+Space." }),
    ul({ es: "En escritorio hay un atajo global, desde cualquier programa (se configura en Ajustes).", en: "On desktop there is a global shortcut, from any program (set in Settings)." }),
    ul({ es: "El recortador web es un marcador que copia un fragmento de cualquier sitio como Markdown, listo para pegar en la captura.", en: "The web clipper is a bookmarklet that copies a snippet from any site as Markdown, ready to paste into capture." }),
  ]);

  const media = page({ es: "Medios y adjuntos", en: "Media and attachments" }, [
    ...intro({ es: "Imágenes, galerías y adjuntos", en: "Images, galleries and attachments" }, { es: "Arrastra, pega o inserta imágenes y archivos desde «/». Se guardan por contenido: el mismo archivo no se duplica.", en: "Drag, paste or insert images and files from “/”. They are stored by content: the same file is never duplicated." }),
    ul({ es: "Con «/galería» muestra imágenes en mosaico, columnas o carrusel.", en: "With “/gallery” show images as a mosaic, columns or a carousel." }),
    ul({ es: "PDF: se ven dentro de la página, se busca en su texto y se les dejan notas.", en: "PDFs: view them inside the page, search their text and leave notes on them." }),
    ul({ es: "Las exportaciones incluyen las imágenes incrustadas.", en: "Exports include embedded images." }),
  ]);

  const style = page({ es: "Estilo de página y temas", en: "Page style and themes" }, [
    ...intro({ es: "Estilo de página y temas de color", en: "Page style and color themes" }, { es: "Cada página puede tener su propia apariencia: portada, ícono, título sobre la portada, descripción y opciones. Todo se puede deshacer y no altera las demás páginas.", en: "Each page can have its own look: cover, icon, title over the cover, description and options. Everything can be undone and doesn't affect other pages." }),
    ul({ es: "Portada: sube una imagen, elige un color, un degradado o una foto de Unsplash (si lo activas).", en: "Cover: upload an image, pick a color, a gradient or an Unsplash photo (if you enable it)." }),
    ul({ es: "Tres alturas de portada, reposicionado, oscurecido y esquinas.", en: "Three cover heights, repositioning, dimming and corners." }),
    ul({ es: "Ícono sobre el borde de la portada, con 66 colores de fondo.", en: "Icon on the cover's edge, with 66 background colors." }),
    ul({ es: "Ancho completo, tamaño del texto e índice de la página desde «Opciones de la página».", en: "Full width, text size and page table of contents from “Page options”." }),
    h(2, { es: "Temas de color", en: "Color themes" }),
    p({ es: "En Ajustes elige tema claro, oscuro, seguir al sistema o uno de los diez temas de color.", en: "In Settings pick light, dark, follow the system or one of ten color themes." }),
  ]);

  const importexport = page({ es: "Importar y exportar", en: "Import and export" }, [
    ...intro({ es: "Importar y exportar", en: "Import and export" }, { es: "Importar trae notas de otras herramientas sin modificar nada de lo que ya tienes: todo entra en una página contenedora nueva.", en: "Importing brings notes from other tools without changing anything you already have: everything lands in a new container page." }),
    ...shot("12-importar", { es: "La vista Importar.", en: "The Import view." }),
    ul({ es: "Orígenes: carpeta de Markdown, bóveda de Obsidian (los [[enlaces]] pasan a menciones) y exportación de Notion.", en: "Sources: Markdown folder, Obsidian vault ([[links]] become mentions) and a Notion export." }),
    ul({ es: "Tiene progreso y se puede cancelar sin dejar nada a medias; al terminar ves un informe.", en: "It shows progress and can be cancelled without leaving anything half-done; when finished you see a report." }),
    h(2, { es: "Exportar a HTML y PDF", en: "Export to HTML and PDF" }),
    p({ es: "En la cabecera de la página, «Exportar». HTML es un solo archivo autocontenido; PDF abre el diálogo de impresión del sistema. Puedes incluir las páginas hijas y elegir el aspecto.", en: "In the page header, “Export”. HTML is a single self-contained file; PDF opens the system print dialog. You can include child pages and choose the look." }),
    ...shot("09-exportar", { es: "El diálogo de exportar.", en: "The export dialog." }),
  ]);

  const backup = page({ es: "Respaldo y restauración", en: "Backup and restore" }, [
    ...intro({ es: "Respaldo y restauración", en: "Backup and restore" }, { es: "Tus datos viven en tu equipo; el respaldo es lo único que sale de él, y solo hacia el destino que tú elijas: carpeta local, Google Drive, Dropbox o GitHub.", en: "Your data lives on your computer; backup is the only thing that leaves it, and only to the destination you choose: local folder, Google Drive, Dropbox or GitHub." }),
    ...shot("14-respaldo", { es: "El panel de respaldo.", en: "The backup panel." }),
    ul({ es: "Respaldo unificado: todos tus espacios en un solo destino, con un manifiesto que evita reescribir lo que no cambió.", en: "Unified backup: all your workspaces in a single destination, with a manifest that avoids rewriting what didn't change." }),
    ul({ es: "Modo continuo en segundo plano y botón «Respaldar ahora».", en: "Continuous mode in the background and a “Back up now” button." }),
    ul({ es: "Las credenciales viven solo en el llavero del sistema, nunca en archivos ni registros.", en: "Credentials live only in the system keychain, never in files or logs." }),
    ...shot("16-restaurar", { es: "Restaurar desde un respaldo.", en: "Restore from a backup." }),
    ul({ es: "Restaurar como espacio nuevo, o reemplazar uno (te muestra qué cambia y pide confirmación). «Restaurar todo» recupera todos los espacios.", en: "Restore as a new workspace, or replace one (it shows what changes and asks for confirmation). “Restore all” recovers every workspace." }),
  ]);

  const settings = page({ es: "Ajustes y atajos", en: "Settings and shortcuts" }, [
    ...intro({ es: "Ajustes: tema, idioma y atajos", en: "Settings: theme, language and shortcuts" }, { es: "Tema, idioma (español o inglés), atajos reasignables, Unsplash opcional y más.", en: "Theme, language (Spanish or English), reassignable shortcuts, optional Unsplash and more." }),
    ...shot("15-ajustes", { es: "Ajustes.", en: "Settings." }),
    table([[{ es: "Acción", en: "Action" }, { es: "Atajo", en: "Shortcut" }], [{ es: "Paleta de comandos", en: "Command palette" }, both("Ctrl+K")], [{ es: "Buscar", en: "Search" }, both("Ctrl+Shift+F")], [{ es: "Crear página", en: "Create page" }, both("Ctrl+Alt+N")], [{ es: "Captura rápida", en: "Quick capture" }, both("Ctrl+Shift+Space")], [{ es: "Cambiar tema", en: "Switch theme" }, both("Ctrl+Alt+T")], [{ es: "Barra lateral", en: "Sidebar" }, both("Ctrl+\\")], [{ es: "Zoom de la página", en: "Page zoom" }, { es: "Ctrl + rueda del ratón", en: "Ctrl + mouse wheel" }]]),
    p({ es: "En macOS, Ctrl se corresponde con ⌘. Todo se puede usar con el teclado.", en: "On macOS, Ctrl maps to ⌘. Everything can be used with the keyboard." }),
  ]);

  const desktop = page({ es: "Versión de escritorio", en: "Desktop version" }, [
    ...intro({ es: "Versión de escritorio", en: "Desktop version" }, { es: "Además de todo lo anterior, la app de escritorio:", en: "On top of everything above, the desktop app:" }),
    ul({ es: "Guarda los datos en la carpeta estándar de tu sistema y te deja elegir dónde va cada espacio.", en: "Stores data in your system's standard folder and lets you choose where each workspace goes." }),
    ul({ es: "Al cerrar la ventana se oculta en la bandeja y sigue avisando recordatorios y haciendo respaldos.", en: "Closing the window hides it in the tray and keeps firing reminders and making backups." }),
    ul({ es: "Solo permite una instancia: abrirla de nuevo enfoca la existente.", en: "Allows a single instance: opening it again focuses the existing one." }),
    ul({ es: "Ejecuta Bash, Rust, Go, Java, C++ y PHP con las herramientas de tu equipo.", en: "Runs Bash, Rust, Go, Java, C++ and PHP with your computer's tools." }),
    ul({ es: "Atajo global de captura rápida desde cualquier programa.", en: "Global quick-capture shortcut from any program." }),
    p({ es: "La versión web se puede instalar como PWA y arranca sin conexión. Web y escritorio no comparten datos: usa respaldo y restauración para pasar contenido.", en: "The web version can be installed as a PWA and starts offline. Web and desktop don't share data: use backup and restore to move content." }),
  ]);

  const faq = page({ es: "Preguntas frecuentes", en: "FAQ" }, [
    h(1, { es: "Preguntas frecuentes", en: "FAQ" }),
    h(3, { es: "¿Dónde están mis datos?", en: "Where is my data?" }),
    p({ es: "En una base SQLite local por espacio. Nada sale de tu equipo salvo los respaldos que configures.", en: "In a local SQLite database per workspace. Nothing leaves your computer except the backups you set up." }),
    h(3, { es: "Eliminé una página por error.", en: "I deleted a page by mistake." }),
    p({ es: "Está en la papelera 30 días: restáurala desde ahí.", en: "It's in the trash for 30 days: restore it from there." }),
    h(3, { es: "¿Se pierde algo si se va la luz?", en: "Do I lose anything if the power goes out?" }),
    p({ es: "No se corrompen las páginas; como máximo se pierde el último cambio en curso.", en: "Pages don't get corrupted; at most the last change in progress is lost." }),
    h(3, { es: "¿Puedo usarlo en dos equipos?", en: "Can I use it on two computers?" }),
    p({ es: "No hay sincronización: haz un respaldo en uno y restáuralo en el otro.", en: "There is no sync: back up on one and restore on the other." }),
  ]);

  const root: PlanPage = page({ es: "Guía", en: "Guide" }, [], [start, workspaces, pages, editor, study, search, links, databases, tasks, diagrams, capture, media, style, importexport, backup, settings, desktop, faq]);
  const count = (x: PlanPage): number => 1 + x.children.reduce((n, c) => n + count(c), 0);
  return { root, assets, report: { source: "markdown", imported: [], approximated: [], omitted: [], brokenLinks: [] }, pageCount: count(root) };
}
