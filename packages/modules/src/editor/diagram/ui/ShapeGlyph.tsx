import type { Shape } from "@vnote/modules/content";
import { cx } from "@vnote/shared/design";
import { Icon } from "@vnote/shared/design";

const OUTLINE: Record<Exclude<Shape, "note" | "actor">, string> = {
  terminator: "h-3 w-5 rounded-[var(--radius-full)]",
  process: "h-3.5 w-5 rounded-[var(--radius-xs)]",
  decision: "h-3 w-3 rotate-45 rounded-[var(--radius-xs)]",
  io: "h-3.5 w-5 -skew-x-12 rounded-[var(--radius-xs)]",
  class: "h-4 w-4 border-t-4",
  usecase: "h-3 w-5 rounded-[50%]",
  state: "h-3.5 w-5 rounded-[var(--radius-md)]",
  initial: "h-3 w-3 rounded-[var(--radius-full)] bg-current",
  final: "h-3.5 w-3.5 rounded-[var(--radius-full)] bg-current ring-2 ring-inset ring-[var(--c-canvas)]",
  bar: "h-1 w-5 bg-current",
  entity: "h-4 w-5 border-t-4 rounded-[var(--radius-xs)]",
  cylinder: "h-4 w-4 rounded-[var(--radius-md)] border-y-4",
  cloud: "h-3.5 w-5 rounded-[var(--radius-full)] border-dashed",
  doc: "h-4 w-4 rounded-b-[var(--radius-lg)] rounded-t-[var(--radius-xs)]",
  hexagon: "h-3.5 w-5 rounded-[var(--radius-lg)]",
  queue: "h-3 w-5 rounded-r-[var(--radius-full)] rounded-l-[var(--radius-xs)]",
  doubleCircle: "h-4 w-4 rounded-[var(--radius-full)] ring-2 ring-inset ring-[var(--c-canvas)]",
  memoryCell: "h-3.5 w-5 border-l-4 rounded-[var(--radius-xs)]",
  freeText: "h-3 w-5 border-dashed",
  circle: "h-4 w-4 rounded-[var(--radius-full)]",
  pyramidLevel: "h-3.5 w-5 border-b-4",
  brace: "h-4 w-2 border-l-2 border-y-2 border-r-0",
  container: "h-4 w-5 border-dashed rounded-[var(--radius-md)]",
};

/** Miniatura de una forma del diagrama para la barra: el mismo contorno que tendrá en el lienzo, con el color del texto. */
export function ShapeGlyph({ shape }: { shape: Shape }) {
  if (shape === "note") return <Icon name="stickyNote" />;
  if (shape === "actor") return <span aria-hidden="true" data-shape-glyph={shape} className="text-[length:var(--text-ui-size)] leading-none">웃</span>;
  return <span aria-hidden="true" data-shape-glyph={shape} className={cx("block border-2 border-current", OUTLINE[shape])} />;
}
