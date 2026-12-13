import { useEffect, useState } from "react";
import { Button } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { SPELL_REVIEW_EVENT } from "../application/spellSession";
import { ReviewPanel } from "./ReviewPanel";
import { collectErrors, type SpellError } from "./spellPlugin";

/** Se abre con `SPELL_REVIEW_EVENT`, lista los errores del documento y selecciona el que se elija. */
export function SpellReviewHost({ getView }: { getView: () => EditorView | null }) {
  const { t } = useTranslation();
  const [errors, setErrors] = useState<SpellError[] | null>(null);
  useEffect(() => {
    const open = () => { const v = getView(); if (v) setErrors(collectErrors(v.state)); };
    window.addEventListener(SPELL_REVIEW_EVENT, open);
    return () => window.removeEventListener(SPELL_REVIEW_EVENT, open);
  }, [getView]);
  if (!errors) return null;
  const jump = (e: SpellError) => {
    const v = getView();
    if (!v) return;
    v.dispatch(v.state.tr.setSelection(TextSelection.create(v.state.doc, e.from, e.to)).scrollIntoView());
    v.focus();
  };
  return (
    <div className="vn-spell-review">
      <ReviewPanel errors={errors} onJump={jump} />
      <Button onClick={() => setErrors(null)}>{t("spell.panel.close")}</Button>
    </div>
  );
}
