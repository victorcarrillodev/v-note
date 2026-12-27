import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useUndoToast } from "@vnote/shared/feedback";
import type { SpellKind } from "../application/checkText";
import type { SpellSession } from "../application/spellSession";
import type { DictionaryScope } from "../domain/dictionaryScope";

/** «Agregar al diccionario» e «Ignorar todas en la página» con su aviso y «Deshacer»; iguales en el editor, los campos y el panel. */
export function useSpellActions(session: SpellSession | null) {
  const { t } = useTranslation();
  const undoable = useUndoToast();
  return useMemo(() => session && {
    add: async (word: string, scope: DictionaryScope = "global", kind?: SpellKind) => {
      const undo = await session.add(word, scope, kind);
      undoable("spell-added", t("spell.scope.added", { word, scope: t(`spell.scope.${scope}`) }), undo);
    },
    ignoreAll: (word: string) => {
      const undo = session.ignoreInPage(word);
      undoable("spell-ignored", t("spell.scope.ignored", { word }), async () => undo());
    },
  }, [session, undoable, t]);
}
