import { createContext } from "react";

/** Abre en la vista completa el archivo al que pertenece un bloque de código; con `settings`, con los ajustes desplegados. */
export type OpenCodeView = (blockId: string, options?: { settings?: boolean }) => void;

/** Único punto de apertura de la vista completa. Sin proveedor (`null`), el bloque no pinta ninguno de sus accesos. */
export const CodeViewContext = createContext<OpenCodeView | null>(null);
