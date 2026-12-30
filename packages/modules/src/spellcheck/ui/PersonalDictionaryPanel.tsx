import { useEffect, useReducer, useState } from "react";
import { Button, Dropdown, FilePicker, IconButton, Input, Menu, Tabs } from "@vnote/shared/design";
import { useUndoToast } from "@vnote/shared/feedback";
import { useTranslation } from "react-i18next";
import type { PersonalDictionary } from "../application/personalDictionary";
import type { DictionaryScope, ScopedDictionary } from "../domain/dictionaryScope";
import type { WordEntry, WordLangTag } from "../domain/wordList";

const EXPORT_NAME = "personal-dictionary.txt";
const SCOPES: readonly DictionaryScope[] = ["page", "workspace", "global"];
const MUTED = "text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]";

function downloadText(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL?.(url), 1000);
}

// FileReader y no `file.text()`: funciona también en jsdom y en WebViews antiguos.
const readText = (file: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error);
  r.readAsText(file);
});

export interface PersonalDictionaryPanelProps {
  /** El de alcance global: es el único que se importa y exporta. */
  dictionary: PersonalDictionary;
  /** Página y espacio abiertos, si los hay. */
  page?: { name: string; dictionary: ScopedDictionary };
  workspace?: { name: string; dictionary: ScopedDictionary };
  /** Para pruebas o para que la plataforma use su propio diálogo de guardado. */
  onDownload?: (text: string, fileName: string) => void;
}

export function PersonalDictionaryPanel({ dictionary, page, workspace, onDownload = downloadText }: PersonalDictionaryPanelProps) {
  const { t } = useTranslation();
  const undoable = useUndoToast();
  const [scope, setScope] = useState<DictionaryScope>("global");
  const [query, setQuery] = useState("");
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const pageWords = page?.dictionary, workspaceWords = workspace?.dictionary;
  useEffect(() => {
    const stops = [dictionary, pageWords, workspaceWords].map((d) => d?.subscribe(refresh));
    return () => { for (const stop of stops) stop?.(); };
  }, [dictionary, pageWords, workspaceWords]);

  const words: Record<DictionaryScope, ScopedDictionary | undefined> = { page: pageWords, workspace: workspaceWords, global: dictionary };
  const current = words[scope];
  const total = current?.entries().length ?? 0;
  const entries = current?.entries(query) ?? [];
  const where = scope === "page" ? page && t("spell.dict.inPage", { name: page.name }) : scope === "workspace" ? workspace && t("spell.dict.inWorkspace", { name: workspace.name }) : undefined;
  const nothing = !current
    ? t(scope === "page" ? "spell.dict.noPage" : "spell.dict.noWorkspace")
    : total > 0 ? t("spell.dict.noMatch") : t(scope === "page" ? "spell.dict.emptyPage" : scope === "workspace" ? "spell.dict.emptyWorkspace" : "spell.dict.empty");

  const remove = async (from: ScopedDictionary, { word, tag }: WordEntry) => {
    await from.remove(word);
    undoable("spell-dict-removed", t("spell.dict.removed", { word }), () => from.add(word, tag));
  };
  // Primero se agrega: si algo falla a medias, la palabra queda en los dos sitios y no en ninguno.
  const move = async (from: ScopedDictionary, to: ScopedDictionary, { word, tag }: WordEntry) => {
    await to.add(word, tag);
    await from.remove(word);
  };

  return (
    <section aria-label={t("spell.dict.title")} className="flex flex-col gap-2">
      <h3 className="text-[length:var(--text-ui-size)] font-semibold">{t("spell.dict.title")}</h3>
      <Tabs
        label={t("spell.dict.scopes")}
        value={scope}
        onChange={(v) => { setScope(v as DictionaryScope); setQuery(""); }}
        tabs={SCOPES.map((s) => { const d = words[s]; return { value: s, label: d ? `${t(`spell.dict.tabs.${s}`)} (${d.entries().length})` : t(`spell.dict.tabs.${s}`) }; })}
      />
      {where && <p className={`${MUTED} truncate`}>{where}</p>}
      {total > 0 && <Input type="search" aria-label={t("spell.dict.search")} placeholder={t("spell.dict.search")} value={query} onChange={(e) => setQuery(e.target.value)} />}
      {!current || entries.length === 0
        ? <p className={MUTED}>{nothing}</p>
        : (
          <ul className="flex flex-col gap-1">
            {entries.map((entry) => (
              <li key={entry.word} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate">{entry.word}</span>
                <Dropdown
                  size="sm"
                  aria-label={t("spell.dict.tagLabel", { word: entry.word })}
                  value={entry.tag ?? ""}
                  onChange={(e) => {
                    const next = e.target.value;
                    void current.setTag(entry.word, next ? (next as WordLangTag) : undefined);
                  }}
                >
                  <option value="">{t("spell.dict.tags.any")}</option>
                  <option value="es">{t("spell.dict.tags.es")}</option>
                  <option value="en">{t("spell.dict.tags.en")}</option>
                  <option value="tech">{t("spell.dict.tags.tech")}</option>
                </Dropdown>
                {(pageWords || workspaceWords) && (
                  <Menu
                    label={t("spell.dict.move", { word: entry.word })}
                    items={SCOPES.flatMap((s) => {
                      const to = words[s];
                      return to && s !== scope ? [{ label: t("spell.dict.moveTo", { scope: t(`spell.scope.${s}`) }), onSelect: () => void move(current, to, entry) }] : [];
                    })}
                  />
                )}
                <IconButton icon="close" label={t("spell.dict.remove", { word: entry.word })} onClick={() => void remove(current, entry)} />
              </li>
            ))}
          </ul>
        )}
      {scope === "global" && (
        <div className="flex flex-wrap gap-2">
          <FilePicker label={t("spell.dict.import")} accept=".txt,text/plain" onFiles={(fs) => { if (fs[0]) void readText(fs[0]).then((txt) => dictionary.importText(txt)); }} />
          <Button onClick={() => onDownload(dictionary.exportText(), EXPORT_NAME)}>{t("spell.dict.export")}</Button>
        </div>
      )}
    </section>
  );
}
