import { useState } from "react";
import { useTranslation } from "react-i18next";
import { newId } from "@vnote/shared";
import type { Property, SelectOption } from "@vnote/modules/content";
import { Dropdown, IconButton, INPUT, type ChipTone } from "@vnote/shared/design";

export const OPTION_TONES: ChipTone[] = ["neutral", "info", "success", "warning", "error"];
export const toneOf = (o: SelectOption | undefined): ChipTone => OPTION_TONES.find((t) => t === o?.color) ?? "neutral";

const taken = (options: SelectOption[], name: string, exceptId?: string) => options.some((o) => o.id !== exceptId && o.name.trim().toLowerCase() === name.toLowerCase());

/** Campo para crear una opción: Enter la añade. Devuelve la opción creada a quien quiera marcarla. */
export function NewOption({ options, onCreate }: { options: SelectOption[]; onCreate: (option: SelectOption) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const add = () => {
    const n = name.trim();
    if (n === "" || taken(options, n)) return;
    onCreate({ id: newId(), name: n, color: OPTION_TONES[options.length % OPTION_TONES.length]! });
    setName("");
  };
  return (
    <input aria-label={t("databases.newOption")} placeholder={t("databases.newOption")} value={name} onChange={(e) => setName(e.target.value)}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} className={INPUT} />
  );
}

/** Opciones de una columna de selección. Las de «Estado» no se borran aquí: sus tarjetas se reubican desde el tablero. */
export function OptionsEditor({ prop, onChange }: { prop: Property; onChange: (options: SelectOption[]) => void }) {
  const { t } = useTranslation();
  const options = prop.config.options ?? [];
  const [confirming, setConfirming] = useState<string | null>(null);
  const patch = (id: string, p: Partial<SelectOption>) => onChange(options.map((o) => (o.id === id ? { ...o, ...p } : o)));
  const rename = (o: SelectOption, input: HTMLInputElement) => {
    const n = input.value.trim();
    if (n === "" || taken(options, n, o.id)) { input.value = o.name; return; }
    if (n !== o.name) patch(o.id, { name: n });
  };
  return (
    <div role="group" aria-label={t("databases.optionsTitle")} className="flex flex-col gap-1">
      <span className="text-[length:var(--text-ui-small-size)] font-semibold">{t("databases.optionsTitle")}</span>
      {options.map((o) => (
        <div key={o.id} className="flex items-center gap-1">
          <input key={o.name} aria-label={t("databases.optionName", { name: o.name })} defaultValue={o.name} className={`${INPUT} min-w-0 flex-1`}
            onBlur={(e) => rename(o, e.currentTarget)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); rename(o, e.currentTarget); } }} />
          <Dropdown size="sm" aria-label={t("databases.optionColor", { name: o.name })} value={toneOf(o)} onChange={(e) => patch(o.id, { color: e.target.value })}>
            {OPTION_TONES.map((tone) => <option key={tone} value={tone}>{t(`databases.tone.${tone}`)}</option>)}
          </Dropdown>
          {prop.type !== "status" && (confirming === o.id
            ? <button type="button" className="text-[length:var(--text-ui-small-size)] text-[var(--c-danger)]" aria-label={t("databases.confirmDeleteOption", { name: o.name })} onClick={() => { setConfirming(null); onChange(options.filter((x) => x.id !== o.id)); }}>{t("databases.confirm")}</button>
            : <IconButton icon="delete" label={t("databases.deleteOption", { name: o.name })} onClick={() => setConfirming(o.id)} />)}
        </div>
      ))}
      <NewOption options={options} onCreate={(o) => onChange([...options, o])} />
    </div>
  );
}
