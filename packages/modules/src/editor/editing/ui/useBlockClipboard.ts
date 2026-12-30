import { createContext, useContext, type ClipboardEvent as ReactClipboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import type { Result } from "@vnote/shared";
import type { ImportedBlocks } from "@vnote/modules/content";
import { useToasts } from "@vnote/shared/feedback";
import { duplicateBlock, insertClip, pickedBlocks, placeFor, readClipboard, selectBlock, syncCaret, writeClipboard, type Clip, type ClipBlock, type Picked } from "./blockClipboard";
import type { LooseEditor } from "./looseEditor";
import { swallowClick, THRESHOLD_PX } from "./usePointerBlockDrag";

/** Lo que el shell aporta para pegar entre espacios; el editor no abre almacenes por su cuenta. */
export type WorkspaceClipboard = {
  workspaceId: string;
  /** Trae a este espacio las bases y los adjuntos que usan los bloques. `sourceId` viene del portapapeles: no es confiable. */
  importFrom?: (sourceId: string, blocks: ClipBlock[], pageId: string) => Promise<Result<ImportedBlocks<ClipBlock>>>;
};
const Ctx = createContext<WorkspaceClipboard | null>(null);
export const WorkspaceClipboardProvider = Ctx.Provider;

/** Un adjunto (SHA-256) o una base de datos: lo único que un bloque no lleva consigo. */
const NEEDS_SOURCE = /[0-9a-f]{64}|databaseId/;
/** Zonas de un bloque donde arrastrar ya significa otra cosa: escribir, mover tarjetas o dibujar en un lienzo. */
const OWN_GESTURE = 'input, textarea, select, [draggable="true"], [data-canvas-frame], [data-content-type="databaseView"]';

/** Copiar, cortar, duplicar y pegar bloques: el mismo mecanismo para el teclado, el asa y el menú (spec 018, RF-18 a RF-28). */
export function useBlockClipboard(editor: LooseEditor) {
  const { t } = useTranslation();
  const toasts = useToasts();
  const space = useContext(Ctx);
  const notify = (tone: "success" | "info", key: string, o?: Record<string, unknown>) => toasts.add({ key: "clipboard", tone, message: t(`editor.clipboard.${key}`, o) });

  /** Escribe y, solo si se escribió, quita lo cortado. */
  const take = (data: DataTransfer, picked: Picked, cut: boolean) => {
    writeClipboard(data, editor, picked, { spaceId: space?.workspaceId ?? null, databaseLabel: t("editor.blockNames.databaseView") });
    if (cut && (picked.kind === "node" || picked.kind === "whole")) editor.removeBlocks(picked.blocks.map((b) => b.id));
    else if (cut) { const { state, dispatch } = editor.prosemirrorView as EditorView; dispatch.call(editor.prosemirrorView, state.tr.deleteSelection()); }
    if (picked.kind !== "inline") notify("success", cut ? "cut" : "copied");
  };

  /** Eventos `copy` y `cut` del editor. Los campos, los paneles y las celdas sueltas siguen su camino normal. */
  const onCopy = (e: ReactClipboardEvent, cut = false) => {
    const target = e.target as Element, dom = (editor.prosemirrorView as EditorView | undefined)?.dom;
    if (!dom?.contains(target) || target.closest("input, textarea, select")) return;
    try {
      const picked = pickedBlocks(editor);
      if (picked === "foreign") { e.stopPropagation(); return; } // p. ej. la salida de un programa: la copia el navegador
      if (cut && !editor.isEditable) { e.preventDefault(); e.stopPropagation(); return; }
      if (!picked) return;
      e.preventDefault();
      e.stopPropagation();
      take(e.clipboardData, picked, cut);
    } catch {
      e.preventDefault();
      e.stopPropagation();
      notify("info", cut ? "cutFailed" : "copyFailed");
    }
  };

  /** Desde el asa o su menú. `execCommand` es la única vía que admite el formato propio en Chrome, WebKitGTK y WebView2. */
  const copyBlock = (id: string, cut = false) => {
    if (cut && !editor.isEditable) return;
    let done = false;
    const write = (e: ClipboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      take(e.clipboardData!, { kind: "node", blocks: [editor.getBlock(id)] }, cut);
      done = true;
    };
    window.addEventListener("copy", write, { capture: true, once: true });
    try {
      selectBlock(editor, id); // WebKit no copia sin una selección
      editor.focus();
      document.execCommand("copy");
      if (done && !cut) editor.setTextCursorPosition(id, "end"); // lo que se escriba después no debe reemplazar el bloque
    } catch { /* se avisa abajo */ } finally {
      window.removeEventListener("copy", write, { capture: true });
    }
    if (!done) notify("info", cut ? "cutFailed" : "copyFailed");
  };

  /** Pega lo leído. Si viene de otro espacio, primero trae lo que usa; si no se puede, pega los bloques y lo avisa. */
  const pasteBlocks = async (clip: Clip, pageId: string) => {
    try {
      const place = placeFor(editor, clip.ids);
      let { blocks } = clip;
      let warn: (() => void) | null = null;
      if (clip.spaceId && space && clip.spaceId !== space.workspaceId && NEEDS_SOURCE.test(JSON.stringify(blocks))) {
        const waiting = notify("info", "importing");
        const r = await space.importFrom?.(clip.spaceId, blocks, pageId);
        toasts.dismiss(waiting);
        if (!r?.ok) warn = () => notify("info", "importFailed");
        else {
          blocks = r.value.blocks;
          const { missingDatabases, missingAssets, flattenedProperties } = r.value;
          if (missingDatabases.length || missingAssets.length) warn = () => notify("info", "importPartial");
          else if (flattenedProperties.length) warn = () => notify("info", "importFlattened", { names: flattenedProperties.join(", ") });
        }
        if (!editor.isEditable || !editor.prosemirrorView || editor.prosemirrorView.isDestroyed) return void notify("info", "pasteFailed"); // se cerró o se bloqueó durante la espera
      }
      insertClip(editor, blocks, place);
      warn?.();
    } catch {
      notify("info", "pasteFailed");
    }
  };

  /** Pegado de lo que se copió en la app, y de cualquier texto dentro de un bloque de código. `false`: sigue el pegado normal. */
  const pasteInternal = (data: DataTransfer, pageId: string, onlyInline: boolean): boolean => {
    const view = editor.prosemirrorView as EditorView, { selection } = view.state, { $from, $to } = selection, { parent } = $from, text = data.getData("text/plain");
    let clip: Clip | null = null;
    try { clip = readClipboard(data.getData("blocknote/html"), editor); } catch { /* ilegible: se usa el HTML saneado */ }
    // El código solo admite texto, salvo que se acabe de copiar ese mismo bloque con el asa: el cursor quedó dentro, pero se quiere repetirlo.
    const repeats = clip?.kind === "node" && selection.empty && clip.ids.has(editor.getTextCursorPosition().block.id);
    if (editor.isEditable && text && selection instanceof TextSelection && $from.sameParent($to) && parent.type.spec.code && !repeats) {
      view.pasteText(text.replace(/\r\n?/g, "\n"));
      return true;
    }
    const inline = clip?.kind === "inline";
    if (!clip || inline !== onlyInline) return false;
    if (!editor.isEditable) return true;
    if (inline && parent.inlineContent && Array.isArray(clip.blocks[0]!.content)) editor.insertInlineContent(clip.blocks[0]!.content);
    else void pasteBlocks(clip, pageId);
    return true;
  };

  /** El editor lee el portapapeles antes de llamar a `pasteHandler`: si no se deja leer, se avisa aquí en vez de fallar en silencio. */
  const onPaste = (e: ReactClipboardEvent) => {
    try { e.clipboardData.getData("text/plain"); } catch {
      e.preventDefault();
      e.stopPropagation();
      notify("info", "pasteFailed");
      return;
    }
    if (!(e.target as Element).closest("input, textarea, select")) syncCaret(editor);
  };

  /** Arrastrar el ratón sobre un bloque sin texto lo señala entero; el navegador solo sabe seleccionar texto y acabaría en un clic. */
  const onMouseDown = (e: ReactMouseEvent) => {
    const start = e.target as Element, dom = (editor.prosemirrorView as EditorView | undefined)?.dom, content = start.closest(".bn-block-content");
    const block = content && dom?.contains(content) ? editor.getBlock(content.closest("[data-id]")?.getAttribute("data-id") ?? "") : undefined;
    if (e.button !== 0 || !content || !block || editor.schema.blockSchema[block.type].content !== "none") return;
    if (start.closest(OWN_GESTURE) || /grab|resize|crosshair/.test(getComputedStyle(start).cursor)) return;
    const { clientX, clientY } = e, gesture = new AbortController(), { signal } = gesture;
    const cancel = () => gesture.abort();
    window.addEventListener("dragstart", (d) => d.preventDefault(), { capture: true, signal }); // la imagen se arrastraría como archivo
    window.addEventListener("blur", cancel, { signal });
    window.addEventListener("pointercancel", cancel, { signal });
    window.addEventListener("mouseup", (up) => {
      gesture.abort();
      if (Math.hypot(up.clientX - clientX, up.clientY - clientY) < THRESHOLD_PX || !content.contains(up.target as Node)) return;
      swallowClick();
      selectBlock(editor, block.id);
      editor.focus();
    }, { signal });
  };

  return { onCopy, onPaste, onMouseDown, copyBlock, duplicateBlock: (id: string) => duplicateBlock(editor, id), pasteInternal, pasteFailed: () => notify("info", "pasteFailed") };
}
