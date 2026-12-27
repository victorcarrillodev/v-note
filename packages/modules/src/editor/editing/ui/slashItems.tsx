import { filterSuggestionItems, insertOrUpdateBlockForSlashMenu, type BlockNoteEditor } from "@blocknote/core";
import { getDefaultReactSlashMenuItems, type DefaultReactSuggestionItem } from "@blocknote/react";
import { DIAGRAM_TEMPLATES, diagramTemplate, serializeDiagram, serializeMatrix, template2x2, TEMPLATE_IDS, templateBlocks, type TemplateId } from "@vnote/modules/content";
import { CHART_OPEN_EVENT, sampleSpec, serializeSpec, type ChartType } from "@vnote/modules/charts";
import type { ReactElement } from "react";
import { Icon } from "@vnote/shared/design";
import type { IconName } from "@vnote/shared/design";

import { columnsAround } from "./blockClipboard";
import { COLUMNS_OPEN_EVENT } from "./ColumnRow";
import { GENERATE_CARDS_EVENT } from "./study/generateCards";

type T = (key: string) => string;
/** Atajos por tipo en el menú «/» (RF-1.2). */
const CHART_SHORTCUTS: [ChartType, string[]][] = [["column", ["barras", "columnas", "bars", "column"]], ["line", ["lineas", "líneas", "line"]], ["pie", ["pastel", "pie", "circular", "dona"]], ["radar", ["radar", "poligono", "polígono", "araña"]], ["scatter", ["dispersion", "dispersión", "scatter", "puntos"]]];
type Item = DefaultReactSuggestionItem & { badge?: string };

const ico = (name: IconName): ReactElement => <Icon name={name} size={20} />;

/** Elementos propios (más allá de los de BlockNote): todos con grupo, ícono, nombre y descripción. */
function customItems(editor: BlockNoteEditor<any, any, any>, t: T): Item[] {
  const group = t("editor.customGroup");
  const at = (type: string, props?: Record<string, unknown>) => () => insertOrUpdateBlockForSlashMenu(editor as never, { type, ...(props ? { props } : {}) } as never);
  /** Inserta una gráfica (sin tipo: abre la galería) y pide abrir su panel (RF-1.2, RF-1.3). */
  const chartAt = (type?: ChartType) => () => {
    const b = insertOrUpdateBlockForSlashMenu(editor as never, { type: "chart", props: { data: type ? serializeSpec(sampleSpec(type)) : "" } } as never) as unknown as { id: string };
    setTimeout(() => window.dispatchEvent(new CustomEvent(CHART_OPEN_EVENT, { detail: { id: b.id } })), 0);
  };
  const mk = (title: string, subtext: string, aliases: string[], icon: IconName, onItemClick: () => void): Item => ({ title, subtext, aliases, group, icon: ico(icon), onItemClick });
  const template = (id: TemplateId): Item => ({
    title: t(`study.templates.${id}.title`), subtext: t(`study.templates.${id}.hint`), aliases: ["plantilla", "template"], group: t("study.templates.group"), icon: ico("note"),
    onItemClick: () => {
      const [first, ...rest] = templateBlocks(id, t) as never[];
      const inserted = insertOrUpdateBlockForSlashMenu(editor as never, first!);
      editor.insertBlocks(rest as never, inserted as never, "after");
    },
  });
  /** Inserta una fila de columnas en el lugar del bloque vacío y deja el cursor en la primera. */
  const columns = (count: 2 | 3): Item => mk(t(`columns.slash${count}`), t(`columns.hint${count}`), ["columnas", "columns", `${count}`, "layout"], "board", () => {
    const e = editor as BlockNoteEditor<any, any, any>;
    const current = e.getTextCursorPosition().block;
    const [list] = e.insertBlocks([{ type: "columnList", children: Array.from({ length: count }, () => ({ type: "column", children: [{ type: "paragraph" }] })) }] as never, current, "after");
    const text = Array.isArray(current.content) ? current.content.map((c: { text?: string }) => c.text ?? "x").join("") : "x";
    if (text === "" || text === "/") e.removeBlocks([current]);
    const first = (list as { children: { children: { id: string }[] }[] }).children[0]?.children[0];
    if (first) e.setTextCursorPosition(first.id, "start");
  });
  // Dentro de una columna, a cualquier profundidad, no se ofrecen más columnas (no se anidan): se ajustan las que hay.
  let row: string | null = null;
  try { row = columnsAround(editor, editor.getTextCursorPosition().block.id); } catch { /* sin cursor de texto */ }
  const adjust = mk(t("columns.slashAdjust"), t("columns.hintAdjust"), ["columnas", "columns", "ancho", "width", "layout"], "board", () => {
    setTimeout(() => window.dispatchEvent(new CustomEvent(COLUMNS_OPEN_EVENT, { detail: { id: row, focus: true } })), 0);
  });
  return [
    ...(row ? [adjust] : [columns(2), columns(3)]),
    mk(t("study.equation.slash"), t("study.equation.hint"), ["ecuacion", "ecuación", "formula", "fórmula", "latex", "katex", "math"], "equation", at("equation")),
    mk(t("study.math.slash"), t("study.math.hint"), ["ecuacion en linea", "ecuación en línea", "inline", "formula en linea", "latex", "$"], "equation", () => (editor as BlockNoteEditor<any, any, any>).insertInlineContent([{ type: "math", props: { formula: "" } }, " "] as never)),
    mk(t("editor.shortcut.slash"), t("editor.shortcut.hint"), ["atajo", "shortcut", "kbd", "tecla", "combinacion", "combinación"], "keyboard", () => (editor as BlockNoteEditor<any, any, any>).insertInlineContent([{ type: "shortcut", props: { keys: "" } }, " "] as never)),
    mk(t("study.cards.slash"), t("study.cards.hint"), ["generar tarjetas", "tarjetas", "flashcards", "anki", "repaso"], "flashcard", () => { window.dispatchEvent(new Event(GENERATE_CARDS_EVENT)); }),
    mk(t("study.mermaid.slash"), t("study.mermaid.hint"), ["mermaid", "diagrama de texto", "secuencia", "uml"], "graph", at("mermaid")),
    mk(t("study.card.slash"), t("study.card.hint"), ["flashcard", "tarjeta", "repaso", "anki"], "flashcard", at("flashcard")),
    mk(t("editor.callout"), t("editor.calloutHint"), ["aviso", "callout", "nota"], "tip", at("callout")),
    mk(t("task.slash"), t("task.slashHint"), ["tarea", "task", "pendiente", "recordatorio", "todo"], "task", at("task")),
    mk(t("embed.slash"), t("embed.slashHint"), ["base", "database", "tabla", "vista", "tablero"], "database", at("databaseView")),
    mk(t("charts.slash"), t("charts.slashHint"), ["grafica", "gráfica", "chart", "graph", "barras", "lineas", "pastel", "radar", "estadistica"], "database", chartAt()),
    ...CHART_SHORTCUTS.map(([type, aliases]) => mk(`${t("charts.block")}: ${t(`charts.types.${type}`)}`, t("charts.slashHint"), aliases, "database", chartAt(type))),
    mk(t("diagram.slash"), t("diagram.slashHint"), ["diagrama", "flujo", "flowchart", "diagram"], "graph", at("diagram")),
    // Atajos curados (spec 017, RF-19): solo las plantillas más pedidas; el resto se elige en la galería del bloque «Diagrama de flujo» vacío.
    ...DIAGRAM_TEMPLATES.filter((id) => SLASH_TEMPLATES.includes(id)).map((id) => mk(t(`diagram.templates.${id}.slash`), t(`diagram.templates.${id}.hint`), ["plantilla", "template", ...({ flow: ["flujo", "flowchart"], er: ["er", "entidad", "relacion", "base de datos"], uml: ["uml", "clases", "clase"], usecase: ["uml", "casos de uso", "actor", "use case"], state: ["uml", "estados", "state"], activity: ["uml", "actividad", "activity"], automataDfa: ["automata", "afd", "dfa", "estados"], memoryStackHeap: ["memoria", "pila", "stack", "heap", "monticulo"], clientServer: ["cliente", "servidor", "red", "client", "server"], binaryTree: ["arbol", "binario", "bst", "tree"], conceptMap: ["mapa conceptual", "concepto", "concept map"], venn2: ["venn", "conjuntos", "sets"], venn3: ["venn", "conjuntos", "sets"], cycle: ["ciclo", "pdca", "cycle"], pyramid: ["piramide", "niveles", "pyramid"], causeEffect: ["causa", "efecto", "ishikawa", "espina", "cause"] }[id])], "graph", at("diagram", { data: serializeDiagram(diagramTemplate(id, t)) }))),
    mk(t("organizer.mindmap.slash"), t("organizer.mindmap.hint"), ["mapa", "mental", "mindmap", "ideas"], "graph", at("mindmap")),
    mk(t("organizer.orgchart.slash"), t("organizer.orgchart.hint"), ["organigrama", "orgchart", "jerarquia"], "graph", at("orgchart")),
    mk(t("organizer.timeline.slash"), t("organizer.timeline.hint"), ["linea", "tiempo", "timeline", "cronologia"], "time", at("timeline")),
    mk(t("organizer.matrix.slash"), t("organizer.matrix.hint"), ["matriz", "matrix", "2x2", "cuadrante"], "database", at("matrix", { data: serializeMatrix(template2x2()) })),
    mk(t("toc.slash"), t("toc.slashHint"), ["indice", "índice", "toc", "contenido", "tabla de contenidos"], "toc", at("toc")),
    mk(t("gallery.slash"), t("gallery.slashHint"), ["galeria", "galería", "gallery", "imagenes", "imágenes", "fotos", "carrusel", "mosaico"], "image", at("gallery")),
    mk(t("editor.linkCard"), t("editor.linkCardHint"), ["enlace", "link", "url", "tarjeta", "liga", "marcador", "bookmark"], "link", at("linkCard")),
    mk(t("weblinks.slashEmbed"), t("weblinks.slashHint"), ["embed", "incrustar", "video", "youtube", "vimeo", "mapa", "figma", "loom", "liga"], "link", at("embed")),
    // Cornell trae columnas: dentro de una columna no se ofrece (no se anidan).
    ...TEMPLATE_IDS.filter((id) => id !== "cornell" || !row).map(template),
  ];
}

/** Menú «/»: elementos de BlockNote + propios, filtrados; sin coincidencias, un único aviso que no hace nada (RF-5.4). */
export const SLASH_TEMPLATES: readonly (typeof DIAGRAM_TEMPLATES)[number][] = ["flow", "er", "uml", "state", "automataDfa", "conceptMap"];

export function buildSlashItems(editor: BlockNoteEditor<any, any, any>, t: T, query: string): Item[] {
  const all = [...getDefaultReactSlashMenuItems(editor as never), ...customItems(editor, t)] as Item[];
  const found = filterSuggestionItems(all, query) as Item[];
  if (found.length > 0) return found;
  return [{ title: t("editor.noResults"), subtext: "", aliases: [], group: t("editor.noResultsGroup"), icon: ico("search"), onItemClick: () => {} }];
}
