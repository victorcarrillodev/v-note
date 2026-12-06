import { createContext, useContext, type AnchorHTMLAttributes, type ReactNode } from "react";

type OpenExternal = (url: string) => void;
const OpenExternalCtx = createContext<OpenExternal | undefined>(undefined);

/** La plataforma (escritorio) provee cómo abrir un enlace con el sistema; sin proveedor el enlace normal funciona. */
export function OpenExternalProvider({ open, children }: { open: OpenExternal | undefined; children: ReactNode }) {
  return <OpenExternalCtx.Provider value={open}>{children}</OpenExternalCtx.Provider>;
}

/** Enlace a una página externa: en escritorio lo abre el sistema (`openExternal`); en la web, el enlace normal en otra pestaña. */
export function ExternalLink({ href, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const open = useContext(OpenExternalCtx);
  return (
    <a
      {...rest}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        onClick?.(e);
        if (open && !e.defaultPrevented) { e.preventDefault(); open(href); }
      }}
    />
  );
}
