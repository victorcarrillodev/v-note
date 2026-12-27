/** Une el corrector (`@vnote/modules/spellcheck`) con el editor de bloques como una extensión más. */
import { createExtension } from "@blocknote/core";
import { maskCode, type SpellSession } from "@vnote/modules/spellcheck";
import { spellPlugin, type SpellHit } from "@vnote/modules/spellcheck/ui";
import { tokenize } from "./code/tokenize";

export function spellExtension(session: SpellSession, onMenu: (hit: SpellHit) => void) {
  const plugin = spellPlugin({
    check: (text, opts) => session.analyze(text, opts),
    maskCode: (text, language) => maskCode(text, tokenize(text, language)),
    onMisspelledMenu: onMenu,
    autoCorrect: () => session.autoCorrect(),
    primaryLang: () => session.primaryLang(),
    isAutoCorrectSuppressed: (word) => session.isAutoCorrectSuppressed(word),
    onAutoCorrectRevert: (word) => session.recordAutoCorrectRevert(word),
    blockMode: (blockId) => session.blockMode(blockId),
    isActive: () => session.langs().length > 0,
  });
  return createExtension({ key: "vnSpell", prosemirrorPlugins: [plugin] });
}
