import * as T from "@radix-ui/react-tooltip";
import { useRef, useState, type ReactNode } from "react";
import { isReturningFocus } from "./returnFocus";

/** Compatibilidad: cada `Tooltip` lleva su propio proveedor (500 ms con ratón; con foco por teclado, al instante), así que este envoltorio es opcional. */
export function TooltipProvider({ children }: { children: ReactNode }) {
  return <T.Provider delayDuration={500} skipDelayDuration={200}>{children}</T.Provider>;
}

/** Descripción corta de un control, normalmente solo de ícono. Nunca contiene información esencial. */
export function Tooltip({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pressed = useRef(false);
  return (
    <T.Provider delayDuration={500} skipDelayDuration={200}>
    {/* Con el botón apretado no sale: taparía lo que se arrastra y Esc lo cerraría a él en vez de cancelar el arrastre. */}
    <T.Root open={open} onOpenChange={(o) => setOpen(o && !pressed.current)}>
      <T.Trigger
        asChild
        onFocus={(e) => { if (isReturningFocus()) e.preventDefault(); }}
        onPointerDown={() => {
          pressed.current = true;
          setOpen(false);
          const reset = () => { pressed.current = false; };
          window.addEventListener("pointerup", reset, { once: true });
          window.addEventListener("pointercancel", reset, { once: true });
        }}
        onPointerUp={() => { pressed.current = false; }}
        onPointerLeave={() => { pressed.current = false; }}
      >{children}</T.Trigger>
      <T.Portal>
        <T.Content
          sideOffset={4}
          // Sobre los diálogos y sus popovers (+5), bajo los avisos: con `--z-tooltip` quedaría detrás de un modal.
          className="z-[calc(var(--z-dialog)+8)] rounded-[var(--radius-base)] bg-[var(--c-text)] px-2 py-1 text-[length:var(--text-note-size)] text-[var(--c-canvas)]"
        >
          {label}
        </T.Content>
      </T.Portal>
    </T.Root>
    </T.Provider>
  );
}
