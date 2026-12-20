import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@vnote/shared/design";
import { cards, explainCode, summarize, type AssistantLang, type CardSuggestion } from "../application/assistant";
import { useAssistant } from "./AssistantContext";
import { AssistantDialog, type AssistantTask } from "./AssistantDialog";

const langOf = (language: string): AssistantLang => (language.startsWith("en") ? "en" : "es");
const TEXT = "whitespace-pre-wrap text-[length:var(--text-note-size)] text-[var(--c-text)]";

/** Acciones del asistente para el menú de una página (RF-25). Sin proveedor no se muestra nada (RF-26). */
export function AssistantPageActions({ getText, onInsertCards }: { getText: () => Promise<string>; onInsertCards: (cards: CardSuggestion[]) => void }) {
  const { t, i18n } = useTranslation();
  const { provider } = useAssistant();
  const [summary, setSummary] = useState<AssistantTask<string> | null>(null);
  const [suggested, setSuggested] = useState<AssistantTask<CardSuggestion[]> | null>(null);
  if (!provider) return null;
  const lang = langOf(i18n.language);
  return (
    <>
      <Button size="sm" onClick={() => setSummary(() => async (signal: AbortSignal) => summarize(provider, await getText(), lang, signal))}>{t("assistant.actions.summarize")}</Button>
      <Button size="sm" onClick={() => setSuggested(() => async (signal: AbortSignal) => cards(provider, await getText(), lang, signal))}>{t("assistant.actions.cards")}</Button>
      <AssistantDialog title={t("assistant.titles.summary")} task={summary} onClose={() => setSummary(null)} copyText={(s) => s}>
        {(s) => <p className={TEXT}>{s}</p>}
      </AssistantDialog>
      <AssistantDialog title={t("assistant.titles.cards")} task={suggested} onClose={() => setSuggested(null)}
        copyText={(cs) => cs.map((c) => `${c.front} :: ${c.back}`).join("\n")}
        actions={(cs) => cs.length > 0 && <Button onClick={() => { onInsertCards(cs); setSuggested(null); }}>{t("assistant.insertCards")}</Button>}>
        {(cs) => cs.length === 0
          ? <p className={TEXT}>{t("assistant.noCards")}</p>
          : <ul className="flex list-disc flex-col gap-2 pl-5">{cs.map((c, i) => <li key={i} className={TEXT}><strong>{c.front}</strong> — {c.back}</li>)}</ul>}
      </AssistantDialog>
    </>
  );
}

/** «Explicar» en la cabecera de un bloque de código (RF-25). Sin proveedor no se muestra (RF-26). */
export function ExplainCodeButton({ getCode, language }: { getCode: () => string; language: string }) {
  const { t, i18n } = useTranslation();
  const { provider } = useAssistant();
  const [task, setTask] = useState<AssistantTask<string> | null>(null);
  if (!provider) return null;
  return (
    <>
      <Button variant="ghost" size="sm" data-explain-code onClick={() => { const code = getCode(); setTask(() => (signal: AbortSignal) => explainCode(provider, code, language, langOf(i18n.language), signal)); }}>{t("assistant.actions.explain")}</Button>
      <AssistantDialog title={t("assistant.titles.explain")} task={task} onClose={() => setTask(null)} copyText={(s) => s}>
        {(s) => <p className={TEXT}>{s}</p>}
      </AssistantDialog>
    </>
  );
}
