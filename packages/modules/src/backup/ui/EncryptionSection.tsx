import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Keychain } from "@vnote/shared";
import { BACKUP_PASSWORD_ACCOUNT } from "@vnote/modules/backup";
import { MIN_PASSWORD_LENGTH, isPasswordLongEnough } from "../domain/crypto";
import { Button, Checkbox, Dialog, InlineAlert, Switch, TextField, ViewSection } from "@vnote/shared/design";

/**
 * Interruptor del cifrado del respaldo (RF-16, RF-17): la contraseña se pide dos veces y va solo al llavero;
 * la configuración guarda únicamente `encrypted`. Al desactivarlo la contraseña se conserva para leer lo ya cifrado.
 */
export function EncryptionSection({ encrypted, keychain, onToggle, legacyWorkspaces }: {
  encrypted: boolean;
  keychain: Keychain;
  onToggle: (on: boolean) => void;
  /** Nombres de los espacios con el respaldo antiguo por espacio a GitHub, que no se cifra. */
  legacyWorkspaces?: (() => Promise<string[]>) | undefined;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [ack, setAck] = useState(false);
  const [legacy, setLegacy] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const mismatch = pw2 !== "" && pw !== pw2;
  const tooShort = pw !== "" && !isPasswordLongEnough(pw);

  const toggle = (on: boolean) => {
    setMsg(null);
    if (!on) { onToggle(false); setMsg({ tone: "success", text: t("backupAll.encryption.disabled") }); return; }
    setPw(""); setPw2(""); setAck(false); setLegacy([]); setOpen(true);
    void legacyWorkspaces?.().then(setLegacy).catch(() => setLegacy([]));
  };

  const enable = async () => {
    setSaving(true);
    try {
      await keychain.set(BACKUP_PASSWORD_ACCOUNT, pw);
      onToggle(true);
      setOpen(false);
      setMsg({ tone: "success", text: t("backupAll.encryption.enabled") });
    } catch (e) {
      setMsg({ tone: "error", text: t("backupAll.encryption.saveFailed", { detail: e instanceof Error ? e.message : String(e) }) });
    } finally {
      setPw(""); setPw2(""); setSaving(false);
    }
  };

  return (
    <ViewSection title={t("backupAll.encryption.title")} hint={t("backupAll.encryption.hint")}>
      <Switch label={t("backupAll.encryption.toggle")} checked={encrypted} onChange={toggle} />
      {msg && <InlineAlert tone={msg.tone} onDismiss={() => setMsg(null)}>{msg.text}</InlineAlert>}
      <Dialog
        open={open}
        onOpenChange={(o) => { if (!saving) setOpen(o); }}
        title={t("backupAll.encryption.dialogTitle")}
        footer={
          <>
            <Button variant="ghost" disabled={saving} onClick={() => setOpen(false)}>{t("backupAll.encryption.cancel")}</Button>
            <Button variant="primary" loading={saving} disabled={!isPasswordLongEnough(pw) || pw !== pw2 || !ack} onClick={() => void enable()}>{t("backupAll.encryption.enable")}</Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <InlineAlert tone="warning">{t("backupAll.encryption.lostWarning")}</InlineAlert>
          <InlineAlert tone="info">{t("backupAll.encryption.manifestNotice")}</InlineAlert>
          {legacy.length > 0 && <InlineAlert tone="warning">{t("backupAll.encryption.legacyWarning", { names: legacy.join(", ") })}</InlineAlert>}
          <TextField type="password" label={t("backupAll.encryption.password")} value={pw} onChange={setPw} {...(tooShort ? { error: t("backupAll.encryption.tooShort", { min: MIN_PASSWORD_LENGTH }) } : {})} />
          <TextField type="password" label={t("backupAll.encryption.confirmPassword")} value={pw2} onChange={setPw2} {...(mismatch ? { error: t("backupAll.encryption.mismatch") } : {})} />
          <Checkbox label={t("backupAll.encryption.ackLost")} checked={ack} onChange={setAck} />
        </div>
      </Dialog>
    </ViewSection>
  );
}
