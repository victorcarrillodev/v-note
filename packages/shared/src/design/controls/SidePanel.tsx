import * as D from "@radix-ui/react-dialog";
import { useCallback, useEffect, useRef,type ReactNode } from "react";
import { IconButton } from "./IconButton";
import { rememberOpener, returnFocus, returnTargets } from "./returnFocus";

/**
 * Panel lateral NO modal (detalle de un elemento): no atrapa el foco; Escape lo cierra y devuelve el foco a quien lo abrió, salvo que la persona ya esté en otro sitio. Entra y sale deslizándose (animaciones en `tokens.css`).
 * `restoreFocus`: falso si quien lo usa ya decidió a dónde va el foco al cerrar; un elemento, si debe volver a él y no a quien abrió.
 * Un control de dentro marcado con `data-handles-escape` se queda su Escape, sin cerrar el panel.
 */
export function SidePanel({ open, onClose, title, children, closeLabel = "Cerrar", restoreFocus }: { open: boolean; onClose: () => void; title: string; children: ReactNode; closeLabel?: string; restoreFocus?: () => boolean | HTMLElement }) {
  // Se recuerda al renderizar: un campo de dentro puede tomar el foco antes de que corran los efectos de aquí.
  const opener = useRef<ReturnType<typeof rememberOpener> | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) opener.current = rememberOpener();
  wasOpen.current = open;
  // Al salir se sigue viendo lo último: quien lo usa puede haber vaciado ya el contenido.
  const last = useRef({ title, children });
  if (open) last.current = { title, children };
  const panel = useRef<HTMLElement>(null);
  const restore = useRef(restoreFocus);
  restore.current = restoreFocus;
  const target = useCallback(() => {
    const to = restore.current?.() ?? true;
    return to === true ? opener.current?.to() ?? null : to || null;
  }, []);
  useEffect(() => {
    if (!open) return;
    return () => returnFocus(target(), panel.current);
  }, [open, target]);
  return (
    <D.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }} modal={false}>
      <D.Content
        asChild
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          // Si nadie de dentro tomó el foco, toma el relevo de un panel que se está cerrando: al desmontarse aquel, el foco se perdería.
          if (opener.current?.from?.getAttribute("data-state") === "closed") panel.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => { if ((e.target as Element | null)?.closest?.("[data-handles-escape]")) e.preventDefault(); }}
      >
        <aside ref={(el) => { panel.current = el; if (el) returnTargets.set(el, target); }} data-side-panel role="complementary" inert={!open} className="fixed right-0 top-0 z-[var(--z-dialog)] flex h-full w-[var(--size-panel-width)] max-w-full flex-col border-l border-[var(--c-border)] bg-[var(--c-sidebar)] shadow-[var(--elevation-3)] outline-none">
          <div className="flex shrink-0 items-center justify-between px-4 py-3">
            <D.Title className="text-[length:var(--text-dialog-title-size)] font-semibold text-[var(--c-text)]">{last.current.title}</D.Title>
            <IconButton icon="close" label={closeLabel} onClick={onClose} />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 text-[length:var(--text-ui-size)]">{last.current.children}</div>
        </aside>
      </D.Content>
    </D.Root>
  );
}
