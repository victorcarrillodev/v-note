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

  // F7 abre la revisión, como en Word.
  useEffect(() => {
    const f7 = (e: KeyboardEvent) => { if (e.key === "F7") { e.preventDefault(); window.dispatchEvent(new Event(SPELL_REVIEW_EVENT)); } };
    window.addEventListener("keydown", f7);
    return () => window.removeEventListener("keydown", f7);
  }, []);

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

  const replaceAll = (e: SpellError, replacement: string) => {
    const v = getView();
    if (!v) return;
    const same = collectFindings(v.state).filter((f) => f.text === e.text && f.kind === e.kind);
    const tr = v.state.tr;
    for (const f of same.sort((a, b) => b.from - a.from)) tr.insertText(replacement, f.from, f.to);
    v.dispatch(tr);
    refreshSpell(v);
    reload();
  };

  const fixAllSafe = (fixes: Array<{ error: SpellError; replacement: string }>) => {
    const v = getView();
    if (!v || fixes.length === 0) return;
    const tr = v.state.tr;
    for (const f of [...fixes].sort((a, b) => b.error.from - a.error.from)) {
      tr.insertText(f.replacement, f.error.from, f.error.to);
    }
    v.dispatch(tr);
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
        onReplaceAll={replaceAll}
        onFixAllSafe={fixAllSafe}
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
