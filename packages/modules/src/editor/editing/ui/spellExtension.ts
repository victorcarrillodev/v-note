/** Une el corrector (`@vnote/modules/spellcheck`) con el editor de bloques como una extensión más. */
import { createExtension } from "@blocknote/core";
import { maskCode, type SpellSession } from "@vnote/modules/spellcheck";
import { spellPlugin, type SpellHit } from "@vnote/modules/spellcheck/ui";
import { tokenize } from "./code/tokenize";

export function spellExtension(session: SpellSession, onMenu: (hit: SpellHit) => void) {
  const plugin = spellPlugin({
    check: (text) => session.analyze(text),
    maskCode: (text, language) => maskCode(text, tokenize(text, language)),
    onMisspelledMenu: onMenu,
    autoCorrect: () => session.autoCorrect(),
  });
  return createExtension({ key: "vnSpell", prosemirrorPlugins: [plugin] });
}
