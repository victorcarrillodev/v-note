import { useCallback, useEffect, useState } from "react";
import { SidePanel } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { SPELL_REVIEW_EVENT, type SpellSession } from "../application/spellSession";
import { ReviewPanel } from "./ReviewPanel";
import { collectFindings, refreshSpell, type SpellError } from "./spellPlugin";

/** Panel lateral estilo Word: se abre con `SPELL_REVIEW_EVENT`, lista y permite corregir hallazgos. */
export function SpellReviewHost({ getView, session }: { getView: () => EditorView | null; session?: SpellSession | null }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [errors, setErrors] = useState<SpellError[]>([]);

  const reload = useCallback(() => {
    const v = getView();
    if (v) setErrors(collectFindings(v.state));
  }, [getView]);

  useEffect(() => {
    const onOpen = () => {
      const v = getView();
      if (!v) return;
      setErrors(collectFindings(v.state));
      setOpen(true);
    };
    window.addEventListener(SPELL_REVIEW_EVENT, onOpen);
    return () => window.removeEventListener(SPELL_REVIEW_EVENT, onOpen);
  }, [getView]);

  useEffect(() => {
    if (!open) return;
    const id = setInterval(reload, 350);
    return () => clearInterval(id);
  }, [open, reload]);

  const jump = (e: SpellError) => {
    const v = getView();
    if (!v) return;
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, e.from, e.to)).scrollIntoView());
    v.focus();
  };

  const replace = (e: SpellError, replacement: string) => {
    const v = getView();
    if (!v) return;
    v.dispatch(v.state.tr.insertText(replacement, e.from, e.to));
    refreshSpell(v);
    reload();
  };

  const runSessionAction = async (fn: () => void | Promise<void>) => {
    await fn();
    const v = getView();
    if (v) refreshSpell(v);
    reload();
  };

  return (
    <SidePanel open={open} onClose={() => setOpen(false)} title={t("spell.panel.title")} closeLabel={t("spell.panel.close")}>
      <ReviewPanel
        errors={errors}
        onJump={jump}
        onReplace={replace}
        {...(session ? {
          onIgnore: (e) => { void runSessionAction(() => session.ignoreOnce(e.text)); },
          onIgnoreAll: (e) => { void runSessionAction(() => session.ignoreInPage(e.text)); },
          onAdd: (e) => { void runSessionAction(() => session.add(e.text)); },
          resolveSuggestions: (e) => session.suggest(e.text),
        } : {})}
      />
    </SidePanel>
  );
}
