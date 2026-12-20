import { createContext, useContext } from "react";
import type { DiagramFlashcardPort } from "@vnote/modules/diagrams";

/** Puerto de tarjetas del bloque actual (spec 017, RF-22): lo aporta el esquema del editor y lo usan todos los diagramas. */
const Ctx = createContext<DiagramFlashcardPort | undefined>(undefined);
export const DiagramCardsProvider = Ctx.Provider;
export const useDiagramCards = (): DiagramFlashcardPort | undefined => useContext(Ctx);
