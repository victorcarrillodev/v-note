import { brand, newId } from "@vnote/shared";
import { assetUrl, defaultProps, type Block, type Inline } from "@vnote/modules/content";
import { sampleSpec, serializeSpec } from "@vnote/modules/charts";
import { type ImportPlan, type PlanPage } from "@vnote/modules/import";

export type GuideLang = "es" | "en";
/** Captura ya hasheada (SHA-256 del contenido) y sus bytes, lista para guardarse como adjunto. */
export type GuideShot = { hash: string; bytes: Uint8Array };
export type GuideShots = Record<string, GuideShot>;

/** Bloques que la guía debe mostrar funcionando (la prueba comprueba que todos aparecen). */
export const GUIDE_BLOCK_TYPES = ["heading", "paragraph", "bulletListItem", "numberedListItem", "checkListItem", "quote", "callout", "table", "codeBlock", "equation", "mermaid", "mindmap", "timeline", "divider", "toc", "flashcard", "task", "linkCard", "gallery", "diagram", "orgchart", "matrix"] as const;

/** Qué página de la guía cubre cada sección del manual (docs/manual): una prueba exige las 19. */
export const GUIDE_COVERAGE: Record<number, string> = {
  1: "start", 2: "workspaces", 3: "pages", 4: "editor", 5: "search", 6: "links", 7: "databases", 8: "databases", 9: "tasks", 10: "diagrams",
  11: "capture", 12: "importexport", 13: "importexport", 14: "backup", 15: "settings", 16: "desktop", 17: "faq", 18: "style", 19: "style",
};

/** Clave de cada página de la guía, en el mismo orden que las hijas de la raíz (la prueba de cobertura las contrasta). */
export const GUIDE_PAGE_KEYS = ["start", "workspaces", "pages", "editor", "components", "study", "search", "links", "databases", "tasks", "diagrams", "capture", "media", "style", "importexport", "backup", "settings", "settingsmap", "recipes", "customize", "desktop", "faq"] as const;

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
  const t = (es: string, en: string): L => ({ es, en });
  /** Sección de una página: encabezado de nivel 2 y sus bloques. */
  const sec = (title: L, ...bs: Block[]): Block[] => [h(2, title), ...bs];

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
    ...sec(t("Los tres conceptos que necesitas", "The three concepts you need"),
      p(t("Un espacio de trabajo es un cuaderno completo e independiente. Dentro de él viven las páginas, que se organizan como un árbol: una página puede tener hijas, y estas a su vez otras. Cada página está hecha de bloques: párrafos, listas, tablas, código, ecuaciones, diagramas y mucho más.", "A workspace is a complete, independent notebook. Inside it live pages, organized as a tree: a page can have children, and those can have their own. Each page is made of blocks: paragraphs, lists, tables, code, equations, diagrams and much more.")),
      p(t("Con esos tres niveles (espacio, página, bloque) puedes representar desde una libreta de clase hasta la documentación completa de un proyecto.", "With those three levels (workspace, page, block) you can represent anything from a class notebook to the full documentation of a project."))),
    ...sec(t("Tus primeros cinco minutos", "Your first five minutes"),
      ol(t("Abre la página «El editor de bloques» y escribe algo debajo del último párrafo.", "Open the “The block editor” page and type something below the last paragraph.")),
      ol(t("Escribe «/» en una línea vacía y elige «Ecuación» o «Código» para ver un bloque especial.", "Type “/” on an empty line and choose “Equation” or “Code” to see a special block.")),
      ol(t("Pulsa Ctrl+K, escribe «respaldo» y abre la página que te explica cómo proteger tus datos.", "Press Ctrl+K, type “backup” and open the page that explains how to protect your data.")),
      p(t("No hay nada que puedas romper: esta guía es tuya y la puedes editar, copiar o borrar sin afectar el resto de tus espacios.", "There is nothing you can break: this guide is yours and you can edit, copy or delete it without affecting the rest of your workspaces."))),
    ...sec(t("Cómo funcionan las bases de datos", "How databases work"),
      p(t("Una base de datos es una tabla en la que cada fila es una página completa y cada columna es una propiedad. Se crea con «Nueva base de datos» en la barra lateral. «Nuevo tablero» crea la misma estructura, ya preparada como columnas Por hacer, En curso y Hecho.", "A database is a table where each row is a full page and each column is a property. Create one with “New database” in the sidebar. “New board” creates the same structure, already set up as To do, In progress and Done columns.")),
      ol(t("Añade filas con el botón de nueva fila y escribe su nombre. La flecha ↗ abre la fila como página para escribir dentro.", "Add rows with the new row button and type a name. The ↗ arrow opens the row as a page so you can write inside.")),
      ol(t("Añade columnas con «+»: ponles nombre y elige el tipo. El menú «⋯» de cada columna permite renombrarla, editar sus opciones o su fórmula, moverla y borrarla (pide confirmación).", "Add columns with “+”: name them and choose a type. Each column’s “⋯” menu renames it, edits its options or formula, moves it and deletes it (after confirming).")),
      ol(t("Crea vistas (tabla, lista, galería, tablero, calendario o línea de tiempo). Todas muestran los mismos datos, cada una con su propio filtro y orden.", "Create views (table, list, gallery, board, calendar or timeline). They all show the same data, each with its own filter and sort."))),
    table([
      [t("Tipo", "Type"), t("De dónde sale el valor", "Where the value comes from")],
      [t("Texto, número, enlace, correo, teléfono", "Text, number, link, email, phone"), t("Lo escribes; se valida el formato.", "You type it; the format is checked.")],
      [t("Fecha", "Date"), t("La eliges. En «⋯» puedes usarla como tarea, con recordatorio y repetición.", "You pick it. From “⋯” you can use it as a task, with reminder and repeat.")],
      [t("Casilla", "Checkbox"), t("La marcas o desmarcas.", "You tick or untick it.")],
      [t("Estado", "Status"), t("Empieza con Por hacer, En curso y Hecho. Añade, renombra o colorea opciones en «⋯» o como columnas de un tablero.", "Starts with To do, In progress and Done. Add, rename or color options from “⋯” or as board columns.")],
      [t("Selección (una) y selección múltiple (varias)", "Select (one) and multi-select (several)"), t("De las opciones que tú creas en esa columna: «⋯» → «Nueva opción» → Enter. También se pueden crear desde la celda. No se comparten entre columnas ni entre bases.", "From the options you create in that column: “⋯” → “New option” → Enter. You can also create them from the cell. They are not shared between columns or databases.")],
      [t("Fórmula", "Formula"), t("Se calcula sola con otras columnas de la misma fila, por ejemplo prop(\"Costo\") * prop(\"Cantidad\").", "Computed from other columns of the same row, for example prop(\"Cost\") * prop(\"Quantity\").")],
      [t("Fecha de creación y de última edición", "Created and last edited time"), t("Las pone la app.", "Set by the app.")],
      [t("Archivos", "Files"), t("Los adjuntas con «+» en la celda y los quitas con la ×.", "Attach them with “+” in the cell and remove them with ×.")],
      [t("Relación", "Relation"), t("De las filas de otra base de datos (o de la misma).", "From the rows of another database (or the same one).")],
      [t("Rollup", "Rollup"), t("Se calcula con las filas relacionadas: contar, sumar, promediar, mínimo o máximo.", "Computed from related rows: count, sum, average, minimum or maximum.")],
    ]),
    h(3, t("Ejemplo: relacionar ejercicios con materias", "Example: relate exercises to subjects")),
    ol(t("Crea dos bases: «Materias» (una fila por materia) y «Ejercicios».", "Create two databases: “Subjects” (one row per subject) and “Exercises”.")),
    ol(t("En «Ejercicios» añade una columna de tipo «Relación», elige «Materias» como base relacionada y pon el nombre que tendrá la columna pareja allí, por ejemplo «Ejercicios».", "In “Exercises” add a “Relation” column, choose “Subjects” as the related database and name the paired column there, for example “Exercises”.")),
    ol(t("Haz clic en la celda y marca la materia. El vínculo aparece solo en las dos bases.", "Click the cell and tick the subject. The link shows up in both databases.")),
    ol(t("En «Materias» añade un «Rollup» sobre esa relación: «Contar» dice cuántos ejercicios tiene cada una; «Promedio» sobre una columna numérica da su calificación media.", "In “Subjects” add a “Rollup” over that relation: “Count” tells how many exercises each has; “Average” over a number column gives its mean grade.")),
    divider(),
    p({ es: "Contenido de esta guía:", en: "In this guide:" }),
    mk("toc", {}),
  ]);

  const workspaces = page({ es: "Espacios de trabajo", en: "Workspaces" }, [
    ...intro({ es: "Espacios de trabajo", en: "Workspaces" }, { es: "Un espacio de trabajo es un cuaderno independiente: tiene sus propias páginas, adjuntos, papelera y respaldo. La búsqueda y los enlaces nunca cruzan de un espacio a otro.", en: "A workspace is an independent notebook: its own pages, attachments, trash and backup. Search and links never cross between workspaces." }),
    ...shot("01-espacios", { es: "Pantalla de espacios de trabajo.", en: "The workspaces screen." }),
    table([[{ es: "Acción", en: "Action" }, { es: "Cómo", en: "How" }], [{ es: "Crear", en: "Create" }, { es: "Escribe el nombre y pulsa «Crear espacio».", en: "Type a name and press “Create workspace”." }], [{ es: "Cambiar", en: "Switch" }, { es: "Con el selector de espacios, arriba a la izquierda.", en: "With the workspace switcher, top left." }], [{ es: "Renombrar o eliminar", en: "Rename or delete" }, { es: "En «Gestionar espacios». Eliminar pide escribir el nombre exacto.", en: "In “Manage workspaces”. Deleting asks you to type the exact name." }], [{ es: "Predeterminado", en: "Default" }, { es: "Recibe la captura rápida.", en: "Receives quick capture." }]]),
    callout("warning", { es: "Si abres el mismo espacio en dos ventanas, solo una puede editar; la otra queda en solo lectura.", en: "If you open the same workspace in two windows, only one can edit; the other becomes read-only." }),
    ...sec(t("Para qué sirve separar en espacios", "Why separate into workspaces"),
      p(t("Piensa en un espacio como en una libreta física: una para la escuela, otra para el trabajo, otra para un proyecto personal. Al estar aislados, la búsqueda solo encuentra lo de la libreta abierta, los enlaces no cruzan de una a otra y cada una tiene su propia papelera y su propio respaldo.", "Think of a workspace as a physical notebook: one for school, one for work, one for a personal project. Because they are isolated, search only finds what is in the open notebook, links never cross between them and each has its own trash and backup.")),
      ul(t("Un espacio por materia, curso o proyecto mantiene la barra lateral corta y fácil de recorrer.", "One workspace per subject, course or project keeps the sidebar short and easy to scan.")),
      ul(t("Un espacio compartido de plantillas te deja copiar páginas hechas a los demás.", "A shared templates workspace lets you copy ready-made pages into the others."))),
    ...sec(t("Crear tu primer espacio, paso a paso", "Creating your first workspace, step by step"),
      ol(t("Abre el selector de espacios, arriba a la izquierda, y elige «Gestionar espacios».", "Open the workspace switcher, top left, and choose “Manage workspaces”.")),
      ol(t("Escribe un nombre corto y reconocible, por ejemplo «Redes» o «Proyecto final».", "Type a short, recognizable name, for example “Networks” or “Final project”.")),
      ol(t("En escritorio, decide la carpeta donde se guardará; si dudas, deja la predeterminada.", "On desktop, decide the folder where it will be stored; if in doubt, keep the default.")),
      ol(t("Pulsa «Crear espacio»: se abre vacío, listo para tu primera página.", "Press “Create workspace”: it opens empty, ready for your first page."))),
    ...sec(t("Dónde se guarda cada espacio", "Where each workspace is stored"),
      p(t("Cada espacio es una base de datos local en tu equipo. En la versión de escritorio puedes elegir la carpeta de cada uno al crearlo, por ejemplo dentro de una carpeta sincronizada; en la versión web vive en el almacenamiento del navegador.", "Each workspace is a local database on your computer. On desktop you can choose each one's folder when creating it, for example inside a synced folder; on the web version it lives in the browser's storage.")),
      p(t("Recuerda que ningún espacio se envía a ningún sitio por sí solo: solo sale lo que respaldes tú, hacia el destino que elijas.", "Remember that no workspace is sent anywhere on its own: only what you back up leaves, to the destination you choose."))),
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
    ...sec(t("Organizar el árbol", "Organizing the tree"),
      p(t("La barra lateral muestra el árbol de páginas. Pulsa la flecha de una página para desplegar o contraer sus hijas, y arrástrala para cambiarla de lugar; al soltarla sobre otra se convierte en su hija, y entre dos páginas se coloca entre ellas.", "The sidebar shows the page tree. Press a page's arrow to expand or collapse its children, and drag it to move it; dropped on another page it becomes its child, and between two pages it sits between them.")),
      ul(t("Las páginas favoritas se fijan arriba para llegar a ellas con un clic.", "Favorite pages are pinned at the top to reach them with one click.")),
      ul(t("La bandeja de entrada recibe lo que capturas rápido, hasta que decidas dónde va.", "The inbox receives whatever you capture quickly, until you decide where it goes.")),
      ul(t("Con la página abierta, las migas de pan de arriba te dejan subir de nivel sin volver al árbol.", "With a page open, the breadcrumbs above let you go up a level without going back to the tree."))),
    ...sec(t("Buenas prácticas", "Good practices"),
      p(t("Empieza simple: una página por tema y no más de tres niveles de profundidad. Si una página crece demasiado, conviértela en un tema con subpáginas. Pon títulos claros, porque la búsqueda y las menciones los usan para encontrarla.", "Start simple: one page per topic and no more than three levels deep. If a page grows too large, turn it into a topic with subpages. Use clear titles, because search and mentions use them to find it."))),
    ...sec(t("Atajos de la barra lateral", "Sidebar shortcuts"),
      ul(t("Ctrl+\\ muestra u oculta la barra para ganar espacio al escribir.", "Ctrl+\\ shows or hides the bar to gain room while writing.")),
      ul(t("Ctrl+Alt+N crea una página nueva sin tocar el ratón.", "Ctrl+Alt+N creates a new page without touching the mouse."))),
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
    ...sec(t("El menú «/»", "The “/” menu"),
      p(t("Es la puerta a todos los bloques. Escribe «/» en una línea vacía y empieza a teclear el nombre de lo que buscas («tabla», «código», «ecuación»…): la lista se filtra al instante. Con las flechas eliges y con Enter insertas; con Escape cierras el menú sin cambiar nada.", "It is the door to every block. Type “/” on an empty line and start typing the name of what you want (“table”, “code”, “equation”…): the list filters instantly. Use the arrows to choose and Enter to insert; Escape closes the menu without changing anything.")),
      p(t("Si quieres convertir un bloque existente en otro tipo, selecciona su asa de la izquierda y elige «Convertir en»: el texto se conserva.", "To turn an existing block into another type, select its handle on the left and choose “Turn into”: the text is kept."))),
    ...sec(t("Mover, duplicar y borrar bloques", "Moving, duplicating and deleting blocks"),
      ul(t("Arrastra el asa de seis puntos para mover un bloque, con todo lo que contiene, a otro lugar de la página.", "Drag the six-dot handle to move a block, with everything it contains, elsewhere on the page.")),
      ul(t("El menú del asa ofrece duplicar, borrar y cambiar el color del bloque.", "The handle's menu offers duplicate, delete and changing the block's color.")),
      ul(t("Pulsa Tab para anidar un elemento de lista dentro del anterior y Shift+Tab para sacarlo.", "Press Tab to nest a list item inside the previous one and Shift+Tab to take it out.")),
      callout("info", t("Todo se puede deshacer: si te equivocas, Ctrl+Z recupera el último cambio.", "Everything can be undone: if you make a mistake, Ctrl+Z recovers the last change."))),
    ...sec(t("Corrector ortográfico y diccionario personal", "Spellcheck and personal dictionary"),
      p(t("Las palabras mal escritas se subrayan con una línea ondulada. Haz clic derecho sobre una para ver sugerencias, agregarla a tu diccionario personal, ignorarla o ignorar todas sus apariciones en la página. Funciona sin conexión.", "Misspelled words get a wavy underline. Right-click one to see suggestions, add it to your personal dictionary, ignore it or ignore every occurrence on the page. It works offline.")),
      ul(t("Idiomas: en Ajustes eliges español (México o España), inglés (EE. UU. o Reino Unido) o ambos a la vez; con ambos, una palabra solo se marca si no existe en ninguno. Cada página puede usar su propio idioma.", "Languages: in Settings pick Spanish (Mexico or Spain), English (US or UK) or both at once; with both, a word is flagged only if neither knows it. Each page can use its own language.")),
      ul(t("No se marcan enlaces, correos, @menciones, código en línea, nombres como camelCase o snake_case, palabras con números ni siglas cortas. En bloques de código solo se revisan comentarios y textos.", "Links, emails, @mentions, inline code, names like camelCase or snake_case, words with digits and short acronyms are not flagged. In code blocks only comments and strings are checked.")),
      ul(t("El diccionario personal es tuyo y va en todos tus espacios; lo puedes buscar, limpiar, importar y exportar como archivo .txt, y viaja en el respaldo.", "The personal dictionary is yours and applies to all your workspaces; you can search, clean, import and export it as a .txt file, and it travels with the backup."))),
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
    ...sec(t("Qué se busca y cómo", "What is searched and how"),
      p(t("La búsqueda recorre los títulos, el texto de todos los bloques, las etiquetas y hasta el texto de los PDF que adjuntaste. Es tolerante: no distingue mayúsculas ni acentos, y encuentra palabras parciales mientras escribes. Los resultados muestran un fragmento con tu texto resaltado para que reconozcas la página sin abrirla.", "Search covers titles, the text of every block, tags and even the text of the PDFs you attached. It is forgiving: it ignores case and accents, and finds partial words as you type. Results show a snippet with your text highlighted so you recognize the page without opening it.")),
      p(t("Solo busca dentro del espacio abierto. Si no encuentras algo, comprueba que estás en el espacio correcto y activa la opción de incluir la papelera.", "It only searches inside the open workspace. If you cannot find something, check you are in the right workspace and turn on the option to include the trash."))),
    ...sec(t("Acciones desde la paleta", "Actions from the palette"),
      p(t("La misma ventana ejecuta comandos: escribe «tema» para cambiar entre claro y oscuro, «nueva» para crear una página, «ajustes» para abrir la configuración. Es la forma más rápida de usar la app sin soltar el teclado.", "The same window runs commands: type “theme” to switch between light and dark, “new” to create a page, “settings” to open the configuration. It is the fastest way to use the app without leaving the keyboard.")),
      callout("info", t("Consejo: si usas mucho una página, márcala como favorita y llegarás a ella sin buscar.", "Tip: if you use a page a lot, mark it as a favorite and you will reach it without searching."))),
    ...sec(t("Filtros útiles", "Useful filters"),
      ul(t("Etiqueta: limita los resultados a las páginas con esa etiqueta, por ejemplo «examen».", "Tag: limits results to pages with that tag, for example “exam”.")),
      ul(t("Tipo de página: solo bases de datos, solo tableros o solo páginas normales.", "Page type: only databases, only boards or only normal pages.")),
      ul(t("Fecha de modificación: encuentra lo que tocaste esta semana o este mes.", "Modification date: find what you touched this week or this month."))),
  ]);

  const links = page({ es: "Enlaces y grafo", en: "Links and graph" }, [
    ...intro({ es: "Enlaces entre páginas y grafo", en: "Links between pages and graph" }, { es: "Escribe «@» o «[[» y el nombre de una página para mencionarla. Cada página muestra al pie sus retroenlaces: quién la menciona.", en: "Type “@” or “[[” and a page's name to mention it. Each page shows its backlinks at the bottom: who mentions it." }),
    ul({ es: "Si la página enlazada se elimina, el enlace se ve como roto y puedes restaurarla.", en: "If the linked page is deleted, the link shows as broken and you can restore it." }),
    ul({ es: "Las etiquetas agrupan páginas de cualquier parte del árbol.", en: "Tags group pages from anywhere in the tree." }),
    ...shot("11-grafo", { es: "El grafo dibuja tus páginas y cómo se enlazan.", en: "The graph draws your pages and how they link." }),
    ...sec(t("Qué es un enlace en esta app", "What a link is in this app"),
      p(t("Un enlace entre páginas es una mención: apunta a la página por su identidad, no por su título. Por eso, si renombras o mueves la página, todas las menciones siguen funcionando y muestran el título nuevo.", "A link between pages is a mention: it points to the page by its identity, not by its title. So if you rename or move the page, every mention keeps working and shows the new title."))),
    ...sec(t("Retroenlaces", "Backlinks"),
      p(t("Al pie de cada página aparece la lista de páginas que la mencionan. Sirve para descubrir conexiones que olvidaste: abres «Pilas» y ves que tu página de «Recursión» y la de «Evaluación de expresiones» hablan de ella.", "At the bottom of each page appears the list of pages that mention it. It helps you discover connections you forgot: you open “Stacks” and see that your “Recursion” and “Expression evaluation” pages talk about it.")),
      ul(t("Cada retroenlace muestra un fragmento del contexto donde se mencionó.", "Each backlink shows a snippet of the context where it was mentioned.")),
      ul(t("Pulsa uno para saltar a esa página y vuelve con las migas de pan.", "Press one to jump to that page and come back with the breadcrumbs."))),
    ...sec(t("El grafo", "The graph"),
      p(t("El grafo dibuja cada página como un punto y cada mención como una línea. Las páginas muy conectadas se ven grandes y centrales; las aisladas quedan en la orilla. Pulsa un punto para abrir la página y arrastra para recorrer el mapa.", "The graph draws each page as a dot and each mention as a line. Highly connected pages look large and central; isolated ones sit at the edge. Press a dot to open the page and drag to explore the map.")),
      callout("info", t("Consejo: si ves una página aislada en el grafo, probablemente le falta enlazarla con el tema al que pertenece.", "Tip: if you see an isolated page in the graph, it probably needs linking to the topic it belongs to."))),
    p(t("Enlazar pocas páginas bien elegidas vale más que enlazar todo: piensa en qué página querrías abrir desde aquí.", "Linking a few well-chosen pages is worth more than linking everything: think about which page you would want to open from here.")),
  ]);

  const databases = page({ es: "Bases de datos y tableros", en: "Databases and boards" }, [
    ...intro({ es: "Bases de datos y tableros", en: "Databases and boards" }, { es: "Una base de datos es una colección de filas (cada una es una página completa) con propiedades. Créala con «Nueva base de datos» o insértala en una nota con el bloque de vista.", en: "A database is a collection of rows (each a full page) with properties. Create one with “New database” or insert it in a note with the view block." }),
    ...shot("07-base-de-datos", { es: "Una base de datos en vista de tabla.", en: "A database in table view." }),
    ul({ es: "Propiedades: texto, número, selección, fecha, casilla, enlace, correo, teléfono, archivos, estado, relación, rollup y fórmula. El detalle está en «Empieza aquí».", en: "Properties: text, number, select, date, checkbox, link, email, phone, files, status, relation, rollup and formula. Details are in “Start here”." }),
    ul({ es: "Vistas guardadas: tabla, lista, galería, calendario y línea de tiempo.", en: "Saved views: table, list, gallery, calendar and timeline." }),
    ul({ es: "Las fórmulas calculan por fila, por ejemplo prop(\"Costo\") * prop(\"Cantidad\").", en: "Formulas compute per row, for example prop(\"Cost\") * prop(\"Quantity\")." }),
    h(2, { es: "Tableros kanban", en: "Kanban boards" }),
    p({ es: "«Nuevo tablero» crea columnas Por hacer, En curso y Hecho. Arrastra las tarjetas entre columnas; cada tarjeta es una página completa.", en: "“New board” creates To do, In progress and Done columns. Drag cards between columns; each card is a full page." }),
    ...shot("08-tablero-kanban", { es: "Un tablero kanban.", en: "A kanban board." }),
    ...sec(t("Cuándo usar una base de datos", "When to use a database"),
      p(t("Úsala cuando tengas muchas cosas del mismo tipo con datos en común: lecturas pendientes, ejercicios resueltos, contactos, gastos, un calendario de entregas. Si solo escribes texto corrido, una página normal es mejor.", "Use it when you have many things of the same kind with data in common: pending readings, solved exercises, contacts, expenses, a delivery calendar. If you only write running text, a normal page is better.")),
      ul(t("Cada fila es una página completa: puedes abrirla y escribir todo lo que quieras dentro.", "Each row is a full page: you can open it and write anything inside.")),
      ul(t("Las propiedades dan estructura: fechas, estados, etiquetas, números y relaciones con otras bases.", "Properties give structure: dates, statuses, tags, numbers and relations to other databases."))),
    ...sec(t("Filtros, orden y agrupación", "Filters, sorting and grouping"),
      p(t("Cada vista guarda su propio filtro, orden y agrupación, de modo que la misma base puede mostrarse como «todo», «solo lo pendiente» o «agrupado por materia» sin duplicar datos.", "Each view stores its own filter, sort and grouping, so the same database can be shown as “everything”, “only what is pending” or “grouped by subject” without duplicating data.")),
      ol(t("Pulsa «Filtro» y elige una propiedad, una condición y un valor.", "Press “Filter” and choose a property, a condition and a value.")),
      ol(t("Pulsa «Orden» para ordenar por fecha, nombre o cualquier propiedad.", "Press “Sort” to sort by date, name or any property.")),
      ol(t("Guarda la vista con un nombre para volver a ella con un clic.", "Save the view with a name to return to it with a click."))),
    ...sec(t("Fórmulas", "Formulas"),
      p(t("Una fórmula calcula un valor a partir de otras propiedades de la misma fila. Para relacionar bases y resumirlas, mira la sección de bases de datos en «Empieza aquí».", "A formula computes a value from other properties of the same row. To relate and summarize databases, see the databases section in “Start here”."))),
  ]);

  const tasks = page({ es: "Tareas y recordatorios", en: "Tasks and reminders" }, [
    ...intro({ es: "Tareas, recordatorios y agenda", en: "Tasks, reminders and agenda" }, { es: "Una tarea es una casilla con fecha límite, recordatorio y repetición. Créala con el bloque «Tarea con fecha».", en: "A task is a checkbox with a due date, reminder and recurrence. Create one with the “Dated task” block." }),
    ul({ es: "Repetición: cada día, semana, mes o año; completar una tarea recurrente programa la siguiente.", en: "Recurrence: daily, weekly, monthly or yearly; completing a recurring task schedules the next." }),
    ul({ es: "«Recordatorios» resume lo vencido y lo de hoy de todos los espacios: abrir, marcar hecho o posponer.", en: "“Reminders” summarizes what is overdue and due today across all workspaces: open, mark done or snooze." }),
    ul({ es: "Si hay muchos avisos a la vez, se agrupan en una sola notificación.", en: "If many alerts fire at once, they are grouped into a single notification." }),
    ...shot("13-recordatorios", { es: "Recordatorios y agenda.", en: "Reminders and agenda." }),
    ...sec(t("Cómo crear una tarea completa", "How to create a complete task"),
      ol(t("Escribe «/» y elige «Tarea con fecha».", "Type “/” and choose “Dated task”.")),
      ol(t("Escribe qué hay que hacer, con un verbo al inicio: «Entregar», «Estudiar», «Llamar».", "Write what needs doing, with a verb first: “Hand in”, “Study”, “Call”.")),
      ol(t("Fija la fecha límite y, si quieres un aviso, la hora del recordatorio.", "Set the due date and, if you want an alert, the reminder time.")),
      ol(t("Si es algo recurrente, elige la repetición: al completarla se crea la siguiente.", "If it is recurring, choose the recurrence: completing it creates the next one."))),
    ...sec(t("La vista de recordatorios", "The reminders view"),
      p(t("Reúne las tareas de todos tus espacios en secciones: vencidas, de hoy y próximas. Desde ahí abres la página de la tarea, la marcas como hecha o la pospones unos minutos o hasta mañana sin buscarla en su espacio.", "It gathers tasks from all your workspaces in sections: overdue, today and upcoming. From there you open the task's page, mark it done or snooze it a few minutes or until tomorrow without hunting for it in its workspace.")),
      callout("info", t("Los avisos funcionan mientras la app esté abierta; en escritorio también cuando está oculta en la bandeja del sistema.", "Alerts work while the app is open; on desktop also when it is hidden in the system tray."))),
    ...sec(t("Consejos para no acumular pendientes", "Tips to avoid piling up to-dos"),
      ul(t("Revisa «Recordatorios» al empezar el día: lo vencido primero.", "Check “Reminders” at the start of the day: overdue first.")),
      ul(t("Divide lo grande en tareas pequeñas que quepan en una sesión.", "Split big things into small tasks that fit in one session.")),
      ul(t("Una tarea sin fecha es un deseo: ponle al menos una semana límite.", "A task without a date is a wish: give it at least a due week."))),
    p(t("Una tarea bien escrita se entiende sola dentro de tres meses: incluye el contexto mínimo para que no tengas que abrir nada más.", "A well-written task makes sense on its own three months from now: include the minimum context so you need not open anything else.")),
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
    h(2, { es: "Gráficas", en: "Charts" }),
    p({ es: "Escribe «/gráfica» (o «/pastel», «/líneas», «/radar»…) para insertar una gráfica de datos. Elige entre 27 tipos, edita la tabla de datos o pégala desde una hoja de cálculo, importa un CSV y ajusta títulos, leyenda, ejes y colores. También puedes ligarla a una base de datos: se actualiza sola. Se exporta como PNG, SVG o CSV y es accesible con teclado y lector de pantalla.", en: "Type “/chart” (or “/pie”, “/line”, “/radar”…) to insert a data chart. Pick from 27 types, edit the data table or paste it from a spreadsheet, import a CSV and tune titles, legend, axes and colors. You can also link it to a database so it updates itself. It exports as PNG, SVG or CSV and works with the keyboard and screen readers." }),
    mk("chart", { data: serializeSpec(sampleSpec("column")) }),
    ...sec(t("Qué diagrama elegir", "Which diagram to choose"),
      table([[t("Quiero…", "I want to…"), t("Uso", "I use")], [t("Mostrar un proceso con decisiones", "Show a process with decisions"), t("Diagrama de flujo", "Flowchart")], [t("Explorar un tema desde una idea central", "Explore a topic from a central idea"), t("Mapa mental", "Mind map")], [t("Ordenar eventos en el tiempo", "Order events in time"), t("Línea de tiempo", "Timeline")], [t("Mostrar quién depende de quién", "Show who depends on whom"), t("Organigrama", "Org chart")], [t("Comparar en dos ejes", "Compare on two axes"), t("Matriz", "Matrix")]])),
    ...sec(t("Dibujar paso a paso", "Drawing step by step"),
      ol(t("Inserta el bloque con «/» y pulsa «Editar» para abrir el lienzo.", "Insert the block with “/” and press “Edit” to open the canvas.")),
      ol(t("Añade formas, escribe dentro de ellas y arrástralas a su sitio.", "Add shapes, type inside them and drag them into place.")),
      ol(t("Une dos formas arrastrando desde un punto de unión de una hasta la otra.", "Join two shapes by dragging from one's connection point to the other.")),
      ol(t("Cierra el editor: el diagrama se guarda solo y se ve dentro de la página.", "Close the editor: the diagram saves itself and shows inside the page."))),
    ...sec(t("Consejos de estilo", "Style tips"),
      p(t("Menos es más: un diagrama con siete formas bien alineadas se entiende mejor que uno con treinta. Usa un color para cada tipo de elemento, mantén los textos cortos y agrupa lo que va junto. Si un diagrama crece demasiado, divídelo en dos y enlaza las páginas.", "Less is more: a diagram with seven well-aligned shapes is clearer than one with thirty. Use one color per kind of element, keep texts short and group what belongs together. If a diagram grows too large, split it in two and link the pages.")),
      callout("info", t("Para diagramas que prefieres escribir como texto, usa Mermaid en la página «Estudio y código».", "For diagrams you would rather write as text, use Mermaid on the “Study and code” page."))),
    p(t("Cada lienzo se puede ampliar a pantalla completa para trabajar con más espacio, y la cuadrícula ayuda a alinear las formas con precisión.", "Every canvas can be expanded to full screen to work with more room, and the grid helps align shapes precisely.")),
  ]);

  const capture = page({ es: "Captura rápida y recortador", en: "Quick capture and clipper" }, [
    ...intro({ es: "Captura rápida y recortador web", en: "Quick capture and web clipper" }, { es: "Anota una idea al instante sin abrir el espacio: se guarda en la Bandeja de entrada del espacio predeterminado, y después la mueves a su sitio.", en: "Jot an idea down instantly without opening the workspace: it goes to the Inbox of the default workspace, and you move it to its place later." }),
    ul({ es: "Dentro de la app: «Captura rápida» en la barra lateral o Ctrl+Shift+Espacio.", en: "Inside the app: “Quick capture” in the sidebar or Ctrl+Shift+Space." }),
    ul({ es: "En escritorio hay un atajo global, desde cualquier programa (se configura en Ajustes).", en: "On desktop there is a global shortcut, from any program (set in Settings)." }),
    ul({ es: "El recortador web es un marcador que copia un fragmento de cualquier sitio como Markdown, listo para pegar en la captura.", en: "The web clipper is a bookmarklet that copies a snippet from any site as Markdown, ready to paste into capture." }),
    ...sec(t("Por qué existe la bandeja de entrada", "Why the inbox exists"),
      p(t("Las ideas llegan en mal momento: en medio de una clase, leyendo un artículo o cocinando. Si tuvieras que decidir en qué página va cada una, perderías el hilo. La captura rápida te deja escribir primero y ordenar después, sin salir de lo que estás haciendo.", "Ideas arrive at bad moments: in the middle of a class, reading an article or cooking. If you had to decide which page each belongs on, you would lose the thread. Quick capture lets you write first and organize later, without leaving what you are doing.")),
      ul(t("La bandeja de entrada es una página normal: la ves en la barra lateral.", "The inbox is a normal page: you see it in the sidebar.")),
      ul(t("Cada captura queda como un bloque con su fecha, listo para moverse.", "Each capture stays as a block with its date, ready to be moved."))),
    ...sec(t("Cómo capturar paso a paso", "How to capture, step by step"),
      ol(t("Pulsa el atajo de captura rápida (Ctrl+Shift+Espacio).", "Press the quick capture shortcut (Ctrl+Shift+Space).")),
      ol(t("Escribe la idea; si hace falta, pega texto o una dirección.", "Type the idea; if needed, paste text or an address.")),
      ol(t("Pulsa Enter para guardar y la ventana se cierra sola.", "Press Enter to save and the window closes by itself.")),
      ol(t("Más tarde, abre la bandeja de entrada y arrastra cada captura a su página.", "Later, open the inbox and drag each capture to its page."))),
    ...sec(t("El recortador web", "The web clipper"),
      p(t("Es un marcador que guardas en tu navegador. Al pulsarlo en cualquier sitio copia el texto que seleccionaste, con su título y su dirección, en formato Markdown. Luego lo pegas en la captura y llega con su origen citado.", "It is a bookmarklet you save in your browser. When pressed on any site it copies the text you selected, with its title and address, in Markdown. Then you paste it into capture and it arrives with its source cited.")),
      callout("info", t("El recortador no envía nada a ningún servidor: solo copia al portapapeles.", "The clipper sends nothing to any server: it only copies to the clipboard."))),
  ]);

  const media = page({ es: "Medios y adjuntos", en: "Media and attachments" }, [
    ...intro({ es: "Imágenes, galerías y adjuntos", en: "Images, galleries and attachments" }, { es: "Arrastra, pega o inserta imágenes y archivos desde «/». Se guardan por contenido: el mismo archivo no se duplica.", en: "Drag, paste or insert images and files from “/”. They are stored by content: the same file is never duplicated." }),
    ul({ es: "Con «/galería» muestra imágenes en mosaico, columnas o carrusel.", en: "With “/gallery” show images as a mosaic, columns or a carousel." }),
    ul({ es: "PDF: se ven dentro de la página, se busca en su texto y se les dejan notas.", en: "PDFs: view them inside the page, search their text and leave notes on them." }),
    ul({ es: "Las exportaciones incluyen las imágenes incrustadas.", en: "Exports include embedded images." }),
    ...sec(t("Cómo insertar archivos", "How to insert files"),
      ol(t("Arrastra el archivo desde tu carpeta hasta la página, o pégalo con Ctrl+V si es una captura.", "Drag the file from your folder onto the page, or paste it with Ctrl+V if it is a screenshot.")),
      ol(t("O escribe «/» y elige «Imagen», «Archivo» o «PDF» y selecciónalo.", "Or type “/” and choose “Image”, “File” or “PDF” and select it.")),
      ol(t("Pon un pie de imagen si quieres explicar qué muestra.", "Add a caption if you want to explain what it shows."))),
    ...sec(t("PDF dentro de tus apuntes", "PDFs inside your notes"),
      p(t("Un PDF adjunto se ve dentro de la página, página por página. Puedes buscar su texto con la búsqueda global y dejar notas ancladas a un fragmento, de modo que tus comentarios viajan con el documento y no se pierden en un archivo aparte.", "An attached PDF shows inside the page, page by page. You can search its text with global search and leave notes anchored to a passage, so your comments travel with the document and do not get lost in a separate file.")),
      ul(t("Útil para guardar artículos, manuales o apuntes de un profesor junto a los tuyos.", "Useful to keep articles, manuals or a teacher's notes next to yours.")),
      ul(t("Los PDF escaneados sin texto no se pueden buscar, solo ver.", "Scanned PDFs without text cannot be searched, only viewed."))),
    ...sec(t("Cómo se guardan los adjuntos", "How attachments are stored"),
      p(t("Los archivos se guardan una sola vez por su contenido y viven dentro del espacio de trabajo, junto a tus páginas. Entran en los respaldos y en las exportaciones, y si borras la última página que usa un archivo, se limpia solo.", "Files are stored once by their content and live inside the workspace, next to your pages. They go into backups and exports, and if you delete the last page using a file, it cleans itself up.")),
      callout("warning", t("Los archivos muy grandes aumentan el tamaño del espacio y de sus respaldos: comprime los videos antes de adjuntarlos.", "Very large files increase the size of the workspace and its backups: compress videos before attaching them."))),
  ]);

  const style = page({ es: "Estilo de página y temas", en: "Page style and themes" }, [
    ...intro({ es: "Estilo de página y temas de color", en: "Page style and color themes" }, { es: "Cada página puede tener su propia apariencia: portada, ícono, título sobre la portada, descripción y opciones. Todo se puede deshacer y no altera las demás páginas.", en: "Each page can have its own look: cover, icon, title over the cover, description and options. Everything can be undone and doesn't affect other pages." }),
    ul({ es: "Portada: sube una imagen, elige un color, un degradado o una foto de Unsplash (si lo activas).", en: "Cover: upload an image, pick a color, a gradient or an Unsplash photo (if you enable it)." }),
    ul({ es: "Tres alturas de portada, reposicionado, oscurecido y esquinas.", en: "Three cover heights, repositioning, dimming and corners." }),
    ul({ es: "Ícono sobre el borde de la portada, con 66 colores de fondo.", en: "Icon on the cover's edge, with 66 background colors." }),
    ul({ es: "Ancho completo, tamaño del texto e índice de la página desde «Opciones de la página».", en: "Full width, text size and page table of contents from “Page options”." }),
    h(2, { es: "Temas de color", en: "Color themes" }),
    p({ es: "En Ajustes elige tema claro, oscuro, seguir al sistema o uno de los diez temas de color.", en: "In Settings pick light, dark, follow the system or one of ten color themes." }),
    ...sec(t("Cómo cambiar la portada", "How to change the cover"),
      ol(t("Pasa el cursor sobre la parte superior de la página y pulsa «Añadir portada».", "Hover over the top of the page and press “Add cover”.")),
      ol(t("Elige una imagen tuya, un color liso, un degradado o una foto de Unsplash.", "Choose an image of yours, a solid color, a gradient or an Unsplash photo.")),
      ol(t("Arrastra para reposicionar la imagen y ajusta la altura y el oscurecido para que el título se lea.", "Drag to reposition the image and adjust the height and dimming so the title is readable."))),
    ...sec(t("Íconos y títulos", "Icons and titles"),
      p(t("El ícono es un emoji o una imagen que identifica la página en la barra lateral y en las menciones. Elegir un ícono por tipo de contenido (libros para lecturas, matraz para prácticas) hace la barra lateral mucho más fácil de recorrer de un vistazo.", "The icon is an emoji or an image that identifies the page in the sidebar and in mentions. Choosing an icon per kind of content (books for readings, flask for labs) makes the sidebar much easier to scan at a glance.")),
      callout("info", t("El título puede ir sobre la portada o debajo de ella; elige según el contraste de la imagen.", "The title can sit over the cover or below it; choose according to the image's contrast."))),
    ...sec(t("Apariencia que no estorba", "Appearance that stays out of the way"),
      p(t("Un estilo consistente ayuda a estudiar: usa el mismo color de portada para todas las páginas de una materia y deja las portadas más llamativas para tus páginas de inicio. Todo lo visual es opcional y nunca cambia el contenido de la página.", "A consistent style helps studying: use the same cover color for every page of a subject and keep the flashier covers for your home pages. Everything visual is optional and never changes the page's content."))),
  ]);

  const importexport = page({ es: "Importar y exportar", en: "Import and export" }, [
    ...intro({ es: "Importar y exportar", en: "Import and export" }, { es: "Importar trae notas de otras herramientas sin modificar nada de lo que ya tienes: todo entra en una página contenedora nueva.", en: "Importing brings notes from other tools without changing anything you already have: everything lands in a new container page." }),
    ...shot("12-importar", { es: "La vista Importar.", en: "The Import view." }),
    ul({ es: "Orígenes: carpeta de Markdown, bóveda de Obsidian (los [[enlaces]] pasan a menciones) y exportación de Notion.", en: "Sources: Markdown folder, Obsidian vault ([[links]] become mentions) and a Notion export." }),
    ul({ es: "Tiene progreso y se puede cancelar sin dejar nada a medias; al terminar ves un informe.", en: "It shows progress and can be cancelled without leaving anything half-done; when finished you see a report." }),
    h(2, { es: "Exportar a HTML y PDF", en: "Export to HTML and PDF" }),
    p({ es: "En la cabecera de la página, «Exportar». HTML es un solo archivo autocontenido; PDF abre el diálogo de impresión del sistema. Puedes incluir las páginas hijas y elegir el aspecto.", en: "In the page header, “Export”. HTML is a single self-contained file; PDF opens the system print dialog. You can include child pages and choose the look." }),
    ...shot("09-exportar", { es: "El diálogo de exportar.", en: "The export dialog." }),
    ...sec(t("Importar paso a paso", "Importing step by step"),
      ol(t("Abre la vista «Importar» y elige el origen: carpeta de Markdown, bóveda de Obsidian o exportación de Notion.", "Open the “Import” view and choose the source: Markdown folder, Obsidian vault or Notion export.")),
      ol(t("Selecciona la carpeta o el archivo y revisa el resumen de lo que se va a traer.", "Select the folder or file and review the summary of what will be brought in.")),
      ol(t("Pulsa «Importar» y espera: verás el progreso y podrás cancelar sin dejar nada a medias.", "Press “Import” and wait: you will see progress and can cancel without leaving anything half-done.")),
      ol(t("Al terminar, lee el informe: indica qué se importó y qué se aproximó u omitió.", "When finished, read the report: it says what was imported and what was approximated or omitted."))),
    ...sec(t("Qué se conserva y qué no", "What is kept and what is not"),
      p(t("Los títulos, listas, tablas, código, imágenes y enlaces entre notas se conservan. Lo que no tiene equivalente exacto (ciertos bloques propios de otra herramienta) se aproxima al más parecido y queda anotado en el informe, para que sepas qué revisar.", "Titles, lists, tables, code, images and links between notes are kept. What has no exact equivalent (certain blocks specific to another tool) is approximated to the closest one and noted in the report, so you know what to review.")),
      callout("info", t("Importar nunca modifica tus páginas existentes: todo llega dentro de una página contenedora nueva.", "Importing never modifies your existing pages: everything arrives inside a new container page."))),
    ...sec(t("Cuándo exportar", "When to export"),
      ul(t("Para entregar un trabajo: exporta a PDF una página con todas sus hijas.", "To hand in an assignment: export a page with all its children to PDF.")),
      ul(t("Para compartir sin la app: el HTML es un solo archivo que cualquiera abre en su navegador.", "To share without the app: the HTML is a single file anyone opens in their browser.")),
      ul(t("Para conservar una copia legible a largo plazo, independiente de la aplicación.", "To keep a readable long-term copy, independent of the application."))),
  ]);

  const backup = page({ es: "Respaldo y restauración", en: "Backup and restore" }, [
    ...intro({ es: "Respaldo y restauración", en: "Backup and restore" }, { es: "Tus datos viven en tu equipo; el respaldo es lo único que sale de él, y solo hacia el destino que tú elijas: carpeta local, Google Drive, Dropbox o GitHub.", en: "Your data lives on your computer; backup is the only thing that leaves it, and only to the destination you choose: local folder, Google Drive, Dropbox or GitHub." }),
    ...shot("14-respaldo", { es: "El panel de respaldo.", en: "The backup panel." }),
    ul({ es: "Respaldo unificado: todos tus espacios en un solo destino, con un manifiesto que evita reescribir lo que no cambió.", en: "Unified backup: all your workspaces in a single destination, with a manifest that avoids rewriting what didn't change." }),
    ul({ es: "Modo continuo en segundo plano y botón «Respaldar ahora».", en: "Continuous mode in the background and a “Back up now” button." }),
    ul({ es: "Las credenciales viven solo en el llavero del sistema, nunca en archivos ni registros.", en: "Credentials live only in the system keychain, never in files or logs." }),
    ...shot("16-restaurar", { es: "Restaurar desde un respaldo.", en: "Restore from a backup." }),
    ul({ es: "Restaurar como espacio nuevo, o reemplazar uno (te muestra qué cambia y pide confirmación). «Restaurar todo» recupera todos los espacios.", en: "Restore as a new workspace, or replace one (it shows what changes and asks for confirmation). “Restore all” recovers every workspace." }),
    ...sec(t("Por qué respaldar", "Why back up"),
      p(t("Tus datos viven solo en tu equipo: si se pierde, se daña el disco o reinstalas el sistema, sin respaldo se pierden también tus notas. Un respaldo es una copia automática en otro lugar, y es lo único que te protege de lo imprevisto.", "Your data lives only on your computer: if it is lost, the disk fails or you reinstall the system, without a backup your notes go too. A backup is an automatic copy elsewhere, and it is the only thing that protects you from the unexpected.")),
      callout("warning", t("Un respaldo en el mismo disco no protege contra un fallo del disco: elige un destino distinto.", "A backup on the same disk does not protect against disk failure: choose a different destination."))),
    ...sec(t("Configurar tu primer respaldo", "Setting up your first backup"),
      ol(t("Abre el panel de respaldo desde la barra lateral o los ajustes.", "Open the backup panel from the sidebar or settings.")),
      ol(t("Elige el destino: una carpeta local, Google Drive, Dropbox o un repositorio de GitHub.", "Choose the destination: a local folder, Google Drive, Dropbox or a GitHub repository.")),
      ol(t("En los destinos en línea, pulsa «Conectar» e inicia sesión en la ventana que se abre; la app guarda el acceso en el llavero del sistema.", "For online destinations, press “Connect” and sign in on the window that opens; the app stores the access in the system keychain.")),
      ol(t("Pulsa «Respaldar ahora» y, si quieres, activa el modo continuo.", "Press “Back up now” and, if you want, turn on continuous mode."))),
    ...sec(t("Qué esperar al restaurar", "What to expect when restoring"),
      p(t("Antes de reemplazar nada, la app te muestra qué va a cambiar y pide confirmación. Puedes restaurar un espacio como uno nuevo y comparar con el actual sin arriesgar nada, o recuperar todos tus espacios de una vez en un equipo nuevo.", "Before replacing anything, the app shows you what will change and asks for confirmation. You can restore a workspace as a new one and compare with the current without risking anything, or recover all your spaces at once on a new computer."))),
  ]);

  const settings = page({ es: "Ajustes y atajos", en: "Settings and shortcuts" }, [
    ...intro({ es: "Ajustes: tema, idioma y atajos", en: "Settings: theme, language and shortcuts" }, { es: "Tema, idioma (español o inglés), atajos reasignables, Unsplash opcional y más.", en: "Theme, language (Spanish or English), reassignable shortcuts, optional Unsplash and more." }),
    ...shot("15-ajustes", { es: "Ajustes.", en: "Settings." }),
    table([[{ es: "Acción", en: "Action" }, { es: "Atajo", en: "Shortcut" }], [{ es: "Paleta de comandos", en: "Command palette" }, both("Ctrl+K")], [{ es: "Buscar", en: "Search" }, both("Ctrl+Shift+F")], [{ es: "Crear página", en: "Create page" }, both("Ctrl+Alt+N")], [{ es: "Captura rápida", en: "Quick capture" }, both("Ctrl+Shift+Space")], [{ es: "Cambiar tema", en: "Switch theme" }, both("Ctrl+Alt+T")], [{ es: "Barra lateral", en: "Sidebar" }, both("Ctrl+\\")], [{ es: "Zoom de la página", en: "Page zoom" }, { es: "Ctrl + rueda del ratón", en: "Ctrl + mouse wheel" }]]),
    p({ es: "En macOS, Ctrl se corresponde con ⌘. Todo se puede usar con el teclado.", en: "On macOS, Ctrl maps to ⌘. Everything can be used with the keyboard." }),
    ...sec(t("Apariencia", "Appearance"),
      p(t("Elige tema claro, oscuro o que siga al sistema, y entre diez temas de color. El idioma de la interfaz cambia entre español e inglés al instante, sin reiniciar. El tamaño del texto de cada página se ajusta desde sus opciones.", "Choose a light theme, a dark one or one that follows the system, and between ten color themes. The interface language switches between Spanish and English instantly, without restarting. Each page's text size is adjusted from its options.")),
      ul(t("El tema oscuro cansa menos la vista en ambientes con poca luz.", "The dark theme is easier on the eyes in low light.")),
      ul(t("Cambiar de idioma no traduce tus notas, solo los menús y mensajes.", "Switching language does not translate your notes, only menus and messages."))),
    ...sec(t("Atajos reasignables", "Reassignable shortcuts"),
      p(t("Cada atajo de la tabla de arriba se puede cambiar en Ajustes: pulsa el atajo, teclea la nueva combinación y se guarda. Si choca con otro, la app te avisa para que elijas otra.", "Every shortcut in the table above can be changed in Settings: press the shortcut, type the new combination and it is saved. If it clashes with another, the app warns you so you can choose another.")),
      callout("info", t("Aprender cuatro atajos (paleta, buscar, crear página y captura) ahorra más tiempo que cualquier otro ajuste.", "Learning four shortcuts (palette, search, create page and capture) saves more time than any other setting."))),
    ...sec(t("Funciones opcionales", "Optional features"),
      ul(t("Unsplash: para elegir fotos de portada, solo si lo activas; sin activarlo, la app no se conecta a ese servicio.", "Unsplash: to pick cover photos, only if you turn it on; without it, the app does not connect to that service.")),
      ul(t("Notificaciones de recordatorios y el atajo global de captura, en escritorio.", "Reminder notifications and the global capture shortcut, on desktop.")),
      ul(t("Respaldo continuo y destino de respaldo, en el panel de respaldo.", "Continuous backup and backup destination, in the backup panel."))),
    p(t("Todos los ajustes se aplican al instante y se guardan en tu equipo; no hay botón de guardar ni cuenta que iniciar.", "All settings apply instantly and are saved on your computer; there is no save button and no account to sign in to.")),
  ]);

  const desktop = page({ es: "Versión de escritorio", en: "Desktop version" }, [
    ...intro({ es: "Versión de escritorio", en: "Desktop version" }, { es: "Además de todo lo anterior, la app de escritorio:", en: "On top of everything above, the desktop app:" }),
    ul({ es: "Guarda los datos en la carpeta estándar de tu sistema y te deja elegir dónde va cada espacio.", en: "Stores data in your system's standard folder and lets you choose where each workspace goes." }),
    ul({ es: "Al cerrar la ventana se oculta en la bandeja y sigue avisando recordatorios y haciendo respaldos.", en: "Closing the window hides it in the tray and keeps firing reminders and making backups." }),
    ul({ es: "Solo permite una instancia: abrirla de nuevo enfoca la existente.", en: "Allows a single instance: opening it again focuses the existing one." }),
    ul({ es: "Ejecuta Bash, Rust, Go, Java, C++ y PHP con las herramientas de tu equipo.", en: "Runs Bash, Rust, Go, Java, C++ and PHP with your computer's tools." }),
    ul({ es: "Atajo global de captura rápida desde cualquier programa.", en: "Global quick-capture shortcut from any program." }),
    p({ es: "La versión web se puede instalar como PWA y arranca sin conexión. Web y escritorio no comparten datos: usa respaldo y restauración para pasar contenido.", en: "The web version can be installed as a PWA and starts offline. Web and desktop don't share data: use backup and restore to move content." }),
    ...sec(t("Web o escritorio: cuál usar", "Web or desktop: which to use"),
      table([[t("Quiero…", "I want…"), t("Mejor", "Better")], [t("Probar sin instalar nada", "To try it without installing anything"), t("Web", "Web")], [t("Ejecutar Bash, Rust, Go o Java", "To run Bash, Rust, Go or Java"), t("Escritorio", "Desktop")], [t("Recordatorios con la app cerrada", "Reminders with the app closed"), t("Escritorio", "Desktop")], [t("Elegir la carpeta de mis datos", "To choose my data folder"), t("Escritorio", "Desktop")]]),
      p(t("La versión de escritorio es la recomendada para el uso diario; la web es ideal para consultar o para un equipo ajeno.", "The desktop version is recommended for daily use; the web one is ideal for looking things up or for someone else's computer."))),
    ...sec(t("La bandeja del sistema", "The system tray"),
      p(t("Al cerrar la ventana, la app no se apaga: se esconde en la bandeja para seguir enviando recordatorios y haciendo respaldos. Para cerrarla del todo, usa «Salir» en el menú de su ícono en la bandeja.", "When you close the window, the app does not shut down: it hides in the tray to keep sending reminders and making backups. To close it completely, use “Quit” in its tray icon menu.")),
      callout("info", t("Si abres la app otra vez, no se crea una segunda ventana: se enfoca la que ya estaba.", "If you open the app again, no second window is created: the existing one is focused."))),
    ...sec(t("Ejecutar código con tus herramientas", "Running code with your tools"),
      p(t("Para lenguajes como Rust, Go o Java, la app usa los compiladores que ya tienes instalados; no instala nada por su cuenta. Si falta alguno, el propio bloque te dice cuál instalar. El código corre en tu equipo, con tiempo máximo y botón para detenerlo.", "For languages such as Rust, Go or Java, the app uses the compilers you already have installed; it installs nothing on its own. If one is missing, the block itself tells you which to install. The code runs on your computer, with a time limit and a stop button."))),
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
    ...sec(t("Más preguntas", "More questions"),
      h(3, t("¿Funciona sin internet?", "Does it work offline?")),
      p(t("Sí. Todo lo básico funciona sin conexión; solo las funciones opcionales (fotos de Unsplash y los respaldos en línea) la necesitan.", "Yes. All the basics work offline; only the optional features (Unsplash photos and online backups) need it.")),
      h(3, t("¿Mis notas son privadas?", "Are my notes private?")),
      p(t("Sí. No hay cuentas ni servidores propios: tus notas están en tu equipo y las credenciales del respaldo, en el llavero del sistema.", "Yes. There are no accounts or servers of our own: your notes are on your computer and backup credentials are in the system keychain.")),
      h(3, t("¿Cómo borro esta guía?", "How do I delete this guide?")),
      p(t("Abre «Gestionar espacios», elige este espacio y pulsa «Eliminar». Pide escribir el nombre exacto para evitar accidentes.", "Open “Manage workspaces”, choose this workspace and press “Delete”. It asks you to type the exact name to prevent accidents."))),
    ...sec(t("Si algo no funciona", "If something does not work"),
      ul(t("Cierra y vuelve a abrir la app: se recupera el estado de tus páginas.", "Close and reopen the app: your pages' state is recovered.")),
      ul(t("Si un bloque de código no ejecuta, revisa el lenguaje elegido y, en escritorio, que la herramienta esté instalada.", "If a code block does not run, check the chosen language and, on desktop, that the tool is installed.")),
      ul(t("Si el respaldo pide conectar otra vez, vuelve a iniciar sesión desde el panel de respaldo.", "If the backup asks to connect again, sign in again from the backup panel."))),
    ...sec(t("Dónde aprender más", "Where to learn more"),
      p(t("Las demás páginas de esta guía profundizan en cada tema, y el manual completo del proyecto está en la carpeta docs/manual del repositorio.", "The other pages of this guide go deeper into each topic, and the project's complete manual is in the docs/manual folder of the repository."))),
  ]);

  /** Lista con una mención (enlace) a cada página, para los índices. */
  const index = (list: PlanPage[]): Block[] => list.map((c) => mk("bulletListItem", { ...base }, [{ type: "mention", pageId: c.id, title: c.title }]));

  const mc = (title: L, lead: L, ...blocks: Block[]) => page(title, [...intro(title, lead), ...blocks]);
  const componentPages: PlanPage[] = [
    mc(t("Tareas", "Tasks"), t("Una tarea es una línea con casilla que además sabe cuándo vence, cuándo avisarte y cada cuánto se repite.", "A task is a checkbox line that also knows when it is due, when to remind you and how often it repeats."),
      ...sec(t("Qué es", "What it is"), p(t("A diferencia de una casilla de lista normal, la tarea guarda una fecha límite, una hora de recordatorio, una repetición y una duración estimada. Por eso aparece en la vista de tareas y en la agenda de todos tus espacios.", "Unlike a normal list checkbox, a task stores a due date, a reminder time, a recurrence and an estimated duration. That is why it shows up in the tasks view and in the agenda of all your workspaces."))),
      ...sec(t("Cómo se inserta", "How to insert it"), ol(t("Escribe «/» en una línea vacía y elige «Tarea con fecha».", "Type “/” on an empty line and choose “Dated task”.")), ol(t("Escribe el enunciado y pulsa el ícono de calendario para fijar la fecha y el aviso.", "Type the description and press the calendar icon to set the date and the alert.")), ol(t("Marca la casilla al terminar; si la tarea se repite, se programa la siguiente.", "Tick the box when done; if the task repeats, the next one is scheduled."))),
      mk("task", { checked: false, due: "", remindAt: "", recurrence: "", durationMin: "" }, [text(l(t("Revisar los apuntes de hoy", "Review today's notes")))]),
      callout("info", t("Consejo: usa tareas para lo que tiene fecha y casillas normales para listas sin prisa.", "Tip: use tasks for things with a date and normal checkboxes for relaxed lists."))),
    mc(t("Tarjeta de enlace", "Link card"), t("Convierte una dirección web en una tarjeta con título, para que un enlace importante no se pierda entre el texto.", "Turns a web address into a card with a title, so an important link does not get lost in the text."),
      ...sec(t("Qué es", "What it is"), p(t("Es un bloque que muestra una dirección como una tarjeta propia, con un título que tú eliges y el sitio al que apunta. Se abre en el navegador y no descarga nada por sí sola: la app no visita la dirección hasta que pulsas la tarjeta.", "It is a block that shows an address as its own card, with a title you choose and the site it points to. It opens in the browser and downloads nothing on its own: the app does not visit the address until you press the card."))),
      ...sec(t("Cómo se inserta", "How to insert it"), ol(t("Copia la dirección web que quieres guardar.", "Copy the web address you want to keep.")), ol(t("En una línea vacía escribe «/» y elige «Tarjeta de enlace».", "On an empty line type “/” and choose “Link card”.")), ol(t("Pega la dirección y escribe un título que te diga de qué trata.", "Paste the address and type a title that tells you what it is about."))),
      mk("linkCard", { url: "https://example.com", title: l(t("Ejemplo de enlace", "Link example")) }),
      callout("info", t("Consejo: para enlaces dentro del texto usa mejor la barra de formato; las tarjetas son para recursos que vas a volver a consultar.", "Tip: for links inside text use the formatting bar instead; cards are for resources you will come back to."))),
    mc(t("Galería", "Gallery"), t("Reúne varias imágenes en un solo bloque, en mosaico, cuadrícula o fila.", "Gathers several images in a single block, as a mosaic, grid or row."),
      ...sec(t("Qué es", "What it is"), p(t("Es útil cuando tienes capturas, fotos de un pizarrón o esquemas que van juntos. Las imágenes se guardan una sola vez por contenido, así que repetir una foto en varias galerías no ocupa más espacio.", "It is useful when you have screenshots, whiteboard photos or sketches that belong together. Images are stored once by content, so repeating a photo in several galleries takes no extra space."))),
      ...sec(t("Cómo se usa", "How to use it"), ol(t("Escribe «/galería» e inserta el bloque.", "Type “/gallery” and insert the block.")), ol(t("Arrastra imágenes dentro de él o usa el botón para elegirlas de tu equipo.", "Drag images into it or use the button to pick them from your computer.")), ol(t("En las opciones del bloque cambia el diseño, el ajuste de las imágenes y la altura de las filas.", "In the block's options change the layout, how images fit and the row height."))),
      mk("gallery", { images: "", layout: "mosaic", mosaicStyle: "regular", fit: "cover", rowHeight: "medium" }),
      callout("info", t("Consejo: el carrusel es ideal para ir pasando imágenes una por una, como en una presentación.", "Tip: the carousel is ideal for going through images one by one, like in a presentation."))),
    mc(t("Diagramas y organizadores", "Diagrams and organizers"), t("Tres lienzos visuales para ordenar ideas: diagrama libre, organigrama y matriz. El mapa mental y la línea de tiempo están en la página de diagramas.", "Three visual canvases to arrange ideas: free diagram, org chart and matrix. The mind map and timeline are on the diagrams page."),
      ...sec(t("Diagrama", "Diagram"), p(t("Un lienzo libre para dibujar procesos y arquitecturas: arrastra formas, conéctalas con flechas y dales color. Sirve para un diagrama de flujo, un esquema de red o una arquitectura de software.", "A free canvas to draw processes and architectures: drag shapes, connect them with arrows and color them. It works for a flowchart, a network sketch or a software architecture.")), mk("diagram", { data: "" })),
      ...sec(t("Organigrama", "Org chart"), p(t("Muestra jerarquías: un nodo raíz con ramas hacia abajo. Ideal para taxonomías, estructuras de equipo o la composición de un sistema.", "Shows hierarchies: a root node with branches going down. Ideal for taxonomies, team structures or the composition of a system.")), mk("orgchart", { data: "" })),
      ...sec(t("Matriz", "Matrix"), p(t("Una cuadrícula para comparar ideas en dos ejes, como urgente contra importante o ventajas contra desventajas.", "A grid to compare ideas on two axes, such as urgent versus important or pros versus cons.")), mk("matrix", { data: "" }))),
    mc(t("Menciones y fórmulas en línea", "Mentions and inline math"), t("Dos elementos que no son bloques sino que viven dentro de un párrafo, mezclados con el texto.", "Two elements that are not blocks but live inside a paragraph, mixed with the text."),
      ...sec(t("Menciones", "Mentions"), p(t("Una mención es un enlace a otra página de tu espacio. Escribe «@» o «[[» y empieza a teclear su nombre: elige de la lista y queda un enlace con el título actual. Si renombras la página, la mención se actualiza; si la eliminas, se ve rota y puedes restaurarla.", "A mention is a link to another page in your workspace. Type “@” or “[[” and start typing its name: pick from the list and a link with the current title remains. If you rename the page, the mention updates; if you delete it, it shows as broken and you can restore it."))),
      ...sec(t("Fórmulas en línea", "Inline math"), p(t("Escribe «$», teclea la fórmula en LaTeX y ciérrala con otro «$»: se compone dentro de la frase, sin conexión a internet. Para fórmulas grandes y centradas usa mejor el bloque de ecuación.", "Type “$”, enter the formula in LaTeX and close it with another “$”: it is typeset inside the sentence, offline. For large, centered formulas use the equation block instead.")), mk("paragraph", { ...base }, [text(l(t("Ejemplo: la complejidad de ordenar es ", "Example: the complexity of sorting is "))), { type: "math", formula: "O(n \\log n)" }, text(".")])),
      callout("info", t("Consejo: las menciones alimentan los retroenlaces y el grafo, así que enlazar con ellas te regala un mapa de tus ideas.", "Tip: mentions feed backlinks and the graph, so linking with them gives you a map of your ideas."))),
    mc(t("Vista de base de datos", "Database view"), t("Muestra, dentro de cualquier página, una vista de una base de datos: su tabla, su tablero o su calendario.", "Shows, inside any page, a view of a database: its table, board or calendar."),
      ...sec(t("Qué es", "What it is"), p(t("Una base de datos vive en su propia página, pero a veces quieres ver una parte de ella junto a tus apuntes. El bloque de vista la incrusta sin copiarla: lo que cambies aquí cambia en la base, y al revés.", "A database lives on its own page, but sometimes you want to see part of it next to your notes. The view block embeds it without copying: what you change here changes in the database, and vice versa."))),
      ...sec(t("Cómo se usa", "How to use it"), ol(t("Crea una base de datos (mira la página «Bases de datos y tableros» de esta guía).", "Create a database (see the “Databases and boards” page of this guide).")), ol(t("En la página donde la quieres, escribe «/» y elige «Vista de base de datos».", "On the page where you want it, type “/” and choose “Database view”.")), ol(t("Elige la base y la vista guardada que quieres mostrar.", "Choose the database and the saved view you want to show."))),
      callout("info", t("Consejo: crea varias vistas filtradas de la misma base, por ejemplo «pendientes de esta semana», y muestra cada una donde la necesites.", "Tip: create several filtered views of the same database, for example “due this week”, and show each one where you need it."))),
  ];
  const components = page({ es: "Componentes", en: "Components" }, [
    ...intro({ es: "Componentes del editor", en: "Editor components" }, { es: "Cada componente tiene su propia página con un ejemplo funcionando. Pruébalos y edítalos.", en: "Each component has its own page with a working example. Try and edit them." }),
    ...index(componentPages),
  ], componentPages);

  // ── Respaldo: una subpágina por destino y por tarea ──
  const bk = (title: L, lead: L, ...blocks: Block[]) => mc(title, lead, ...blocks);
  const backupPages: PlanPage[] = [
    bk(t("Respaldo en una carpeta local", "Backup to a local folder"), t("El destino más simple: una carpeta de tu equipo, o de un servicio que sincronices (Dropbox, Drive de escritorio, Syncthing).", "The simplest destination: a folder on your computer, or in a service you sync (Dropbox, Drive desktop, Syncthing)."),
      ...sec(t("Qué hace", "What it does"), p(t("Escribe todos tus espacios dentro de la carpeta elegida, con un archivo por página y un manifiesto que recuerda lo que ya copió. En la versión de escritorio, la primera vez ya viene lista una carpeta llamada «v-note-backup» dentro de Documentos, así que no tienes que configurar nada para empezar.", "It writes all your workspaces inside the chosen folder, one file per page plus a manifest that remembers what was already copied. On the desktop version, the first time a folder called “v-note-backup” inside Documents is already prepared, so you do not have to configure anything to start."))),
      ...sec(t("Paso a paso", "Step by step"),
        ol(t("Abre el panel de respaldo y, arriba, elige el botón «Carpeta local».", "Open the backup panel and, at the top, choose the “Local folder” button.")),
        ol(t("Revisa la ruta que aparece. Si quieres otra, pulsa «Elegir carpeta» y selecciónala en el diálogo del sistema.", "Check the path shown. If you want another, press “Choose folder” and select it in the system dialog.")),
        ol(t("Pulsa «Respaldar ahora». La primera vez copia todo; las siguientes solo lo que cambió.", "Press “Back up now”. The first time it copies everything; later ones only what changed.")),
        ol(t("Opcional: activa el respaldo continuo para que se actualice solo unos segundos después de que dejes de escribir.", "Optional: turn on continuous backup so it updates by itself a few seconds after you stop typing."))),
      ...sec(t("Consejos", "Tips"),
        ul(t("Elige una carpeta en otro disco o en una carpeta sincronizada: un respaldo en el mismo disco no te protege si el disco falla.", "Pick a folder on another disk or in a synced folder: a backup on the same disk does not protect you if the disk fails.")),
        ul(t("No edites a mano los archivos de la carpeta: la app los reescribe y los compara con su manifiesto.", "Do not edit the folder's files by hand: the app rewrites them and compares them with its manifest.")),
        ul(t("Si mueves la carpeta, vuelve a elegirla con «Elegir carpeta»; la app solo escribe en la carpeta que tú autorizas.", "If you move the folder, choose it again with “Choose folder”; the app only writes to the folder you authorize.")))),
    bk(t("Respaldo en Google Drive", "Backup to Google Drive"), t("Conecta tu cuenta con un solo botón; no necesitas IDs, claves ni configuración técnica.", "Connect your account with a single button; you need no IDs, keys or technical setup."),
      ...sec(t("Qué hace", "What it does"), p(t("Guarda tus respaldos en una carpeta llamada «v-note-backup» de tu Google Drive, que la app crea sola. Solo puede ver y modificar los archivos que ella misma crea; el resto de tu Drive le es invisible. Los archivos se actualizan en el mismo sitio, sin copias repetidas.", "It saves your backups in a folder called “v-note-backup” in your Google Drive, which the app creates by itself. It can only see and modify the files it creates itself; the rest of your Drive is invisible to it. Files are updated in place, with no repeated copies."))),
      ...sec(t("Paso a paso", "Step by step"),
        ol(t("En el panel de respaldo, pulsa el botón grande «Google Drive».", "In the backup panel, press the large “Google Drive” button.")),
        ol(t("Pulsa «Conectar con Google Drive». Se abre una pestaña de tu navegador y la app te avisa que está esperando.", "Press “Connect with Google Drive”. A tab opens in your browser and the app tells you it is waiting.")),
        ol(t("Inicia sesión en Google y pulsa «Permitir». Si cierras la pestaña por error, usa «Abrir la página de nuevo».", "Sign in to Google and press “Allow”. If you close the tab by mistake, use “Open the page again”.")),
        ol(t("Al terminar, la ventana de la app vuelve al frente y muestra «Conectado como» tu correo y la carpeta donde se guardará.", "When done, the app window comes back to the front and shows “Connected as” your email and the folder where it will be saved.")),
        ol(t("Pulsa «Respaldar ahora» para hacer la primera copia.", "Press “Back up now” to make the first copy."))),
      ...sec(t("Desconectar", "Disconnecting"), p(t("«Desconectar» borra el acceso guardado en este equipo (vive solo en el llavero del sistema). Tus respaldos en Drive no se borran; puedes volver a conectar cuando quieras.", "“Disconnect” deletes the access stored on this computer (it lives only in the system keychain). Your backups in Drive are not deleted; you can reconnect whenever you want."))),
      callout("info", t("Si ves el aviso «Google no ha verificado esta aplicación», pulsa «Avanzado» y continúa: solo significa que la app aún no pasó la verificación de marca de Google.", "If you see the “Google hasn't verified this app” notice, press “Advanced” and continue: it only means the app has not yet passed Google's brand verification."))),
    bk(t("Respaldo en Dropbox", "Backup to Dropbox"), t("El mismo proceso de un botón, guardando en la carpeta propia de la aplicación dentro de tu Dropbox.", "The same one-button process, saving to the app's own folder inside your Dropbox."),
      ...sec(t("Qué hace", "What it does"), p(t(`Dropbox le da a la app una carpeta privada (Aplicaciones › ${N}) y no le deja ver nada más. Cada archivo se sobrescribe en su sitio, sin avisos de cambios masivos ni copias con nombres raros.`, `Dropbox gives the app a private folder (Apps › ${N}) and lets it see nothing else. Each file is overwritten in place, without mass-change notices or oddly named copies.`))),
      ...sec(t("Paso a paso", "Step by step"),
        ol(t("Elige el botón «Dropbox» en la parte superior del panel de respaldo.", "Choose the “Dropbox” button at the top of the backup panel.")),
        ol(t("Pulsa «Conectar con Dropbox», inicia sesión en la pestaña que se abre y acepta los permisos.", "Press “Connect with Dropbox”, sign in on the tab that opens and accept the permissions.")),
        ol(t("Vuelve a la app (se trae sola al frente) y comprueba que dice «Conectado».", "Return to the app (it brings itself to the front) and check that it says “Connected”.")),
        ol(t("Pulsa «Respaldar ahora».", "Press “Back up now”."))),
      ...sec(t("Consejos", "Tips"),
        ul(t("Tu cuota de Dropbox cuenta: los respaldos ocupan espacio en tu cuenta como cualquier archivo.", "Your Dropbox quota counts: backups take space in your account like any file.")),
        ul(t("Si Dropbox ya sincroniza una carpeta de tu equipo, también puedes usar el respaldo en carpeta local apuntando a ella.", "If Dropbox already syncs a folder on your computer, you can also use local-folder backup pointing at it.")),
        ul(t("Desconectar solo borra el acceso de este equipo, no tus respaldos.", "Disconnecting only deletes the access from this computer, not your backups."))),
      ...sec(t("Si algo falla", "If something fails"), p(t("Si la pestaña se cierra o tardas más de tres minutos, pulsa «Cancelar autorización» y vuelve a empezar; no se guarda nada a medias. Si Dropbox responde que el acceso caducó, desconecta y conecta de nuevo.", "If the tab closes or you take more than three minutes, press “Cancel authorization” and start over; nothing is saved halfway. If Dropbox says the access expired, disconnect and connect again.")))),
    bk(t("Respaldo en GitHub", "Backup to GitHub"), t("Guarda tus notas en un repositorio privado de tu cuenta, con historial de cambios incluido.", "Saves your notes in a private repository of your account, with change history included."),
      ...sec(t("Qué hace", "What it does"), p(t("Crea (o reutiliza) un repositorio privado llamado «v-note-backup» y sube tus espacios como archivos. Como GitHub guarda el historial, puedes ver cuándo cambió cada página. El repositorio es privado: solo tú lo ves.", "It creates (or reuses) a private repository called “v-note-backup” and uploads your workspaces as files. Since GitHub keeps history, you can see when each page changed. The repository is private: only you see it."))),
      ...sec(t("Paso a paso", "Step by step"),
        ol(t("Elige el botón «GitHub» arriba y pulsa «Conectar con GitHub».", "Choose the “GitHub” button above and press “Connect with GitHub”.")),
        ol(t("La app muestra un código corto. Pulsa «Copiar código y abrir GitHub».", "The app shows a short code. Press “Copy code and open GitHub”.")),
        ol(t("En la página de GitHub pega el código y autoriza. La app espera y avanza sola cuando terminas.", "On the GitHub page paste the code and authorize. The app waits and moves on by itself when you finish.")),
        ol(t("Al conectar, el repositorio privado se prepara solo y verás «Tus respaldos se guardan en el repositorio privado».", "When connected, the private repository is prepared by itself and you will see “Your backups are saved in your private repository”.")),
        ol(t("Pulsa «Respaldar ahora».", "Press “Back up now”."))),
      ...sec(t("Cuándo conviene", "When it fits"), p(t("Es ideal si ya usas GitHub y quieres historial. Evita subir adjuntos muy pesados: GitHub limita el tamaño de cada archivo. Para muchos videos o PDF grandes, mejor Drive, Dropbox o una carpeta local.", "It is ideal if you already use GitHub and want history. Avoid uploading very heavy attachments: GitHub limits the size of each file. For many videos or big PDFs, Drive, Dropbox or a local folder are better."))),
      callout("warning", t("No conviertas el repositorio en público: contiene todas tus notas.", "Do not make the repository public: it contains all your notes."))),
    bk(t("Restaurar paso a paso", "Restoring step by step"), t("Cómo recuperar tus espacios en este equipo o en uno nuevo, sin perder lo que ya tienes.", "How to recover your workspaces on this computer or a new one, without losing what you already have."),
      ...sec(t("Antes de empezar", "Before you start"), p(t("Restaurar nunca borra lo que ya tienes: los espacios del respaldo se crean como espacios nuevos junto a los actuales. Así puedes comparar y quedarte con el que prefieras.", "Restoring never deletes what you already have: the backup's workspaces are created as new workspaces next to the current ones. That way you can compare and keep the one you prefer."))),
      ...sec(t("En un equipo nuevo", "On a new computer"),
        ol(t("Instala la app y ábrela: verás la bienvenida.", "Install the app and open it: you will see the welcome screen.")),
        ol(t("Pulsa «Restaurar desde un respaldo» o abre el panel de respaldo.", "Press “Restore from a backup” or open the backup panel.")),
        ol(t("Conecta el mismo destino que usabas (Drive, Dropbox, GitHub o la carpeta).", "Connect the same destination you used (Drive, Dropbox, GitHub or the folder).")),
        ol(t("Pulsa «Restaurar todo» y espera: verás cuántos espacios se restauraron.", "Press “Restore all” and wait: you will see how many workspaces were restored."))),
      ...sec(t("Solo un espacio", "Just one workspace"), p(t("Si solo necesitas uno, restáuralo como espacio nuevo o reemplaza el actual. Al reemplazar, la app te muestra qué cambiará y pide confirmación antes de tocar nada.", "If you only need one, restore it as a new workspace or replace the current one. When replacing, the app shows what will change and asks for confirmation before touching anything."))),
      ...sec(t("Después de restaurar", "After restoring"), p(t("Abre cada espacio restaurado y revisa que las páginas, las imágenes adjuntas y las bases de datos estén completas. Cuando todo esté bien, puedes borrar el espacio duplicado desde «Gestionar espacios».", "Open each restored workspace and check that pages, attached images and databases are complete. When all is well, you can delete the duplicate workspace from “Manage workspaces”."))),
      callout("info", t("Prueba la restauración una vez con un respaldo real: es la única forma de estar seguro de que tu respaldo sirve.", "Test restoring once with a real backup: it is the only way to be sure your backup works."))),
    bk(t("Problemas frecuentes del respaldo", "Common backup problems"), t("Qué significa cada aviso y qué hacer, en orden de lo más común a lo menos.", "What each notice means and what to do, from most to least common."),
      ...sec(t("Se cerró la pestaña de autorización", "The authorization tab was closed"), p(t("Mientras la app espera, usa «Abrir la página de nuevo» o «Cancelar autorización» y vuelve a intentarlo. La espera termina sola a los tres minutos.", "While the app waits, use “Open the page again” or “Cancel authorization” and try again. The wait ends by itself after three minutes."))),
      ...sec(t("«Sesión expirada o sin permisos»", "“Session expired or no permissions”"), p(t("El acceso caducó o lo revocaste desde tu cuenta. Pulsa «Desconectar» y vuelve a conectar; tus respaldos remotos no se pierden.", "The access expired or you revoked it from your account. Press “Disconnect” and connect again; your remote backups are not lost."))),
      ...sec(t("Sin conexión o límite de peticiones", "Offline or rate limit"), p(t("La app reintenta sola con esperas crecientes y lo muestra como «Reintentando». No hace falta hacer nada: cuando vuelva la red, termina el respaldo.", "The app retries by itself with growing waits and shows it as “Retrying”. You need not do anything: when the network returns, the backup finishes."))),
      ...sec(t("La carpeta no está autorizada", "The folder is not authorized"), p(t("Si moviste o renombraste la carpeta local, vuelve a elegirla con «Elegir carpeta». La app solo escribe donde tú lo permites.", "If you moved or renamed the local folder, choose it again with “Choose folder”. The app only writes where you allow it."))),
      ...sec(t("Cambié de destino y «volvió» el anterior", "I changed destination and the old one came back"), p(t("Si pasa, avísalo: la selección se guarda al instante y se muestra con una palomita en el botón elegido.", "If that happens, report it: the selection is saved instantly and shown with a check mark on the chosen button."))),
      ul(t("Tus credenciales nunca se guardan en archivos ni registros: solo en el llavero del sistema.", "Your credentials are never stored in files or logs: only in the system keychain."))),
  ];
  backup.blocks.push(...sec(t("Guías por destino y por tarea", "Guides by destination and task"), p(t("Cada destino y cada tarea de respaldo tiene su propia página, con pasos exactos:", "Each destination and each backup task has its own page, with exact steps:")), ...index(backupPages)));
  backup.children.push(...backupPages);

  // ── Mapa de ajustes, recetas y personalización ──
  const settingsmap = page(t("Dónde configurar cada cosa", "Where to configure everything"), [
    ...intro(t("Dónde configurar cada cosa", "Where to configure everything"), t("Un mapa para encontrar cada ajuste sin buscar: dices qué quieres cambiar y la tabla te dice dónde está.", "A map to find every setting without hunting: say what you want to change and the table tells you where it is.")),
    ...sec(t("Tabla rápida", "Quick table"), table([
      [t("Quiero…", "I want to…"), t("Dónde", "Where")],
      [t("Cambiar tema claro/oscuro", "Switch light/dark theme"), t("Ajustes › Apariencia, o Ctrl+Alt+T", "Settings › Appearance, or Ctrl+Alt+T")],
      [t("Cambiar el idioma", "Change the language"), t("Ajustes › Idioma (cambia al instante)", "Settings › Language (changes instantly)")],
      [t("Reasignar un atajo", "Reassign a shortcut"), t("Ajustes › Atajos", "Settings › Shortcuts")],
      [t("Elegir dónde respaldar", "Choose where to back up"), t("Panel de respaldo › botones de destino, arriba", "Backup panel › destination buttons, at the top")],
      [t("Activar respaldo automático", "Turn on automatic backup"), t("Panel de respaldo › Respaldo continuo", "Backup panel › Continuous backup")],
      [t("Restaurar un respaldo", "Restore a backup"), t("Panel de respaldo › Restaurar todo", "Backup panel › Restore all")],
      [t("Crear, renombrar o borrar espacios", "Create, rename or delete workspaces"), t("Selector de espacios › Gestionar espacios", "Workspace switcher › Manage workspaces")],
      [t("Cambiar ícono, portada o ancho de una página", "Change a page's icon, cover or width"), t("La cabecera de la propia página", "The page's own header")],
      [t("Tamaño del texto de una página", "A page's text size"), t("Opciones de la página (estilo de página)", "Page options (page style)")],
      [t("Activar fotos de Unsplash", "Turn on Unsplash photos"), t("Ajustes › Unsplash (apagado por defecto)", "Settings › Unsplash (off by default)")],
      [t("Avisos de recordatorios", "Reminder notices"), t("Cada tarea (fecha y hora) y los permisos de notificación del sistema", "Each task (date and time) and the system's notification permissions")],
    ])),
    ...sec(t("Reglas generales", "General rules"),
      ul(t("Todo se guarda al instante y en tu equipo: no hay botón de guardar ni cuenta.", "Everything is saved instantly and on your computer: no save button, no account.")),
      ul(t("Lo que es de una página se cambia en esa página; lo que es de toda la app, en Ajustes; lo que sale de tu equipo, solo en el panel de respaldo.", "What belongs to a page is changed on that page; what belongs to the whole app, in Settings; what leaves your computer, only in the backup panel.")),
      ul(t("Si no recuerdas dónde está algo, pulsa Ctrl+K y escribe su nombre: la paleta encuentra páginas y comandos.", "If you cannot remember where something is, press Ctrl+K and type its name: the palette finds pages and commands."))),
    ...sec(t("Ejemplos de uso del mapa", "Examples of using the map"),
      ol(t("«Quiero que la app se vea más oscura»: abre Ajustes, entra en Apariencia y elige un tema oscuro; el cambio es inmediato.", "“I want the app to look darker”: open Settings, go to Appearance and pick a dark theme; the change is immediate.")),
      ol(t("«Quiero respaldar en mi Drive»: abre el panel de respaldo, pulsa el botón de Google Drive y luego «Conectar».", "“I want to back up to my Drive”: open the backup panel, press the Google Drive button and then “Connect”.")),
      ol(t("«Quiero otro atajo para capturar»: Ajustes, Atajos, pulsa el atajo y teclea el nuevo.", "“I want another capture shortcut”: Settings, Shortcuts, press the shortcut and type the new one."))),
    ...sec(t("Qué no se configura", "What is not configurable"), p(t("No hay ajustes de cuenta, de servidor ni de sincronización propia: la app funciona completa sin internet. Lo único que usa la red es el respaldo que tú conectes y, si lo activas, Unsplash.", "There are no account, server or own-sync settings: the app works fully offline. The only things that use the network are the backup you connect and, if you turn it on, Unsplash."))),
  ]);

  const recipes = page(t("Cómo se usa: recetas", "How to use it: recipes"), [
    ...intro(t("Cómo se usa: recetas", "How to use it: recipes"), t("Flujos de trabajo completos, de principio a fin, para las situaciones más comunes. Cada receta usa varias funciones juntas.", "Complete workflows, start to finish, for the most common situations. Each recipe uses several features together.")),
    ...sec(t("Receta 1: apuntes de una materia", "Recipe 1: notes for a subject"),
      ol(t("Crea un espacio por periodo o materia desde «Gestionar espacios».", "Create a workspace per term or subject from “Manage workspaces”.")),
      ol(t("Una página por tema; las clases, como hijas de esa página.", "One page per topic; the classes, as children of that page.")),
      ol(t("Dentro, usa encabezados, listas y tablas; las fórmulas con «/ecuación».", "Inside, use headings, lists and tables; formulas with “/equation”.")),
      ol(t("Convierte lo importante en tarjetas de repaso y estúdialas antes del examen.", "Turn the important parts into flashcards and study them before the exam."))),
    ...sec(t("Receta 2: documentar un proyecto técnico", "Recipe 2: documenting a technical project"),
      ol(t("Una página «Arquitectura» con un diagrama y otra «Decisiones» con una lista fechada.", "An “Architecture” page with a diagram and a “Decisions” one with a dated list.")),
      ol(t("Bloques de código con ejemplos que puedes ejecutar.", "Code blocks with examples you can run.")),
      ol(t("Enlaza páginas con «@» para que los retroenlaces y el grafo muestren cómo se relacionan.", "Link pages with “@” so backlinks and the graph show how they relate.")),
      ol(t("Una base de datos de tareas con vista de tablero para el avance.", "A task database with a board view for progress."))),
    ...sec(t("Receta 3: captura al vuelo", "Recipe 3: capture on the fly"),
      ol(t("Pulsa el atajo de captura rápida desde cualquier programa.", "Press the quick-capture shortcut from any program.")),
      ol(t("Escribe la idea y cierra: llega a tu bandeja de entrada.", "Type the idea and close: it lands in your inbox.")),
      ol(t("Al final del día, mueve cada captura a su página.", "At the end of the day, move each capture to its page."))),
    ...sec(t("Receta 5: preparar un examen", "Recipe 5: preparing an exam"),
      ol(t("Reúne en una página el temario con una lista de casillas, una por tema.", "Gather the syllabus on one page as a checklist, one box per topic.")),
      ol(t("Por cada tema, escribe un resumen corto y crea tarjetas de repaso con las definiciones clave.", "For each topic, write a short summary and create flashcards with the key definitions.")),
      ol(t("Crea una tarea con fecha para cada sesión de estudio y deja que te avise.", "Create a dated task for each study session and let it remind you.")),
      ol(t("Repasa las tarjetas a diario: las que fallas vuelven antes.", "Review the flashcards daily: the ones you miss come back sooner."))),
    ...sec(t("Cómo elegir una receta", "Choosing a recipe"), p(t("No necesitas seguir una receta al pie de la letra: son puntos de partida. Mezcla lo que te sirva, por ejemplo una libreta de materia con una base de datos de tareas para las entregas, y ajusta hasta que el orden te resulte natural.", "You need not follow a recipe to the letter: they are starting points. Mix what helps you, for example a subject notebook with a task database for deadlines, and adjust until the order feels natural."))),
    ...sec(t("Receta 4: tu rutina de respaldo", "Recipe 4: your backup routine"),
      ol(t("Conecta un destino distinto a tu disco (Drive, Dropbox o GitHub).", "Connect a destination different from your disk (Drive, Dropbox or GitHub).")),
      ol(t("Activa el respaldo continuo y haz un «Respaldar ahora» inicial.", "Turn on continuous backup and make an initial “Back up now”.")),
      ol(t("Una vez al mes, prueba «Restaurar todo» en un espacio de prueba.", "Once a month, test “Restore all” on a test workspace."))),
  ]);

  const customize = page(t("Personalizar la app", "Customize the app"), [
    ...intro(t("Personalizar la app", "Customize the app"), t("Todo lo que puedes modificar para que la app se vea y se comporte como prefieres, de lo más general a lo más fino.", "Everything you can modify so the app looks and behaves as you prefer, from the most general to the finest.")),
    ...sec(t("Nivel app: tema e idioma", "App level: theme and language"), p(t("En Ajustes eliges tema claro, oscuro o el del sistema, y entre diez temas de color. El idioma cambia entre español e inglés al instante. Estos cambios afectan a todos tus espacios.", "In Settings you choose a light theme, a dark one or the system's, and between ten color themes. The language switches between Spanish and English instantly. These changes affect all your workspaces."))),
    ...sec(t("Nivel app: atajos", "App level: shortcuts"), p(t("Cada atajo se reasigna en Ajustes: pulsa el atajo, teclea la nueva combinación y listo. Si choca con otro, la app te avisa.", "Each shortcut is reassigned in Settings: press the shortcut, type the new combination and done. If it clashes with another, the app warns you."))),
    ...sec(t("Nivel espacio", "Workspace level"), p(t("Cada espacio puede tener su nombre, su color de avatar y su propia carpeta. Desde «Gestionar espacios» los renombras, cambias su aspecto o eliges cuál es el predeterminado para la captura rápida.", "Each workspace can have its name, its avatar color and its own folder. From “Manage workspaces” you rename them, change their look or choose which one is the default for quick capture."))),
    ...sec(t("Nivel página", "Page level"), p(t("Cada página tiene ícono, portada, ancho y tamaño de texto propios, y puede usar un estilo. Cambiarlos no toca las demás páginas.", "Each page has its own icon, cover, width and text size, and can use a style. Changing them does not touch other pages."))),
    ...sec(t("Nivel bloque", "Block level"), p(t("Cada bloque admite color de texto, fondo y alineación; los bloques especiales (tabla, galería, diagrama) tienen opciones propias en su menú.", "Each block supports text color, background and alignment; special blocks (table, gallery, diagram) have their own options in their menu."))),
    ...sec(t("Ejemplo: preparar una página para compartir", "Example: preparing a page to share"),
      ol(t("Ponle un ícono y una portada desde la cabecera de la página.", "Give it an icon and a cover from the page header.")),
      ol(t("Ajusta el ancho y el tamaño del texto para que se lea cómodo.", "Adjust the width and text size so it reads comfortably.")),
      ol(t("Exporta a HTML o PDF desde «Exportar» con el aspecto «Tema actual» si quieres conservar tus colores.", "Export to HTML or PDF from “Export” with the “Current theme” look if you want to keep your colors."))),
    ...sec(t("Cuándo conviene cada nivel", "When each level fits"), p(t("Empieza por el nivel app (tema e idioma) porque se nota en todo. Deja el nivel página y bloque para cuando un documento concreto lo pida, por ejemplo una portada para una página que compartirás o un color para resaltar un aviso importante.", "Start with the app level (theme and language) because it shows everywhere. Leave the page and block levels for when a specific document needs it, for example a cover for a page you will share or a color to highlight an important notice."))),
    callout("info", t("Todo cambio es reversible: vuelve a elegir el valor anterior o usa Ctrl+Z dentro de una página.", "Every change is reversible: choose the previous value again or use Ctrl+Z inside a page.")),
  ]);

  const rootChildren = [start, workspaces, pages, editor, components, study, search, links, databases, tasks, diagrams, capture, media, style, importexport, backup, settings, settingsmap, recipes, customize, desktop, faq];
  const root: PlanPage = page({ es: "Guía completa a detalle", en: "Complete detailed guide" }, [
    ...intro({ es: `Guía de ${N}`, en: `${N} guide` }, { es: `${N} es tu cuaderno digital para estudiar y documentar temas técnicos: reúne en un solo lugar notas con bloques, fórmulas, diagramas, código que se ejecuta, tablas, bases de datos, tareas con recordatorios y tarjetas de repaso. Todo se guarda en tu propio equipo y funciona sin conexión; nada sale de él salvo los respaldos que tú configures.`, en: `${N} is your digital notebook for studying and documenting technical topics: it brings together block-based notes, formulas, diagrams, runnable code, tables, databases, tasks with reminders and review cards in one place. Everything is stored on your own computer and works offline; nothing leaves it except the backups you set up.` }),
    p(t("Esta guía es un espacio de trabajo de bienvenida que se crea la primera vez que abres la aplicación. Cada tema tiene su propia página, con una explicación de qué es, para qué sirve y cómo se usa, además de ejemplos funcionando que puedes tocar: escribe encima, marca casillas, ejecuta el código. Nada de lo que hagas aquí afecta a tus demás espacios.", "This guide is a welcome workspace created the first time you open the app. Each topic has its own page, explaining what it is, what it is for and how to use it, plus working examples you can touch: type over them, tick boxes, run the code. Nothing you do here affects your other workspaces.")),
    p(t("Puedes leerla de principio a fin o saltar al tema que necesites: el índice de abajo enlaza a todas las páginas. Si es tu primera vez, empieza por «Empieza aquí» y sigue con «Espacios de trabajo», «Páginas y barra lateral» y «El editor de bloques»; con eso ya puedes trabajar. El resto son herramientas que irás descubriendo con el tiempo.", "You can read it from start to finish or jump to the topic you need: the index below links to every page. If this is your first time, start with “Start here” and continue with “Workspaces”, “Pages and sidebar” and “The block editor”; that is enough to get working. The rest are tools you will discover over time.")),
    callout("info", t("Cuando termines de explorar, puedes eliminar este espacio desde «Gestionar espacios». Siempre podrás recuperar la guía creando otro espacio.", "When you are done exploring, you can delete this workspace from “Manage workspaces”. You can always get the guide back by creating another workspace.")),
    ...sec(t("Índice de temas", "Topic index"), ...index(rootChildren)),
  ], rootChildren);
  const count = (x: PlanPage): number => 1 + x.children.reduce((n, c) => n + count(c), 0);
  return { root, assets, report: { source: "markdown", imported: [], approximated: [], omitted: [], brokenLinks: [] }, pageCount: count(root) };
}
