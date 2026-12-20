// Plantillas de página (spec 015, RF-19): bloques puros, sin editor. Los textos llegan traducidos por `t` (claves `study.templates.*`).
import { newId } from "@vnote/shared";
import type { Block, Inline, InlineText, Styles } from "../../blocks/domain/types";

type T = (key: string) => string;
type TemplateTable = { type: "tableContent"; headerRows: number; rows: { cells: InlineText[][] }[] };
/** Bloque en el formato parcial que acepta el editor (contenido como texto, tramos o tabla). */
export type TemplateBlock = { type: string; props?: Record<string, unknown>; content?: string | InlineText[] | TemplateTable; children?: TemplateBlock[] };
export const TEMPLATE_IDS = ["classNotes", "cornell", "paper", "algorithm", "comparison"] as const;
export type TemplateId = (typeof TEMPLATE_IDS)[number];

const run = (text: string, styles: Styles = {}): InlineText => ({ type: "text", text, styles });

/** Bloques de cada plantilla de estudio, en el idioma de la interfaz: secciones con guía y contenido de ejemplo para sobrescribir. */
export function templateBlocks(id: TemplateId, t: T): TemplateBlock[] {
  const x = (key: string) => t(`study.templates.${key}`);
  const h = (key: string): TemplateBlock => ({ type: "heading", props: { level: 2 }, content: x(key) });
  const hint = (key: string): TemplateBlock => ({ type: "paragraph", content: [run(x(key), { italic: true, textColor: "gray" })] });
  const intro = (key: string, variant = "info"): TemplateBlock => ({ type: "callout", props: { variant }, content: x(key) });
  const item = (type: string, key: string): TemplateBlock => ({ type, content: x(key) });
  const labeled = (type: string, key: string): TemplateBlock => ({ type, content: [run(`${x(key)}: `, { bold: true })] });
  const row = (cells: string[]) => ({ cells: cells.map((c) => (c ? [run(c)] : [])) });
  const table = (rows: string[][]): TemplateBlock => ({ type: "table", content: { type: "tableContent", headerRows: 1, rows: rows.map(row) } });
  const column = (...children: TemplateBlock[]): TemplateBlock => ({ type: "column", children });
  const keys = (...names: string[]) => names.map(x);

  if (id === "classNotes") {
    return [
      intro("classIntro"),
      h("goal"), hint("goalHint"),
      h("keyIdeas"), item("bulletListItem", "idea1"), item("bulletListItem", "idea2"),
      h("concepts"), table([keys("concept", "definition", "example"), ["", "", ""], ["", "", ""]]),
      h("examples"), hint("examplesHint"), { type: "codeBlock", props: { language: "text" }, content: "" },
      h("doubts"), item("checkListItem", "doubt1"),
      h("summary"), intro("summaryHint", "success"),
      h("selfTest"), hint("selfTestHint"), { type: "flashcard" },
    ];
  }
  if (id === "cornell") {
    return [
      intro("cornellIntro"),
      { type: "columnList", children: [
        column(h("cues"), hint("cuesHint"), item("bulletListItem", "cue1")),
        column(h("notes"), hint("notesHint"), item("bulletListItem", "idea1"), item("bulletListItem", "idea2")),
      ] },
      h("summary"), intro("cornellSummaryHint", "success"),
      h("selfTest"), { type: "flashcard" },
    ];
  }
  if (id === "paper") {
    return [
      intro("paperIntro"),
      h("question"), hint("questionHint"),
      h("method"), hint("methodHint"),
      h("results"), item("bulletListItem", "result1"), item("bulletListItem", "result2"),
      h("contributions"), item("bulletListItem", "contribution1"),
      h("limitations"), item("bulletListItem", "limitation1"),
      h("quotes"), item("quote", "quote1"),
      h("opinion"), hint("opinionHint"),
      h("selfTest"), { type: "flashcard" },
    ];
  }
  if (id === "algorithm") {
    return [
      intro("algorithmIntro"),
      h("problem"), hint("problemHint"),
      table([keys("part", "description"), [x("input"), ""], [x("output"), ""], [x("constraints"), ""]]),
      h("idea"), item("numberedListItem", "step1"), item("numberedListItem", "step2"), item("numberedListItem", "step3"),
      h("diagram"), { type: "mermaid", props: { code: x("flow") } },
      h("code"), { type: "codeBlock", props: { language: "python" }, content: x("skeleton") },
      h("complexity"), table([keys("case", "time", "space"), [x("best"), "O( )", "O( )"], [x("average"), "O( )", "O( )"], [x("worst"), "O( )", "O( )"]]),
      { type: "equation", props: { formula: "T(n) = 2\\,T\\left(\\frac{n}{2}\\right) + O(n) = O(n \\log n)" } },
      hint("recurrenceHint"),
      h("edgeCases"), item("checkListItem", "edge1"), item("checkListItem", "edge2"), item("checkListItem", "edge3"),
      h("selfTest"), { type: "flashcard" },
    ];
  }
  return [
    intro("comparisonIntro"),
    h("structures"),
    table([
      keys("structure", "access", "search", "insert", "delete"),
      [x("array"), "O(1)", "O(n)", "O(n)", "O(n)"],
      [x("linkedList"), "O(n)", "O(n)", "O(1)", "O(1)"],
      [x("stack"), "O(n)", "O(n)", "O(1)", "O(1)"],
      [x("queue"), "O(n)", "O(n)", "O(1)", "O(1)"],
      [x("hashTable"), "—", "O(1)", "O(1)", "O(1)"],
      [x("tree"), "O(log n)", "O(log n)", "O(log n)", "O(log n)"],
    ]),
    hint("complexityNote"),
    h("whenToUse"),
    ...["array", "linkedList", "stack", "queue", "hashTable", "tree"].map((k): TemplateBlock => ({ type: "bulletListItem", content: [run(`${x(k)}: `, { bold: true }), run(x(`${k}Use`))] })),
    h("decision"), labeled("paragraph", "chosen"), labeled("paragraph", "because"),
  ];
}

const inline = (c: string | InlineText[]): Inline[] => (typeof c === "string" ? (c === "" ? [] : [run(c)]) : c);

/** Bloques canónicos de la plantilla (con ids nuevos), listos para guardarse como el documento de una página nueva. */
export function templatePage(id: TemplateId, t: T): Block[] {
  const toBlock = (b: TemplateBlock): Block => ({
    id: newId(),
    type: b.type,
    props: b.props ?? {},
    content: b.content === undefined ? undefined : typeof b.content === "object" && !Array.isArray(b.content) ? { type: "table", headerRows: b.content.headerRows, rows: b.content.rows.map((r) => r.cells) } : inline(b.content),
    children: (b.children ?? []).map(toBlock),
  });
  return templateBlocks(id, t).map(toBlock);
}
