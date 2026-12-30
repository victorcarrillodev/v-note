/**
 * Motor de la vista de archivo completo (spec 018 §4): un `EditorView` de ProseMirror con un `EditorState` por archivo.
 * No sabe nada de React ni de la página: la interfaz recibe avisos, consulta `fileStatus` y ejecuta los comandos de `fileCommands`.
 */
import { EditorState, Plugin, type Command, type Selection, type Transaction } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { history, redo, redoDepth, undo, undoDepth } from "prosemirror-history";
import { joinFile, type CodeFile, type CodeFragment } from "@vnote/modules/content";
import { comboFromEvent } from "@vnote/modules/settings";
import { codePlugin } from "./codeExtension";
import * as commands from "./fileCommands";
import { baseOf, docFragments, fileDoc, firstLineOf, lineIndexAt, linesOf, placeAt, type FileFragment } from "./fileModel";
import { currentMatch, cursorPlugin, fileKey, fileStatePlugin, lineCount, matchesPlugin, type FileMeta, type FileNotice, type FileViewOptions } from "./fileState";
import { indentUnit, type Indent } from "./lineEdits";

export interface FileEditorSettings {
  readonly indent: Indent;
  /** Pintar los separadores entre fragmentos. */
  readonly boundaries: boolean;
  readonly readOnly: boolean;
  /** Nombre accesible del editor e id del texto que lo describe. */
  readonly label: string;
  readonly describedBy?: string;
}

export interface FileEditorOptions extends FileEditorSettings {
  readonly labels: FileViewOptions["labels"] & { readonly completions: string };
  /** Tras cada transacción, también las que solo mueven el cursor. */
  readonly onChange: (state: EditorState) => void;
  readonly onNotice: (notice: FileNotice) => void;
  readonly onSeparator: FileViewOptions["onSeparator"];
}

export interface FileEditor {
  readonly view: EditorView;
  /** Estado nuevo para un archivo, con su propio historial. Se guarda por pestaña (`view.state`) y se muestra con `show`. `opened` se lee con `baseOf`. */
  create(fragments: readonly FileFragment[], language: string, opened?: CodeFile): EditorState;
  show(state: EditorState): void;
  /** Ejecuta un comando sobre el archivo visible; devuelve si se pudo. */
  run(command: Command): boolean;
  configure(settings: Partial<FileEditorSettings>): void;
  /** Cierra la lista de autocompletado; `true` si estaba abierta. */
  closeCompletions(): boolean;
  destroy(): void;
}

export interface FileStatus {
  /** Desde 1. */
  readonly line: number;
  readonly column: number;
  readonly lineCount: number;
  /** Índice (desde 0) del fragmento del cursor. */
  readonly fragment: number;
  readonly fragments: readonly { readonly key: string; readonly id: string | null; readonly hidden: boolean }[];
  readonly language: string;
  /** Difiere de lo abierto o de lo último que se recargó. */
  readonly changed: boolean;
  readonly matches: number;
  /** Coincidencia seleccionada, desde 1; 0 si ninguna. */
  readonly match: number;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
}

export function fileStatus(state: EditorState): FileStatus {
  const { doc, selection } = state;
  const file = fileKey.getState(state)!;
  const { index, node, start } = placeAt(doc, selection.head);
  const lines = linesOf(node);
  const offset = Math.max(0, selection.head - start);
  const line = lineIndexAt(lines, offset);
  return {
    line: firstLineOf(doc, index) + line + 1,
    column: offset - lines[line]!.from + 1,
    lineCount: lineCount(doc),
    fragment: index,
    fragments: doc.children.map(({ attrs }) => ({ key: String(attrs.key), id: attrs.id as string | null, hidden: attrs.hidden === true })),
    language: String(node.attrs.language),
    changed: !doc.content.eq(baseOf(doc).content),
    matches: file.matches.length,
    match: currentMatch(state) + 1,
    canUndo: undoDepth(state) > 0,
    canRedo: redoDepth(state) > 0,
  };
}

/** Lista final para `planCodeFile`. */
export const fileFragments = (state: EditorState): CodeFragment[] => docFragments(state.doc);
export const fileText = (state: EditorState): string => joinFile({ parts: fileFragments(state) });
export const selectedText = (state: EditorState): string => state.doc.textBetween(state.selection.from, state.selection.to, "\n");

const crossesFragments = (state: EditorState, from: number, to: number): boolean => !state.doc.resolve(from).sameParent(state.doc.resolve(to)) || state.doc.resolve(from).depth === 0;
const REDRAW: FileMeta = { redraw: true };
const plainText = (data: DataTransfer | null): string => (data?.getData("text/plain") ?? "").replace(/\r\n?/g, "\n");

export function createFileEditor(host: HTMLElement, options: FileEditorOptions): FileEditor {
  let settings: FileEditorSettings = options;
  const code = codePlugin(options.labels.completions, { indentUnit: () => indentUnit(settings.indent), wholeDocument: true });

  /** Atajo → comando. Los de solo lectura van aparte: los demás cambian el texto. */
  const viewing: Record<string, () => Command> = { "Mod+Alt+P": () => commands.toggleFold };
  const editing: Record<string, () => Command> = {
    "Mod+Z": () => undo,
    "Mod+Shift+Z": () => redo,
    "Mod+Y": () => redo,
    "Mod+/": () => commands.toggleComment,
    "Mod+Shift+/": () => commands.toggleComment, // en teclado español «/» es Shift+7
    "Mod+Shift+7": () => commands.toggleComment, // en Windows con teclado ES, Ctrl+Shift+7 suele reportar key="7"
    "Alt+ArrowUp": () => commands.moveLines(-1),
    "Alt+ArrowDown": () => commands.moveLines(1),
    "Tab": () => commands.indentMore(settings.indent),
    "Shift+Tab": () => commands.outdent(settings.indent),
    "Mod+Shift+Enter": () => commands.splitFragmentAtCursor,
    "Mod+Shift+Backspace": () => commands.joinPrevious(),
    "Alt+Shift+ArrowUp": () => commands.moveFragmentBy(-1),
    "Alt+Shift+ArrowDown": () => commands.moveFragmentBy(1),
  };

  const shortcut = (view: EditorView, event: KeyboardEvent): boolean => {
    if (event.isComposing) return false;
    // En macOS, Alt cambia la letra («π»): plegar se reconoce por la tecla física.
    const combo = event.code === "KeyP" && event.altKey && !event.shiftKey && (event.ctrlKey || event.metaKey) && !event.getModifierState("AltGraph") ? "Mod+Alt+P" : comboFromEvent(event);
    const make = combo === null ? undefined : (viewing[combo] ?? (view.editable ? editing[combo] : undefined));
    if (!make) return false;
    const command = make();
    event.preventDefault();
    if (!command(view.state, view.dispatch, view) && command === commands.toggleComment) options.onNotice({ type: "noComment" });
    return true;
  };

  const erase = (view: EditorView, event: KeyboardEvent): boolean => {
    if ((event.key !== "Backspace" && event.key !== "Delete") || event.isComposing) return false;
    const { empty, from, to, head } = view.state.selection;
    if (!empty) { view.dispatch(commands.replaceText(view.state, from, to, "")); return true; }
    const { index, node, start } = placeAt(view.state.doc, head);
    const back = event.key === "Backspace";
    if (head === (back ? start : start + node.content.size)) {
      if (back ? index > 0 : index < view.state.doc.childCount - 1) options.onNotice({ type: "boundary" });
      return true;
    }
    // Junto a un salto de línea está el número de la línea siguiente: el navegador lo borraría a él en vez del salto.
    const at = back ? head - 1 : head;
    if (node.textContent[at - start] !== "\n") return false;
    view.dispatch(commands.replaceText(view.state, at, at + 1, ""));
    return true;
  };

  const copy = (cut: boolean) => (view: EditorView, event: ClipboardEvent): boolean => {
    const { from, to, empty } = view.state.selection;
    if (empty || !event.clipboardData) return false;
    event.preventDefault();
    event.clipboardData.clearData();
    event.clipboardData.setData("text/plain", selectedText(view.state));
    if (cut && view.editable) view.dispatch(commands.replaceText(view.state, from, to, ""));
    return true;
  };

  /** Columna que conservan las flechas arriba y abajo mientras nada más mueva el cursor. */
  let goal: { at: Selection | null; column: number } = { at: null, column: 0 };

  const inputPlugin = new Plugin({
    props: {
      handleTextInput(view, from, to, text) {
        if (!crossesFragments(view.state, from, to)) return false;
        view.dispatch(commands.replaceText(view.state, from, to, text));
        return true;
      },
      handleKeyDown(view, event) {
        const { from, to } = view.state.selection;
        if (event.key === "Enter" && !event.isComposing && crossesFragments(view.state, from, to)) {
          view.dispatch(commands.replaceText(view.state, from, to, "\n"));
          return true;
        }
        const arrow = /^Arrow(Up|Left|Down|Right)$/.exec(event.key)?.[1];
        if (arrow && !event.isComposing && !event.altKey && !event.ctrlKey && !event.metaKey) {
          const { state } = view;
          const vertical = arrow === "Up" || arrow === "Down";
          const column = goal.at === state.selection ? goal.column : fileStatus(state).column - 1;
          const moved = commands.moveCaret(arrow === "Up" || arrow === "Left" ? -1 : 1, vertical, event.shiftKey, { column, wrapped: host.hasAttribute("data-wrap") })(state, view.dispatch, view);
          if (moved && vertical) goal = { at: view.state.selection, column };
          return moved;
        }
        return erase(view, event);
      },
      // El código solo admite texto: del portapapeles y del arrastre entra `text/plain`.
      handlePaste(view, event) {
        const text = plainText(event.clipboardData);
        const { from, to } = view.state.selection;
        if (text) view.dispatch(commands.replaceText(view.state, from, to, text));
        return true;
      },
      handleDrop(view, event, _slice, moved) {
        const drop = view.posAtCoords({ left: event.clientX, top: event.clientY });
        const text = plainText(event.dataTransfer);
        event.preventDefault();
        if (drop && text) view.dispatch(commands.dropText(view.state, drop.pos, text, moved));
        return true;
      },
      clipboardTextSerializer: (slice) => slice.content.textBetween(0, slice.content.size, "\n"),
      handleDOMEvents: {
        copy: copy(false),
        cut: copy(true),
        // Componer (IME, acentos) sobre una selección que cruza fragmentos: se vacía antes, para que el navegador no los una.
        compositionstart(view) {
          const { from, to } = view.state.selection;
          if (crossesFragments(view.state, from, to)) view.dispatch(commands.replaceText(view.state, from, to, ""));
          return false;
        },
      },
    },
  });

  const filePlugins = [
    code.plugin, // primero: con la lista abierta, Tab, Enter y las flechas son suyos
    new Plugin({ props: { handleDOMEvents: { keydown: shortcut } } }),
    inputPlugin,
    fileStatePlugin({ boundaries: () => settings.boundaries, labels: options.labels, onSeparator: options.onSeparator }),
    matchesPlugin(),
    cursorPlugin(),
  ];
  // El historial vive en cada estado: cada pestaña deshace lo suyo.
  const create: FileEditor["create"] = (...file) => EditorState.create({ doc: fileDoc(...file), plugins: [...filePlugins, history()] });

  const view: EditorView = new EditorView(host, {
    state: create([], "text"),
    editable: () => !settings.readOnly,
    attributes: () => ({
      class: "vn-file-code",
      role: "textbox",
      "aria-multiline": "true",
      "aria-label": settings.label,
      ...(settings.describedBy && { "aria-describedby": settings.describedBy }),
      ...(settings.readOnly && { "aria-readonly": "true" }),
      tabindex: "0",
      spellcheck: "false",
      autocapitalize: "off",
      autocorrect: "off",
    }),
    dispatchTransaction(tr: Transaction) {
      const { state, transactions } = view.state.applyTransaction(tr);
      view.updateState(state);
      const notice = transactions.length ? (tr.getMeta(fileKey) as FileMeta | undefined)?.notice : undefined;
      options.onChange(state);
      if (notice) options.onNotice(notice);
    },
  });

  return {
    view,
    create,
    // Se redibuja: las opciones pudieron cambiar mientras se veía otro archivo.
    show: (state) => {
      // Sin foco, ProseMirror no reescribe la selección del navegador y la del archivo anterior acaba tras el último fragmento:
      // Chrome la toma por el final del código y un clic ahí no movería el cursor.
      const selection = view.dom.ownerDocument.getSelection();
      if (!view.hasFocus() && selection && view.dom.contains(selection.anchorNode)) selection.removeAllRanges();
      view.updateState(state.apply(state.tr.setMeta(fileKey, REDRAW)));
      options.onChange(view.state);
    },
    run: (command) => command(view.state, view.dispatch, view),
    configure(next) {
      settings = { ...settings, ...next };
      view.dispatch(view.state.tr.setMeta(fileKey, REDRAW));
    },
    closeCompletions: code.closeCompletions,
    destroy: () => view.destroy(),
  };
}
