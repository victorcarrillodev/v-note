// Rol semántico de cada figura (spec 017, RF-8): el esquema de color elegido pinta por rol, no por figura.
import type { DiagramSemanticRole } from "@vnote/shared/design";

const ROLE: Record<string, DiagramSemanticRole> = {
  terminator: "start", initial: "start", final: "end", doubleCircle: "end",
  decision: "decision",
  entity: "entity", class: "entity", cylinder: "entity", disk: "entity", server: "entity",
  container: "container",
  note: "note", freeText: "note", brace: "note",
};

/** Rol de una figura; las que no tienen uno propio cuentan como «proceso». */
export const roleForShape = (shape: string): DiagramSemanticRole => ROLE[shape] ?? "process";
