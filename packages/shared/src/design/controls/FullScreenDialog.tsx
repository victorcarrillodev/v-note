import * as D from "@radix-ui/react-dialog";
import { useEffect, useRef, type ReactNode } from "react";
import { registerModal } from "./modalStack";
import { returnFocus } from "./returnFocus";

/**
 * Vista modal que ocupa toda la ventana (editor de archivo completo): foco atrapado y devuelto, fondo inerte y Escape para cerrar. El contenido pone su propia barra y su botón de cerrar.
 * - `title` es el nombre accesible; no se ve.
 * - `onEscapeKeyDown` llega antes que a cualquier control de dentro: con `preventDefault()` la vista no se cierra. Los menús y popovers abiertos se cierran solos antes.
 * - `returnFocusTo` dice a dónde vuelve el foco si quien abrió la vista puede haber desaparecido.
 * - Las teclas no salen de la vista: los atajos globales no actúan sobre la página tapada.
 */
export function FullScreenDialog({ open, onOpenChange, title, children, onEscapeKeyDown, returnFocusTo }: {
  open: boolean; onOpenChange: (o: boolean) => void; title: string; children: ReactNode; onEscapeKeyDown?: (e: KeyboardEvent) => void; returnFocusTo?: () => HTMLElement | null;
}) {
  // Radix solo devuelve el foco a un <Trigger>; aquí la vista se abre desde fuera, así que se recuerda quién la abrió.
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) opener.current = document.activeElement as HTMLElement | null;
  wasOpen.current = open;
  useEffect(() => (open ? registerModal() : undefined), [open]);
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Content
          data-fullscreen-dialog
          data-fade-in
          aria-describedby={undefined}
          {...(onEscapeKeyDown ? { onEscapeKeyDown } : {})}
          // Ocupa toda la ventana: lo único «fuera» son avisos y listas flotantes, y usarlos no la cierra.
          onInteractOutside={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => { e.preventDefault(); returnFocus(returnFocusTo ? returnFocusTo() : opener.current, e.currentTarget as Element); }}
          onKeyDown={(e) => e.stopPropagation()}
          className="fixed inset-0 z-[var(--z-dialog)] flex flex-col bg-[var(--c-canvas)] text-[length:var(--text-ui-size)] text-[var(--c-text)] outline-none"
        >
          <D.Title className="sr-only">{title}</D.Title>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
