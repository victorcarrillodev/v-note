import { createExtension } from "@blocknote/core";
import { Plugin, PluginKey } from "prosemirror-state";

const shortcutPluginKey = new PluginKey("vn-shortcut-input");
const BRACKET_RE = /\[\[kbd:([^\]]+)\]\]$/;
const HTML_KBD_RE = /<kbd>([^<]+)<\/kbd>$/i;

/**
 * Convierte automáticamente `[[kbd:Ctrl+K]]` o `<kbd>Ctrl+K</kbd>` al terminar de escribirlo
 * en el nodo inline `shortcut`.
 */
export function shortcutExtension() {
  const plugin = new Plugin({
    key: shortcutPluginKey,
    props: {
      handleTextInput(view, from, to, text) {
        if (text !== "]" && text !== ">") return false;
        const { state } = view;
        const shortcutType = state.schema.nodes.shortcut;
        if (!shortcutType) return false;
        const $from = state.doc.resolve(from);
        if ($from.parent.type.spec.code) return false;

        const blockStart = $from.start();
        const before = state.doc.textBetween(blockStart, from, undefined, "\ufffc") + text;
        const match = before.match(BRACKET_RE) ?? before.match(HTML_KBD_RE);
        if (!match) return false;

        const keys = match[1]?.trim() ?? "";
        if (!keys) return false;

        const matchStart = from - (match[0]!.length - text.length);
        const node = shortcutType.create({ keys });
        const tr = state.tr.replaceWith(matchStart, to, node);
        view.dispatch(tr);
        return true;
      },
    },
  });
  return createExtension({ key: "vnShortcut", prosemirrorPlugins: [plugin] });
}
