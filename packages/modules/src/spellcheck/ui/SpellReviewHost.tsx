import { useCallback, useEffect, useRef, useState } from "react";
import { SidePanel } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import type { EditorView } from "prosemirror-view";
import { SPELL_REVIEW_EVENT, SPELL_WORKSPACE_EVENT, type SpellSession } from "../application/spellSession";
import { replacementFor } from "../domain/autoCorrect";
import { ReviewPanel } from "./ReviewPanel";
import { occurrencesOf, reviewFindings, showSpellError, watchSpell, type SpellError } from "./spellPlugin";
import { useSpellActions } from "./useSpellActions";

type Fix = { error: SpellError; replacement: string };

/** Panel lateral estilo Word: se abre con `SPELL_REVIEW_EVENT`, lista y permite corregir hallazgos. */
export function SpellReviewHost({ getView, session = null }: { getView: () => EditorView | null; session?: SpellSession | null }) {
  const { t } = useTranslation();
  const actions = useSpellActions(session);
  const [open, setOpen] = useState(false);
  const [startFrom, setStartFrom] = useState(0);
  const [review, setReview] = useState<{ errors: SpellError[]; checking: boolean }>({ errors: [], checking: false });
  const view = useRef(getView);
  view.current = getView;
  // Al cerrar, el foco vuelve al editor aunque el panel se abriera desde un botón; la revisión del espacio lo hereda si toma el relevo.
  const backTo = useRef<HTMLElement | null>(null);

  /** Relee los hallazgos; si son los mismos no vuelve a dibujar. */
  const reload = useCallback(() => {
    const v = view.current();
    if (!v) return;
    const next = reviewFindings(v.state);
    setReview((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  }, []);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    // Con el panel ya abierto, el propio panel oye el evento y devuelve el foco a «Cambiar por».
    const show = () => {
      const v = view.current();
      if (!v || open) return;
      backTo.current = v.dom;
      setStartFrom(v.state.selection.from);
      reload();
      setOpen(true);
    };
    const yieldToWorkspace = () => setOpen(false);
    // F7 abre la revisión, como en Word.
    const f7 = (e: KeyboardEvent) => { if (e.key === "F7") { e.preventDefault(); window.dispatchEvent(new Event(SPELL_REVIEW_EVENT)); } };
    window.addEventListener(SPELL_REVIEW_EVENT, show);
    window.addEventListener(SPELL_WORKSPACE_EVENT, yieldToWorkspace);
    window.addEventListener("keydown", f7);
    return () => {
      window.removeEventListener(SPELL_REVIEW_EVENT, show);
      window.removeEventListener(SPELL_WORKSPACE_EVENT, yieldToWorkspace);
      window.removeEventListener("keydown", f7);
    };
  }, [open, reload]);

  useEffect(() => {
    const v = open ? view.current() : null;
    if (!v) return;
    const stop = watchSpell(v, reload);
    return () => { stop(); if (!v.isDestroyed) showSpellError(v, null); };
  }, [open, reload]);

  /** Todos los cambios en una sola transacción: «Deshacer» los quita juntos. De atrás hacia adelante para no mover los que faltan. */
  const apply = (fixes: readonly Fix[]) => {
    const v = view.current();
    if (!v || fixes.length === 0) return;
    const tr = v.state.tr;
    for (const { error, replacement } of [...fixes].sort((a, b) => b.error.from - a.error.from)) tr.insertText(replacement, error.from, error.to);
    v.dispatch(tr);
  };

  return (
    <SidePanel open={open} onClose={close} title={t("spell.panel.title")} closeLabel={t("spell.panel.close")} restoreFocus={() => backTo.current ?? false}>
      <ReviewPanel
        errors={review.errors}
        checking={review.checking}
        startFrom={startFrom}
        onJump={(e) => { const v = view.current(); if (v) showSpellError(v, e); }}
        onReplace={(error, replacement) => apply([{ error, replacement }])}
        onReplaceAll={(e, replacement) => { const v = view.current(); if (v) apply(occurrencesOf(v.state, e).map((error) => ({ error, replacement: replacementFor(error.text, e.text, replacement) }))); }}
        onFixAllSafe={apply}
        onExitField={() => view.current()?.focus()}
        {...(session && actions ? {
          onIgnore: (e) => session.ignoreOnce(e.text, e.blockOffset),
          onIgnoreAll: (e) => actions.ignoreAll(e.text),
          onAdd: (e, scope) => void actions.add(e.text, scope, e.kind),
          addScopes: session.scopes(),
          resolveSuggestions: (e) => session.suggest(e.text),
        } : {})}
      />
    </SidePanel>
  );
}
