import { useEffect, useRef } from "react";
import { Selection, type EditorState, type Transaction } from "prosemirror-state";

export type CaretEditor = {
  readonly isEditable?: boolean;
  readonly prosemirrorState?: EditorState;
  onSelectionChange?: (cb: () => void) => (() => void) | void;
  transact?: <T>(run: (tr: Transaction) => T) => T;
};

/** Lugar visible más cercano desde `pos` en un sentido; los fragmentos ocultos se saltan. */
function visibleFrom(tr: Transaction, pos: number, dir: 1 | -1): Selection | null {
  let found = Selection.findFrom(tr.doc.resolve(pos), dir);
  while (found && found.$head.parent.type.name === "codeBlock" && found.$head.parent.attrs.hidden) {
    found = Selection.findFrom(tr.doc.resolve(dir > 0 ? found.$head.after() : found.$head.before()), dir);
  }
  return found;
}

/**
 * Evita escribir en código que no se ve: si el cursor entra en el bloque, uno colapsado se expande (`expand`) y uno oculto lo pasa
 * al siguiente lugar visible en el sentido del movimiento.
 */
export function useCaretGuard(editor: CaretEditor, blockId: string, state: "visible" | "collapsed" | "hidden", expand: () => void): void {
  const last = useRef<number | null>(null);
  const onExpand = useRef(expand);
  onExpand.current = expand;
  useEffect(() => {
    if (state === "visible") return;
    let active = true;
    const guard = () => {
      const selection = editor.prosemirrorState?.selection;
      if (!active || !selection) return;
      const { $head } = selection;
      const inside = selection.empty && $head.parent.type.name === "codeBlock" && $head.node($head.depth - 1).attrs.id === blockId;
      if (!inside) { last.current = $head.pos; return; }
      if (state === "collapsed") { onExpand.current(); return; }
      if (!editor.isEditable) return;
      const back = last.current !== null && last.current > $head.pos;
      editor.transact?.((tr) => {
        const [before, after] = [tr.selection.$head.before(), tr.selection.$head.after()];
        const to = back ? visibleFrom(tr, before, -1) ?? visibleFrom(tr, after, 1) : visibleFrom(tr, after, 1) ?? visibleFrom(tr, before, -1);
        if (to) tr.setSelection(to);
      });
    };
    const off = editor.onSelectionChange?.(guard);
    // Al ocultarlo con el cursor dentro no hay cambio de selección. En una microtarea: el editor puede estar aún pintando el bloque.
    if (state === "hidden") queueMicrotask(guard);
    return () => { active = false; off?.(); };
  }, [editor, blockId, state]);
}
