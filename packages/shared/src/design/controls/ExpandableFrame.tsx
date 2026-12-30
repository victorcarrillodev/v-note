import { useCallback, useEffect, useRef, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { cx } from "../cx";

const FOCUSABLE = "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex='-1'])";

/**
 * Marca como inertes los elementos hermanos de la cadena de ancestros; devuelve la función que lo deshace.
 * Dentro del editor (contenteditable) no toca nada: el editor vigila su DOM y, al ver atributos nuevos en otros
 * bloques, vuelve a dibujar la zona y desmonta el lienzo recién ampliado. Ahí basta la trampa de foco del marco.
 */
function inertRest(el: HTMLElement): () => void {
  const marked: HTMLElement[] = [];
  let node: HTMLElement | null = el;
  while (node && node !== document.documentElement) {
    const parent: HTMLElement | null = node.parentElement;
    if (!parent) break;
    if (parent.closest("[contenteditable='true']")) { node = parent; continue; }
    for (const sib of Array.from(parent.children) as HTMLElement[]) {
      if (
        sib === node ||
        sib.hasAttribute("inert") ||
        sib.hasAttribute("data-radix-popper-content-wrapper") ||
        sib.querySelector("[data-floating-menu], [data-pop], [data-radix-popper-content-wrapper]") ||
        sib.matches("script, style, link")
      ) continue;
      sib.setAttribute("inert", "");
      marked.push(sib);
    }
    node = parent;
  }
  return () => marked.forEach((m) => m.removeAttribute("inert"));
}

/**
 * Marco ampliable en el sitio (diagramas y mapas): al ampliar se coloca en posición fija sobre la ventana SIN desmontar
 * su contenido, conservando estado, selección y foco; bloquea el desplazamiento, marca el resto inerte y atrapa el foco.
 */
export function ExpandableFrame({
  ref,
  testId,
  expanded,
  onExpandedChange,
  label,
  expandedLabel,
  height,
  className,
  onKeyDown,
  dataCanvasFrame,
  children,
}: {
  ref?: Ref<HTMLDivElement>;
  testId?: string;
  expanded: boolean;
  onExpandedChange: (next: boolean) => void;
  label: string;
  expandedLabel: string;
  height?: number;
  className?: string;
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void;
  dataCanvasFrame?: boolean;
  children: ReactNode;
}) {
  const localRef = useRef<HTMLDivElement | null>(null);
  const origin = useRef<HTMLElement | null>(null);
  const setRef = useCallback((el: HTMLDivElement | null) => {
    localRef.current = el;
    if (typeof ref === "function") ref(el);
    else if (ref) (ref as { current: HTMLDivElement | null }).current = el;
  }, [ref]);

  useEffect(() => {
    if (!expanded || !localRef.current) return;
    origin.current = document.activeElement as HTMLElement | null;
    const restoreInert = inertRest(localRef.current);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) onExpandedChange(false); };
    document.addEventListener("keydown", onKey);
    const back = origin.current;
    return () => {
      document.removeEventListener("keydown", onKey);
      restoreInert();
      document.body.style.overflow = prevOverflow;
      if (back && document.contains(back)) back.focus();
    };
  }, [expanded, onExpandedChange]);

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented) return;
    // Esc con el foco dentro: un contenedor puede detener el evento antes de que llegue al documento.
    if (expanded && e.key === "Escape" && !e.nativeEvent.defaultPrevented) { onExpandedChange(false); return; }
    if (!expanded || e.key !== "Tab") return;
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (items.length === 0) return;
    const first = items[0]!, last = items[items.length - 1]!, active = document.activeElement as HTMLElement | null;
    if (!e.currentTarget.contains(active)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  };

  return (
    <div
      ref={setRef}
      data-testid={testId}
      {...(dataCanvasFrame ? { "data-canvas-frame": "" } : {})}
      data-expanded={expanded ? "" : undefined}
      role={expanded ? "dialog" : "group"}
      aria-label={expanded ? expandedLabel : label}
      {...(expanded ? { "aria-modal": true } : {})}
      onKeyDown={handleKeyDown}
      style={{ width: "100%", ...(expanded ? { position: "fixed" as const } : height !== undefined ? { height } : {}) }}
      className={cx(
        "flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] transition-colors duration-[var(--motion-fast)]",
        expanded ? "inset-0 z-[var(--z-sidebar-overlay)] rounded-none bg-[var(--c-canvas)]" : "relative",
        className,
      )}
    >
      {children}
    </div>
  );
}
