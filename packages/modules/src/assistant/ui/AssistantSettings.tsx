import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, MUTED, Select, TextField, ViewSection } from "@vnote/shared/design";
import { AI_PROVIDERS, API_URLS, DEFAULT_MODELS, isCloudProvider, type AiProviderKind } from "../domain/settings";
import { useAssistant } from "./AssistantContext";

/** Ajuste «Asistente» (RF-25): proveedor (apagado por defecto), modelo y, para la API, la clave en el llavero. */
export function AssistantSettings() {
  const { t } = useTranslation();
  const a = useAssistant();
  const [key, setKey] = useState("");
  const [note, setNote] = useState<{ tone: "ok" | "warn" | "error"; text: string } | null>(null);
  if (!a.supported) return null;
  const { provider, model } = a.settings;
  const choose = (v: string) => {
    const p = v as AiProviderKind;
    a.setSettings({ provider: p, model: p === "none" ? "" : DEFAULT_MODELS[p] });
  };
  const save = async () => {
    const k = key.trim();
    if (k === "" || /\s/.test(k)) { setNote({ tone: "error", text: t("assistant.keyInvalid") }); return; }
    const persisted = await a.saveKey(k);
    setKey("");
    setNote(persisted ? { tone: "ok", text: t("assistant.keySaved") } : { tone: "warn", text: t("assistant.keyNotPersisted") });
  };
  return (
    <section role="region" aria-label={t("assistant.settingsTitle")}>
      <ViewSection title={t("assistant.settingsTitle")}>
        <div className="flex flex-col gap-3 text-[length:var(--text-ui-size)]">
          <Select label={t("assistant.provider")} value={provider} onChange={choose} options={AI_PROVIDERS.map((p) => ({ value: p, label: t(`assistant.providers.${p}`) }))} />
          <p className={MUTED}>{isCloudProvider(provider) ? t("assistant.explainApi", { host: new URL(API_URLS[provider]).host }) : t(provider === "ollama" ? "assistant.explainOllama" : "assistant.explainNone")}</p>
          {provider !== "none" && <TextField label={t("assistant.model")} value={model} onChange={(v) => a.setSettings({ provider, model: v })} />}
          {isCloudProvider(provider) && (
            <div className="flex flex-col gap-1">
              <label htmlFor="assistant-key" className="text-[length:var(--text-ui-small-size)] font-medium">{t("assistant.keyLabel")}</label>
              <div className="flex flex-wrap items-center gap-2">
                <Input key={provider} id="assistant-key" type="password" autoComplete="off" spellCheck={false} placeholder={a.hasKey ? "••••••••••••••••" : ""} value={key} onChange={(e) => { setKey(e.target.value); setNote(null); }} className="max-w-80" />
                <Button size="sm" onClick={() => void save()} disabled={key.trim() === ""}>{t("assistant.saveKey")}</Button>
                <Button size="sm" variant="ghost" disabled={!a.hasKey} onClick={() => void a.clearKey().then(() => setNote({ tone: "ok", text: t("assistant.keyCleared") }))}>{t("assistant.clearKey")}</Button>
              </div>
              {a.hasKey && <p role="status" className="text-[var(--chip-success-fg)]">{t("assistant.keyRegistered")}</p>}
              <p className={MUTED}>{a.platform === "web" ? t("assistant.keyHintWeb") : t("assistant.keyHint")}</p>
              {note && <p role={note.tone === "error" ? "alert" : "status"} className={note.tone === "error" ? "text-[var(--c-danger)]" : note.tone === "warn" ? "text-[var(--chip-warning-fg)]" : MUTED}>{note.text}</p>}
            </div>
          )}
        </div>
      </ViewSection>
    </section>
  );
}
