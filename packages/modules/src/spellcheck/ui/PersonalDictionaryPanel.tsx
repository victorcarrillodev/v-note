import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { PersonalDictionary } from "../application/personalDictionary";

const EXPORT_NAME = "personal-dictionary.txt";

function downloadText(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

// FileReader y no `file.text()`: funciona también en jsdom y en WebViews antiguos.
const readText = (file: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error);
  r.readAsText(file);
});

export interface PersonalDictionaryPanelProps {
  dictionary: PersonalDictionary;
  /** Para pruebas o para que la plataforma use su propio diálogo de guardado. */
  onDownload?: (text: string, fileName: string) => void;
}

export function PersonalDictionaryPanel({ dictionary, onDownload = downloadText }: PersonalDictionaryPanelProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [, setVersion] = useState(0);
  const bump = () => setVersion((v) => v + 1);
  const words = dictionary.list(query);
  const total = dictionary.list().length;
  return (
    <section aria-label={t("spell.dict.title")}>
      <h3>{t("spell.dict.title")}</h3>
      <p>{t("spell.dict.count", { count: total })}</p>
      <input type="search" aria-label={t("spell.dict.search")} placeholder={t("spell.dict.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
      {words.length === 0
        ? <p>{total === 0 ? t("spell.dict.empty") : t("spell.dict.noMatch")}</p>
        : <ul>{words.map((w) => (
            <li key={w}><span>{w}</span> <button aria-label={t("spell.dict.remove", { word: w })} onClick={() => void dictionary.remove(w).then(bump)}>×</button></li>
          ))}</ul>}
      <label>
        {t("spell.dict.import")}
        <input type="file" accept=".txt,text/plain" hidden onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void readText(file).then((txt) => dictionary.importText(txt)).then(bump);
          e.target.value = "";
        }} />
      </label>
      <button onClick={() => onDownload(dictionary.exportText(), EXPORT_NAME)}>{t("spell.dict.export")}</button>
    </section>
  );
}
