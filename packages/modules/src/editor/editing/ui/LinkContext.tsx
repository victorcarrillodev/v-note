import { createContext, useContext } from "react";
import type { LinkTarget } from "@vnote/modules/content";

/** Lo que una mención necesita de la aplicación: ver a qué apunta ahora, abrirla y, si está en la papelera, restaurarla. */
export type LinkApi = {
  resolve(pageId: string): Promise<LinkTarget>;
  open(pageId: string): void;
  restore(pageId: string): Promise<void>;
  /** Busca páginas por título (para elegir a cuál enlazar). */
  /** Crea una subpágina de la página actual con ese título, sin abrirla. */
  createSubpage?(title: string): Promise<{ id: string; title: string } | null>;
  find?(query: string): Promise<{ id: string; title: string }[]>;
};
const Ctx = createContext<LinkApi | null>(null);
export const LinkProvider = Ctx.Provider;
export const useLinks = (): LinkApi | null => useContext(Ctx);
