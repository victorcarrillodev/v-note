import { useState } from "react";
import { Button } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import type { SpellError } from "./spellPlugin";

export interface ReviewPanelProps { errors: SpellError[]; onJump: (e: SpellError) => void }

export function ReviewPanel({ errors, onJump }: ReviewPanelProps) {
  const { t } = useTranslation();
  const [at, setAt] = useState(-1);
  const go = (i: number) => { setAt(i); onJump(errors[i]!); };
  const step = (d: 1 | -1) => go(at < 0 ? (d === 1 ? 0 : errors.length - 1) : (at + d + errors.length) % errors.length);
  return (
    <section aria-label={t("spell.panel.title")} className="vn-spell-panel">
      <h2>{t("spell.panel.title")}</h2>
      <p>{errors.length === 0 ? t("spell.panel.empty") : t("spell.panel.count", { count: errors.length })}</p>
      <div>
        <Button size="sm" disabled={errors.length === 0} onClick={() => step(-1)}>{t("spell.panel.prev")}</Button>
        <Button size="sm" disabled={errors.length === 0} onClick={() => step(1)}>{t("spell.panel.next")}</Button>
      </div>
      <ul>
        {errors.map((e, i) => (
          <li key={`${e.from}-${e.text}`}><Button variant={i === at ? "secondary" : "ghost"} size="sm" aria-current={i === at} aria-label={t("spell.panel.goTo", { word: e.text })} onClick={() => go(i)}>{e.text}</Button></li>
        ))}
      </ul>
    </section>
  );
}
