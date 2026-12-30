import * as P from "@radix-ui/react-popover";
import { useRef, type ReactNode } from "react";
import { returnFocus } from "./returnFocus";

/** Popover con detección de colisiones (se voltea y desplaza), Escape y devolución de foco. Máximo 360 px. */
export function Popover({ trigger, children, align = "start", open, onOpenChange, onCloseAutoFocus, wide = false }: { wide?: boolean; trigger: ReactNode; children: ReactNode; align?: "start" | "center" | "end"; open?: boolean; onOpenChange?: (o: boolean) => void; onCloseAutoFocus?: (e: Event) => void }) {
  const button = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  // El foco vuelve sin abrir el tooltip del botón, que se quedaría el siguiente Escape.
  const giveBack = (e: Event) => {
    onCloseAutoFocus?.(e);
    if (e.defaultPrevented) return;
    e.preventDefault();
    returnFocus(button.current, e.currentTarget as Element);
  };
  const onInteractOutside = (e: Event) => {
    const target = e.target as Element | null;
    if (target?.closest?.("[data-toast-viewport]")) { e.preventDefault(); return; }
    const pop = target?.closest?.("[data-pop], [data-radix-popper-content-wrapper]");
    // Solo conserva este popover cuando el objetivo vive en un popover/menú abierto encima (montado después en el DOM).
    if (pop && content.current && (content.current.compareDocumentPosition(pop) & Node.DOCUMENT_POSITION_FOLLOWING)) {
      e.preventDefault();
    }
  };
  // Sobre los diálogos, bajo los menús que se abren dentro (+10) y bajo los avisos (`--z-toast`): con `--z-menu` quedaría detrás de un modal.
  return (
    <P.Root {...(open !== undefined ? { open } : {})} {...(onOpenChange ? { onOpenChange } : {})}>
      <P.Trigger asChild ref={button}>{trigger}</P.Trigger>
      <P.Portal>
        <P.Content ref={content} data-pop sideOffset={4} align={align} collisionPadding={8} onCloseAutoFocus={giveBack} onInteractOutside={onInteractOutside} className={`z-[calc(var(--z-dialog)+5)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto ${wide ? "max-w-[calc(100vw-1rem)]" : "max-w-[var(--size-popover-max)]"} rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-3 text-[length:var(--text-ui-size)] text-[var(--c-text)] shadow-[var(--elevation-3)]`}>
          {children}
        </P.Content>
      </P.Portal>
    </P.Root>
  );
}
