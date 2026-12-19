import type { BlockNoteEditor } from "@blocknote/core";
import { useEffect, useRef } from "react";
import { dropTarget, type BlockRect, type DropTarget } from "../domain/dropTarget";

/** Asa de arrastre del menú lateral de BlockNote 0.57 (ver `odd/tasks/015-window-state.md`). */
const HANDLE = '.bn-side-menu [draggable="true"]';
/** Distancia mínima antes de empezar a arrastrar: un clic corto sigue abriendo el menú del asa. */
const THRESHOLD_PX = 4;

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
 * RF-7/RF-8: reordena bloques arrastrando el asa con eventos de puntero, sin el arrastre HTML5
 * (que falla en WebKitGTK y WebView2). `blockId` es el bloque cuyo menú lateral está visible.
 */
export function usePointerBlockDrag(editor: BlockNoteEditor<any, any, any>, blockId: string | undefined) {
  const blockRef = useRef(blockId);
  blockRef.current = blockId;

  useEffect(() => {
    const root = editor.domElement?.closest(".bn-container") ?? document;
    let drag: { id: string; startY: number; active: boolean; target: DropTarget | null; line: HTMLElement | null } | null = null;

    const onDragStart = (e: DragEvent) => {
      if ((e.target as Element | null)?.closest?.(HANDLE)) e.preventDefault();
    };

    const onPointerDown = (e: PointerEvent) => {
      const id = blockRef.current;
      if (e.button !== 0 || !id || !(e.target as Element | null)?.closest?.(HANDLE)) return;
      drag = { id, startY: e.clientY, active: false, target: null, line: null };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!drag) return;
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
      drag.target = dropTarget(e.clientY, blockRects(root, dragged));
      drag.line!.hidden = !drag.target;
      if (drag.target) placeLine(drag.line!, root, drag.target);
    };

    const onPointerUp = () => {
      const d = drag;
      drag = null;
      if (!d?.active) return;
      d.line?.remove();
      // El clic que sigue al soltar abriría el menú del asa: se descarta una vez.
      const swallow = (ev: MouseEvent) => { ev.preventDefault(); ev.stopPropagation(); };
      document.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => document.removeEventListener("click", swallow, { capture: true }), 0);
      const t = d.target;
      if (!t || t.id === d.id) return;
      editor.transact(() => {
        const block = editor.getBlock(d.id);
        if (!block) return;
        editor.removeBlocks([d.id]);
        editor.insertBlocks([block], t.id, t.side);
      });
    };

    document.addEventListener("dragstart", onDragStart, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("pointermove", onPointerMove, true);
    document.addEventListener("pointerup", onPointerUp, true);
    return () => {
      drag?.line?.remove();
      drag = null;
      document.removeEventListener("dragstart", onDragStart, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("pointermove", onPointerMove, true);
      document.removeEventListener("pointerup", onPointerUp, true);
    };
  }, [editor]);
}
