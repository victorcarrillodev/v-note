import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Keychain } from "@vnote/shared";
import type { AiFetch, AiProvider } from "../ports/AiProvider";
import { aiKeyAccount, isCloudProvider, loadAssistantSettings, saveAssistantSettings, type AssistantSettings } from "../domain/settings";
import { providerFor } from "../application/providers";

/** Lo que cada cascarón aporta: su `fetch`, el llavero (la web no guarda la clave) y la plataforma. */
export type AssistantRuntime = { platform: "desktop" | "web"; keychain: Keychain; fetch: AiFetch };
type Prefs = { get(key: string): string | null; set(key: string, value: string): unknown };

export type AssistantApi = {
  supported: boolean;
  platform: "desktop" | "web";
  settings: AssistantSettings;
  setSettings(s: AssistantSettings): void;
  hasKey: boolean;
  /** Guarda la clave en el llavero; `false` si el llavero falló (entonces solo vale en esta sesión). */
  saveKey(key: string): Promise<boolean>;
  clearKey(): Promise<void>;
  /** `null` mientras no haya proveedor configurado: sin él no se muestran acciones ni sale nada (RF-26). */
  provider: AiProvider | null;
};

const OFF: AssistantApi = { supported: false, platform: "web", settings: { provider: "none", model: "" }, setSettings: () => {}, hasKey: false, saveKey: async () => false, clearKey: async () => {}, provider: null };
const Ctx = createContext<AssistantApi>(OFF);
export const useAssistant = (): AssistantApi => useContext(Ctx);

export function AssistantProvider({ runtime, preferences, children }: { runtime: AssistantRuntime | undefined; preferences: Prefs; children: ReactNode }) {
  const [settings, setState] = useState(() => loadAssistantSettings(preferences));
  const [hasKey, setHasKey] = useState(false);
  // Llavero de la sesión si el del sistema falla (como Unsplash): la clave nunca va a preferencias ni archivos.
  const [sessionKeys, setSessionKeys] = useState<Record<string, string>>({});
  const account = isCloudProvider(settings.provider) ? aiKeyAccount(settings.provider) : null;
  useEffect(() => {
    let alive = true;
    setHasKey(!!(account && sessionKeys[account]));
    if (account) void runtime?.keychain.get(account).then((k) => { if (alive && k) setHasKey(true); }, () => {});
    return () => { alive = false; };
  }, [runtime, account, sessionKeys]);
  const setSettings = useCallback((s: AssistantSettings) => { saveAssistantSettings(preferences, s); setState(s); }, [preferences]);
  const keychain = useMemo<Keychain | null>(() => {
    if (!runtime) return null;
    return { get: async (a) => sessionKeys[a] ?? (await runtime.keychain.get(a)), set: (a, s) => runtime.keychain.set(a, s), delete: (a) => runtime.keychain.delete(a) };
  }, [runtime, sessionKeys]);
  const dropSessionKey = (a: string) => setSessionKeys(({ [a]: _, ...rest }) => rest);
  const saveKey = useCallback(async (key: string) => {
    if (!account) return false;
    setHasKey(true);
    try { await runtime!.keychain.set(account, key); dropSessionKey(account); return true; } catch { setSessionKeys((m) => ({ ...m, [account]: key })); return false; }
  }, [runtime, account]);
  const clearKey = useCallback(async () => {
    if (!account) return;
    dropSessionKey(account); setHasKey(false);
    try { await runtime?.keychain.delete(account); } catch { /* sin llavero: nada que borrar */ }
  }, [runtime, account]);
  const provider = useMemo(() => {
    if (!runtime || !keychain || (isCloudProvider(settings.provider) && !hasKey)) return null;
    return providerFor(settings, runtime.fetch, keychain);
  }, [runtime, keychain, settings, hasKey]);
  const value = useMemo<AssistantApi>(
    () => (runtime ? { supported: true, platform: runtime.platform, settings, setSettings, hasKey, saveKey, clearKey, provider } : OFF),
    [runtime, settings, setSettings, hasKey, saveKey, clearKey, provider],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
