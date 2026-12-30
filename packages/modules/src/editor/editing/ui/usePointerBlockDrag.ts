import type { BlockNoteEditor } from "@blocknote/core";
import { useEffect, useRef } from "react";
import { dropTarget, type BlockRect, type DropTarget } from "../domain/dropTarget";

/** Asa de arrastre del menú lateral de BlockNote 0.57 (ver `odd/tasks/015-window-state.md`). */
const HANDLE = '.bn-side-menu [draggable="true"]';
/** Distancia mínima antes de empezar a arrastrar: un clic corto sigue siendo un clic. */
export const THRESHOLD_PX = 4;
/** Descarta, una vez, el clic que sigue a soltar un arrastre. */
export function swallowClick() {
  const swallow = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); };
  document.addEventListener("click", swallow, { capture: true, once: true });
  setTimeout(() => document.removeEventListener("click", swallow, { capture: true }), 0);
}
/** Tolerancia a los lados del editor antes de considerar que se soltó fuera. */
const SIDE_MARGIN_PX = 64;

/** Contenido visible de cada bloque (sin sus hijos), de arriba abajo, excepto el arrastrado y sus descendientes. */
function blockRects(root: ParentNode, dragged: Element | null): BlockRect[] {
  const rects: BlockRect[] = [];
  for (const outer of root.querySelectorAll<HTMLElement>(".bn-block-outer[data-id]")) {
    if (dragged?.contains(outer)) continue;
    const content = outer.querySelector(":scope > .bn-block > .bn-block-content");
    if (!content) continue;
    const r = content.getBoundingClientRect();
    rects.push({ id: outer.dataset.id!, top: r.top, bottom: r.bottom });
  }
  return rects.sort((a, b) => a.top - b.top);
}

/** Línea indicadora del destino (RF-8): un solo nodo fijo que se recoloca en cada movimiento, sin repintar React. */
function placeLine(line: HTMLElement, root: ParentNode, t: DropTarget) {
  const content = root.querySelector(`.bn-block-outer[data-id="${CSS.escape(t.id)}"] > .bn-block > .bn-block-content`);
  if (!content) return;
  const r = content.getBoundingClientRect();
  line.style.top = `${t.side === "before" ? r.top : r.bottom}px`;
  line.style.left = `${r.left}px`;
  line.style.width = `${r.width}px`;
}

/**
 * RF-7/RF-8/RF-9: reordena bloques arrastrando el asa con eventos de puntero, sin el arrastre HTML5
 * (que falla en WebKitGTK y WebView2). `blockId` es el bloque cuyo menú lateral está visible.
 * Escape o soltar fuera del editor cancelan sin tocar el documento.
 */
export function usePointerBlockDrag(editor: BlockNoteEditor<any, any, any>, blockId: string | undefined) {
  const blockRef = useRef(blockId);
  blockRef.current = blockId;

  useEffect(() => {
    const root = editor.domElement?.closest(".bn-container") ?? document;
    let drag: { id: string; startY: number; active: boolean; cancelled: boolean; target: DropTarget | null; line: HTMLElement | null } | null = null;

    /**
     * Fuera del área del editor no hay destino: soltar ahí cancela (RF-9). Se mide el contenedor (incluye el menú lateral)
     * con margen horizontal, porque el asa queda a la izquierda del texto y un arrastre vertical normal no debe cancelarse.
     */
    const outside = (e: PointerEvent) => {
      const r = (root instanceof Element ? root : editor.domElement)?.getBoundingClientRect();
      return !!r && r.width > 0 && (e.clientX < r.left - SIDE_MARGIN_PX || e.clientX > r.right + SIDE_MARGIN_PX || e.clientY < r.top || e.clientY > r.bottom);
    };

    const onDragStart = (e: DragEvent) => {
      // Se corta también la propagación: el `blockDragStart` de BlockNote no llega a empezar un arrastre HTML5 a medias.
      if ((e.target as Element | null)?.closest?.(HANDLE)) { e.preventDefault(); e.stopPropagation(); }
    };

    const onPointerDown = (e: PointerEvent) => {
      const id = blockRef.current;
      if (e.button !== 0 || !id || !(e.target as Element | null)?.closest?.(HANDLE)) return;
      drag = { id, startY: e.clientY, active: false, cancelled: false, target: null, line: null };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!drag || drag.cancelled) return;
      if (!drag.active) {
        if (Math.abs(e.clientY - drag.startY) < THRESHOLD_PX) return;
        drag.active = true;
        const line = document.createElement("div");
        line.setAttribute("data-drop-indicator", "");
        line.className = "pointer-events-none fixed z-[var(--z-menu)] h-0.5 rounded-[var(--radius-full)] bg-[var(--c-accent)]";
        document.body.append(line);
        drag.line = line;
      }
      e.preventDefault();
      const dragged = root.querySelector(`.bn-block-outer[data-id="${CSS.escape(drag.id)}"]`);
      drag.target = outside(e) ? null : dropTarget(e.clientY, blockRects(root, dragged));
      drag.line!.hidden = !drag.target;
      if (drag.target) placeLine(drag.line!, root, drag.target);
    };

    const onPointerUp = () => {
      const d = drag;
      drag = null;
      if (!d?.active) return;
      d.line?.remove();
      swallowClick(); // abriría el menú del asa
      const t = d.target;
      if (d.cancelled || !t || t.id === d.id) return;
      editor.transact(() => {
        const block = editor.getBlock(d.id);
        if (!block) return;
        editor.removeBlocks([d.id]);
        editor.insertBlocks([block], t.id, t.side);
      });
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || !drag?.active || drag.cancelled) return;
      e.preventDefault();
      e.stopPropagation();
      drag.cancelled = true;
      drag.target = null;
      drag.line?.remove();
    };

    const cancelDrag = () => {
      if (!drag) return;
      const d = drag;
      drag = null;
      d.line?.remove();
    };

    document.addEventListener("dragstart", onDragStart, true);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointermove", onPointerMove, true);
    document.addEventListener("pointerup", onPointerUp, true);
    document.addEventListener("pointercancel", cancelDrag, true);
    window.addEventListener("blur", cancelDrag);
    return () => {
      drag?.line?.remove();
      drag = null;
      document.removeEventListener("dragstart", onDragStart, true);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointermove", onPointerMove, true);
      document.removeEventListener("pointerup", onPointerUp, true);
      document.removeEventListener("pointercancel", cancelDrag, true);
      window.removeEventListener("blur", cancelDrag);
    };
  }, [editor]);
}
