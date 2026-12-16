import { coreText } from "@vnote/shared/i18n";
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent, useRef } from "react";
import { useTranslation } from "react-i18next";
import { type Keychain } from "@vnote/shared";
import {
  GITHUB_BACKUP_ACCOUNT,
  OAuthTokenStore,
  connectOAuth,
  createGitHubRepo,
  ensureDriveBackupFolder,
  fetchGitHubUser,
  fetchOAuthAccount,
  listDriveFolders,
  listGitHubRepos,
  pollGitHubDeviceToken,
  requestGitHubDeviceCode,
  oauthSecretOf,
  resolveOAuthClientId,
  type DestResult,
  type DestinationConfig,
  type DestinationInspection,
  type DriveFolder,
  type FetchLike,
  type GitHubRepoSummary,
  type InitialSyncStrategy,
  type OAuthPort,
  type OAuthProviderId,
  type RemoteRevision,
  type RollbackMeta,
  type SyncStateStore,
  type UnifiedBackupController,
} from "@vnote/modules/backup";
import { Button, PlainButton } from "@vnote/shared/design";
import { FilePicker, Input } from "@vnote/shared/design";
import { Chip, type ChipTone } from "@vnote/shared/design";
import { Dropdown } from "@vnote/shared/design";
import { ConfirmDialog } from "@vnote/shared/design";
import { Switch } from "@vnote/shared/design";
import { InlineAlert } from "@vnote/shared/design";
import { ViewLayout, ViewSection } from "@vnote/shared/design";
import { FIELD, INPUT, MUTED } from "@vnote/shared/design";
import { Icon } from "@vnote/shared/design";
import type { IconName } from "@vnote/shared/design";
import { cx } from "@vnote/shared/design";
import { BrandLogo, type BrandName } from "@vnote/shared/design";
import type { PreferenceStore } from "@vnote/modules/settings/ui";
import { RevisionHistoryDialog } from "./RevisionHistoryDialog";
import { SyncOnboardingDialog, type SyncOnboardingSummary } from "./SyncOnboardingDialog";
import { destinationIdentityKey, loadUnifiedConfig, saveUnifiedConfig, type UnifiedConfig } from "./unifiedConfig";

const clientIdOf = (d: DestinationConfig): string => ("clientId" in d ? (d.clientId ?? "") : "");
const accountLabelOf = (d: DestinationConfig): string => ("accountLabel" in d ? (d.accountLabel ?? "") : "");

async function readFileBytes(file: File): Promise<Uint8Array> {
  if (typeof file.arrayBuffer === "function") {
    return new Uint8Array(await file.arrayBuffer());
  }
  if (typeof FileReader !== "undefined") {
    const buf = await new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error ?? new Error("File read failed"));
      reader.readAsArrayBuffer(file);
    });
    return new Uint8Array(buf);
  }
  return new Uint8Array(await new Response(file).arrayBuffer());
}

type Props = {
  controller: Pick<UnifiedBackupController, "status" | "onStatus" | "syncNow" | "setContinuous" | "destinationChanged">;
  preferences: PreferenceStore;
  keychain: Keychain;
  fetch: FetchLike;
  /** Solo escritorio: diálogo nativo de carpeta. Sin él no hay destino «carpeta local». */
  pickFolder?: (() => Promise<string | null>) | undefined;
  /** Solo escritorio: retorno de OAuth. Sin él no hay Google Drive ni Dropbox. */
  oauth?: OAuthPort | undefined;
  /** Abre una URL externa permitida para completar autorización (p. ej. GitHub Device Flow). */
  openAuthUrl?: ((url: string) => void) | undefined;
  /** Dropbox queda oculto por ahora; el código sigue listo para activarlo. */
  showDropbox?: boolean | undefined;
  onRestoreAll: () => void;
  /** En la web los respaldos solo corren con la app abierta y no se comparten datos con el escritorio (RF-19). */
  platform?: "desktop" | "web" | undefined;
  /** Almacén local del estado de sincronización (nombre del dispositivo, conflictos, base). */
  syncState?: SyncStateStore | undefined;
  /** Indica si hay datos locales previos para adaptar las opciones del diálogo de incorporación. */
  hasLocalData?: boolean | undefined;
  /** Inspecciona el destino recién conectado/elegido sin escribir nada. */
  onInspectDestination?: (() => Promise<DestResult<DestinationInspection>>) | undefined;
  /** Ejecuta la estrategia elegida en el diálogo de incorporación inicial. */
  onResolveOnboarding?: ((strategy: InitialSyncStrategy) => Promise<void>) | undefined;
  /** Lista revisiones remotas del destino para mostrarlas en el historial de versiones. */
  onListRevisions?: (() => Promise<DestResult<RemoteRevision[]>>) | undefined;
  /** Restaura una revisión remota seleccionada en el historial de versiones. */
  onRestoreRevision?: ((opts: { revisionId: string; propagateToRemote: boolean }) => Promise<void>) | undefined;
  /** Exporta un paquete manual portátil de respaldo. */
  onExportSnapshot?: (() => Promise<void>) | undefined;
  /** Importa un paquete manual portátil de respaldo desde archivo. */
  onImportSnapshot?: ((bytes: Uint8Array) => Promise<void>) | undefined;
  /** Metadatos del último punto de seguridad local disponible para revertir. */
  latestRollback?: RollbackMeta | null | undefined;
  /** Revierte al último punto de seguridad local guardado antes de restaurar. */
  onRevertRollback?: (() => Promise<void>) | undefined;
};

const destinationKey = destinationIdentityKey;

/** Respaldo unificado (todos los espacios en un solo destino que se actualiza in-place). */
export function UnifiedBackupPanel({
  controller,
  preferences,
  keychain,
  fetch,
  pickFolder,
  oauth,
  openAuthUrl,
  showDropbox = false,
  onRestoreAll,
  platform,
  syncState,
  hasLocalData = true,
  onInspectDestination,
  onResolveOnboarding,
  onListRevisions,
  onRestoreRevision,
  onExportSnapshot,
  onImportSnapshot,
  latestRollback,
  onRevertRollback,
}: Props) {
  const { t, i18n } = useTranslation();
  const [cfg, setCfg] = useState<UnifiedConfig>(() => loadUnifiedConfig(preferences));
  const [status, setStatus] = useState(controller.status());
  const [form, setForm] = useState({ token: "", owner: "", repo: "", clientId: "", folderId: "", ghClientId: "" });
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  const [driveFolders, setDriveFolders] = useState<DriveFolder[]>([]);
  const [loadingFolders, setLoadingFolders] = useState(false);

  const [ghConnected, setGhConnected] = useState(false);
  const [ghRepos, setGhRepos] = useState<GitHubRepoSummary[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [newRepoName, setNewRepoName] = useState("v-note-backup");
  const [ghDevice, setGhDevice] = useState<{ userCode: string; verificationUri: string } | null>(null);
  const [ghCopied, setGhCopied] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const ghAbort = useRef<AbortController | null>(null);

  const [deviceName, setDeviceName] = useState("");
  const [savingDevice, setSavingDevice] = useState(false);
  const [onboarding, setOnboarding] = useState<{ summary: SyncOnboardingSummary; providerLabel: string } | null>(null);
  const [onboardingBusy, setOnboardingBusy] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyRevisions, setHistoryRevisions] = useState<RemoteRevision[]>([]);
  const [confirmRollback, setConfirmRollback] = useState(false);

  useEffect(() => controller.onStatus(setStatus), [controller]);
  useEffect(() => {
    if (!syncState) return;
    let live = true;
    void syncState.load().then((s) => {
      if (live && s?.deviceName) setDeviceName(s.deviceName);
    }).catch(() => {});
    return () => { live = false; };
  }, [syncState]);
  const kind = cfg.destination.kind;
  const provider: OAuthProviderId | null = kind === "google-drive" || kind === "dropbox" ? kind : null;
  const d = cfg.destination;

  /** Con el Client ID de la app incluido, la persona no ve ni necesita ajustes técnicos (solo «Conectar»). */
  const builtInClientId = provider ? resolveOAuthClientId(provider) !== "" : false;
  const effectiveClientId = provider ? resolveOAuthClientId(provider, form.clientId || clientIdOf(d)) : "";
  const builtInGhClientId = resolveOAuthClientId("github") !== "";
  const effectiveGhClientId = resolveOAuthClientId("github", form.ghClientId);

  const cfgRef = useRef(cfg);
  cfgRef.current = cfg;

  /** Almacén de tokens OAuth del proveedor, con el secreto de la app solo si el Client ID es el de la app. */
  const makeTokenStore = useCallback(
    (p: OAuthProviderId, clientId: string) => new OAuthTokenStore({ keychain, fetch, provider: p, clientId, ...oauthSecretOf(p, clientId) }),
    [keychain, fetch],
  );

  const commit = useCallback((next: UnifiedConfig) => {
    const prev = cfgRef.current;
    setCfg(next);
    cfgRef.current = next;
    saveUnifiedConfig(preferences, next);
    // Solo un destino o credenciales distintos invalidan el destino en caché (y con él la lectura del llavero).
    if (destinationKey(prev) !== destinationKey(next)) controller.destinationChanged();
  }, [preferences, controller]);

  const loadDriveState = useCallback(async (clientId: string, currentDest: Extract<DestinationConfig, { kind: "google-drive" }>, currentCfg: UnifiedConfig) => {
    if (!clientId) return;
    setLoadingFolders(true);
    try {
      const store = makeTokenStore("google-drive", clientId);
      const tok = await store.getAccessToken();
      if (!tok) return;
      if (!currentDest.folderId || currentDest.folderId === "root") {
        // Sin carpeta elegida: se usa (o crea) «v-note-backup» para no ensuciar la raíz del Drive.
        const ensured = await ensureDriveBackupFolder(fetch, tok);
        const latest = cfgRef.current;
        if (ensured.ok && latest.destination.kind === "google-drive" && (!latest.destination.folderId || latest.destination.folderId === "root")) {
          commit({ ...latest, destination: { ...latest.destination, folderId: ensured.value.id, folderName: ensured.value.name } });
        }
      }
      if (!currentDest.accountLabel) {
        const acct = await fetchOAuthAccount(fetch, "google-drive", tok);
        const label = acct?.email ?? acct?.name;
        // Se relee la configuración vigente: la persona pudo cambiar de destino mientras esperábamos a la red.
        const cur = cfgRef.current;
        if (label && cur.destination.kind === "google-drive") commit({ ...cur, destination: { ...cur.destination, accountLabel: label } });
      }
    } catch { /* sin red o token caducado */ } finally {
      setLoadingFolders(false);
    }
  }, [makeTokenStore, fetch, commit]);

  // El llavero se consulta solo al cambiar de proveedor o de Client ID, no con cada cambio de la configuración.
  const providerClientId = provider ? resolveOAuthClientId(provider, clientIdOf(d)) : "";
  useEffect(() => {
    if (!provider) { setConnected(false); return; }
    let live = true;
    void makeTokenStore(provider, providerClientId).isConnected().then((c) => {
      if (!live) return;
      setConnected(c);
      const cur = cfgRef.current;
      if (c && cur.destination.kind === "google-drive" && providerClientId) {
        void loadDriveState(providerClientId, cur.destination, cur);
      }
    }).catch(() => { if (live) setConnected(false); });
    return () => { live = false; };
  }, [provider, providerClientId, makeTokenStore, loadDriveState]);

  const loadGitHubState = useCallback(async (currentCfg: UnifiedConfig) => {
    const tok = await keychain.get(GITHUB_BACKUP_ACCOUNT).catch(() => null);
    setGhConnected(Boolean(tok));
    if (!tok) { setGhRepos([]); return; }
    setLoadingRepos(true);
    try {
      const [u, repos] = await Promise.all([fetchGitHubUser(fetch, tok), listGitHubRepos(fetch, tok)]);
      if (repos.ok) setGhRepos(repos.value);
      const latest = cfgRef.current;
      if (u.ok && builtInGhClientId && repos.ok && latest.destination.kind === "github" && !latest.destination.repo) {
        // Sin repositorio elegido: se usa (o crea, privado) «v-note-backup» para que no haya que configurar nada.
        const name = "v-note-backup";
        const existing = repos.value.find((r) => r.name === name && r.owner === u.value.login);
        const target = existing ? { ok: true as const, value: existing } : await createGitHubRepo(fetch, tok, name, true);
        const now = cfgRef.current;
        if (target.ok && now.destination.kind === "github" && !now.destination.repo) {
          setGhRepos((prev) => (prev.some((r) => r.fullName === target.value.fullName) ? prev : [target.value, ...prev]));
          commit({ ...now, destination: { ...now.destination, owner: target.value.owner, repo: target.value.name } });
        }
      }
      const cur = cfgRef.current;
      if (u.ok && cur.destination.kind === "github") {
        const label = u.value.name ? `${u.value.name} (@${u.value.login})` : `@${u.value.login}`;
        if (!cur.destination.owner || cur.destination.accountLabel !== label) {
          commit({
            ...cur,
            destination: {
              ...cur.destination,
              owner: cur.destination.owner || u.value.login,
              accountLabel: label,
            },
          });
        }
      }
    } finally {
      setLoadingRepos(false);
    }
  }, [keychain, fetch, commit]);

  useEffect(() => {
    if (kind !== "github") return;
    void loadGitHubState(cfg);
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps

  const options: { value: DestinationConfig["kind"]; label: string; icon: IconName; brand?: BrandName }[] = [
    ...(pickFolder ? [{ value: "local-folder" as const, label: t("backupAll.localFolderShort"), icon: "folder" as const }] : []),
    ...(oauth ? [
      { value: "google-drive" as const, label: t("backupAll.googleDrive"), icon: "backup" as const, brand: "google-drive" as const },
      ...(showDropbox ? [{ value: "dropbox" as const, label: t("backupAll.dropbox"), icon: "backup" as const, brand: "dropbox" as const }] : []),
    ] : []),
    { value: "github", label: t("backupAll.github"), icon: "code" as const, brand: "github" as const },
  ];

  const activeOption = options.find((o) => o.value === kind);

  const runInspectDestination = useCallback(async () => {
    if (!onInspectDestination || !onResolveOnboarding) return;
    try {
      const res = await onInspectDestination();
      if (!res.ok) {
        setMsg({ tone: "error", text: coreText(res.error.message) });
        return;
      }
      if (res.value.kind === "has_data") {
        setOnboarding({
          summary: res.value.summary,
          providerLabel: activeOption?.label ?? res.value.info.label,
        });
      } else if (res.value.kind === "unsupported_version") {
        setMsg({ tone: "error", text: res.value.message });
      }
    } catch (err) {
      setMsg({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    }
  }, [onInspectDestination, onResolveOnboarding, activeOption]);

  const chooseKind = (k: DestinationConfig["kind"]) => {
    setMsg(null);
    ghAbort.current?.abort();
    setGhDevice(null);
    const destination: DestinationConfig =
      k === "local-folder" ? { kind: k } : k === "github" ? { kind: k, owner: "", repo: "" } : k === "google-drive" ? { kind: k, clientId: "", folderId: "root" } : { kind: k, clientId: "" };
    commit({ ...cfg, destination });
  };

  const pick = async () => {
    const path = await pickFolder?.();
    if (path) {
      commit({ ...cfg, folderPath: path });
      await runInspectDestination();
    }
  };

  /** Cambiar el token de GitHub y avisar siempre al controlador: así no se puede olvidar invalidar el destino en caché. */
  const setGitHubToken = async (token: string) => { await keychain.set(GITHUB_BACKUP_ACCOUNT, token); controller.destinationChanged(); };
  const clearGitHubToken = async () => { await keychain.delete(GITHUB_BACKUP_ACCOUNT); controller.destinationChanged(); };

  const saveDestination = async (e: FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      if (kind === "github") {
        if (form.token.trim()) await setGitHubToken(form.token.trim());
        const owner = form.owner.trim() || ("owner" in d ? d.owner : "");
        const repo = form.repo.trim() || ("repo" in d ? d.repo : "");
        const next: UnifiedConfig = { ...cfg, destination: { kind: "github", owner, repo, ...(accountLabelOf(d) ? { accountLabel: accountLabelOf(d) } : {}) } };
        commit(next);
        setForm((f) => ({ ...f, token: "" }));
        if (form.token.trim()) void loadGitHubState(next);
      } else if (kind === "google-drive") {
        let folderId = form.folderId.trim() || ("folderId" in d ? d.folderId : "") || "root";
        let folderName = ("folderName" in d ? d.folderName : undefined);
        // Sin carpeta explícita: usa (o crea) la carpeta dedicada «v-note-backup» en la raíz
        // de Google Drive para no esparcir los respaldos por toda la unidad.
        if (!folderId || folderId === "root") {
          try {
            const store = makeTokenStore("google-drive", form.clientId.trim() || clientIdOf(d));
            const tok = await store.getAccessToken();
            if (tok) {
              const ensured = await ensureDriveBackupFolder(fetch, tok);
              if (ensured.ok) {
                folderId = ensured.value.id;
                folderName = ensured.value.name;
              }
            }
          } catch { /* mejor esfuerzo: si no hay token/red, se resuelve al conectar */ }
        }
        commit({
          ...cfg,
          destination: {
            kind,
            clientId: form.clientId.trim() || clientIdOf(d),
            folderId,
            ...(folderName ? { folderName } : {}),
            ...(accountLabelOf(d) ? { accountLabel: accountLabelOf(d) } : {}),
          },
        });
      } else if (kind === "dropbox") {
        commit({
          ...cfg,
          destination: {
            kind,
            clientId: form.clientId.trim() || clientIdOf(d),
            ...(accountLabelOf(d) ? { accountLabel: accountLabelOf(d) } : {}),
          },
        });
      }
      setMsg({ tone: "success", text: t("backupAll.saved") });
      await runInspectDestination();
    } catch (err) {
      setMsg({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    }
  };

  const [connecting, setConnecting] = useState(false);
  const cancelled = useRef(false);
  /** Última URL de autorización: permite reabrir la página si la pestaña se cerró o quedó oculta. */
  const lastAuthUrl = useRef<string | null>(null);
  const trackedPort = useMemo<OAuthPort | undefined>(
    () => oauth && {
      get redirectUri() { return oauth.redirectUri; },
      authorize: (url, redirectUri) => { lastAuthUrl.current = url; return oauth.authorize(url, redirectUri); },
      ...(oauth.prepare ? { prepare: () => oauth.prepare!() } : {}),
      ...(oauth.cancel ? { cancel: () => oauth.cancel!() } : {}),
    },
    [oauth],
  );
  useEffect(() => () => { void oauth?.cancel?.(); ghAbort.current?.abort(); }, [oauth]);

  const connect = async () => {
    if (!oauth || !provider) return;
    if (!effectiveClientId) { setMsg({ tone: "error", text: t("backupAll.needClientId") }); return; }
    setBusy(true);
    setConnecting(true);
    setMsg(null);
    cancelled.current = false;
    let r: Awaited<ReturnType<typeof connectOAuth>>;
    try {
      r = await connectOAuth({ port: trackedPort ?? oauth, fetch, provider, clientId: effectiveClientId, ...oauthSecretOf(provider, effectiveClientId), keychain });
      if (r.ok) controller.destinationChanged();
    } catch (err) {
      r = { ok: false, message: err instanceof Error ? err.message : String(err) };
    } finally {
      setBusy(false);
      setConnecting(false);
    }
    if (!r.ok && cancelled.current) { setMsg(null); return; }
    if (r.ok) {
      setConnected(true);
      // Si cambió de destino mientras autorizaba, la conexión queda en el llavero pero no se toca el destino elegido ahora.
      if (cfgRef.current.destination.kind !== provider) { setMsg({ tone: "success", text: t("backupAll.connected") }); return; }
      const label = r.account?.email ?? r.account?.name;
      if (provider === "google-drive") {
        let folderId = d.kind === "google-drive" ? d.folderId : "root";
        let folderName = d.kind === "google-drive" ? d.folderName : undefined;
        try {
          const tok = await makeTokenStore("google-drive", effectiveClientId).getAccessToken();
          if (tok) {
            if (!folderId || folderId === "root") {
              const ensured = await ensureDriveBackupFolder(fetch, tok);
              if (ensured.ok) { folderId = ensured.value.id; folderName = ensured.value.name; }
            }
            const listed = await listDriveFolders(fetch, tok);
            if (listed.ok) setDriveFolders(listed.value);
          }
        } catch { /* mejor esfuerzo */ }
        commit({
          ...cfg,
          continuous: true,
          destination: {
            kind: "google-drive",
            ...(form.clientId.trim() || clientIdOf(d) ? { clientId: form.clientId.trim() || clientIdOf(d) } : {}),
            folderId,
            ...(folderName ? { folderName } : {}),
            ...(label ? { accountLabel: label } : {}),
          },
        });
      } else {
        commit({
          ...cfg,
          continuous: true,
          destination: {
            kind: "dropbox",
            ...(form.clientId.trim() || clientIdOf(d) ? { clientId: form.clientId.trim() || clientIdOf(d) } : {}),
            ...(label ? { accountLabel: label } : {}),
          },
        });
      }
      controller.setContinuous(true);
      void controller.syncNow();
      setMsg({ tone: "success", text: t("backupAll.connected") });
      await runInspectDestination();
    } else {
      setMsg({ tone: "error", text: coreText(r.message) });
    }
  };

  const cancelConnect = () => { cancelled.current = true; void oauth?.cancel?.(); };

  const disconnect = async () => {
    try {
      if (provider) {
        await makeTokenStore(provider, effectiveClientId).clear();
        controller.destinationChanged();
        setConnected(false);
        setDriveFolders([]);
        if (d.kind === "google-drive") commit({ ...cfg, destination: { kind: "google-drive", clientId: clientIdOf(d), folderId: d.folderId } });
        else if (d.kind === "dropbox") commit({ ...cfg, destination: { kind: "dropbox", clientId: clientIdOf(d) } });
      } else if (kind === "github") {
        await clearGitHubToken();
        setGhConnected(false);
        setGhRepos([]);
        if (d.kind === "github") commit({ ...cfg, destination: { kind: "github", owner: d.owner, repo: d.repo } });
      }
    } catch (err) {
      setMsg({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    }
  };

  const startGitHubDeviceFlow = async () => {
    if (!effectiveGhClientId) return;
    setBusy(true);
    setMsg(null);
    setGhCopied(false);
    const ac = new AbortController();
    ghAbort.current = ac;
    try {
      const dc = await requestGitHubDeviceCode({ fetch, clientId: effectiveGhClientId });
      if (!dc.ok) { setMsg({ tone: "error", text: dc.error }); return; }
      setGhDevice({ userCode: dc.value.userCode, verificationUri: dc.value.verificationUri });
      const polled = await pollGitHubDeviceToken({
        fetch,
        clientId: effectiveGhClientId,
        deviceCode: dc.value.deviceCode,
        interval: dc.value.interval,
        signal: ac.signal,
      });
      setGhDevice(null);
      if (!polled.ok) {
        if (!ac.signal.aborted) setMsg({ tone: "error", text: polled.message });
        return;
      }
      await setGitHubToken(polled.accessToken);
      setGhConnected(true);
      await loadGitHubState(cfg);
      const latest = cfgRef.current;
      if (!latest.continuous) {
        commit({ ...latest, continuous: true });
      }
      controller.setContinuous(true);
      void controller.syncNow();
      setMsg({ tone: "success", text: t("backupAll.connected") });
      await runInspectDestination();
    } catch (err) {
      setGhDevice(null);
      setMsg({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const copyAndOpenGitHub = async () => {
    if (!ghDevice) return;
    try { await navigator.clipboard?.writeText(ghDevice.userCode); setGhCopied(true); } catch { /* sin portapapeles */ }
    if (openAuthUrl) openAuthUrl(ghDevice.verificationUri);
    else window.open(ghDevice.verificationUri, "_blank", "noopener");
  };

  const createPrivateRepo = async () => {
    const name = newRepoName.trim();
    if (!name) return;
    setBusy(true);
    setMsg(null);
    try {
      const tok = await keychain.get(GITHUB_BACKUP_ACCOUNT);
      if (!tok) return;
      const res = await createGitHubRepo(fetch, tok, name, true);
      if (!res.ok) { setMsg({ tone: "error", text: coreText(res.error.message) }); return; }
      setGhRepos((prev) => [res.value, ...prev]);
      commit({ ...cfg, destination: { kind: "github", owner: res.value.owner, repo: res.value.name, ...(accountLabelOf(d) ? { accountLabel: accountLabelOf(d) } : {}) } });
      setMsg({ tone: "success", text: t("backupAll.saved") });
      await runInspectDestination();
    } finally {
      setBusy(false);
    }
  };

  const runNow = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const o = await controller.syncNow();
      if (o.status === "failed") setMsg({ tone: "error", text: coreText(o.error.message) });
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };

  const setContinuous = (on: boolean) => { controller.setContinuous(on); commit({ ...cfg, continuous: on }); };
  const when = (ms: number | null) => (ms === null ? t("backup.never") : new Date(ms).toLocaleString(i18n.language));
  const accountLabel = accountLabelOf(d);

  const saveDeviceName = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = deviceName.trim();
    if (!syncState || !trimmed) return;
    setSavingDevice(true);
    setMsg(null);
    try {
      const existing = await syncState.load();
      await syncState.save({
        deviceId: existing?.deviceId ?? (globalThis.crypto?.randomUUID?.() ?? `dev-${Date.now()}`),
        deviceName: trimmed,
        destinationFingerprint: existing?.destinationFingerprint ?? null,
        baseManifest: existing?.baseManifest ?? null,
        tombstones: existing?.tombstones ?? [],
        pendingConflicts: existing?.pendingConflicts ?? [],
        lastSyncAt: existing?.lastSyncAt ?? null,
      });
      setMsg({ tone: "success", text: t("backupAll.saved") });
    } catch (err) {
      setMsg({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setSavingDevice(false);
    }
  };

  const handleResolveOnboarding = async (strategy: InitialSyncStrategy) => {
    if (!onResolveOnboarding) return;
    setOnboardingBusy(true);
    setMsg(null);
    try {
      await onResolveOnboarding(strategy);
      setOnboarding(null);
    } catch (err) {
      setMsg({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setOnboardingBusy(false);
    }
  };

  const openHistory = async () => {
    if (!onListRevisions) return;
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryRevisions([]);
    setMsg(null);
    try {
      const res = await onListRevisions();
      if (res.ok) {
        setHistoryRevisions(res.value);
      } else {
        setHistoryOpen(false);
        setMsg({ tone: "error", text: coreText(res.error.message) });
      }
    } catch (err) {
      setHistoryOpen(false);
      setMsg({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleRestoreRevision = async (opts: { revisionId: string; propagateToRemote: boolean }) => {
    if (!onRestoreRevision) return;
    setHistoryBusy(true);
    setMsg(null);
    try {
      await onRestoreRevision(opts);
      setHistoryOpen(false);
    } catch (err) {
      setMsg({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setHistoryBusy(false);
    }
  };

  const handleExportSnapshot = async () => {
    if (!onExportSnapshot) return;
    setBusy(true);
    setMsg(null);
    try {
      await onExportSnapshot();
    } catch (err) {
      setMsg({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file || !onImportSnapshot) return;
    setBusy(true);
    setMsg(null);
    try {
      const bytes = await readFileBytes(file);
      await onImportSnapshot(bytes);
    } catch (err) {
      setMsg({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const handleRevertRollback = async () => {
    if (!onRevertRollback) return;
    setBusy(true);
    setMsg(null);
    try {
      await onRevertRollback();
    } catch (err) {
      setMsg({ tone: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const statusBadge: { tone: ChipTone; label: string } =
    status.state === "syncing"
      ? { tone: "info", label: t("backupAll.statusSyncing") }
      : status.state === "error"
        ? { tone: "error", label: t("backupAll.statusError") }
        : status.state === "retrying"
          ? { tone: "warning", label: t("backupAll.statusRetrying") }
          : status.state === "offline_pending"
            ? { tone: "warning", label: t("sync.status.offline_pending", { defaultValue: "Pendiente sin conexión" }) }
            : status.state === "conflict"
              ? { tone: "warning", label: t("sync.status.conflict", { defaultValue: "Con conflictos" }) }
              : status.state === "paused_auth"
                ? { tone: "warning", label: t("sync.status.paused_auth", { defaultValue: "Sesión caducada" }) }
                : status.state === "paused_quota"
                  ? { tone: "error", label: t("sync.status.paused_quota", { defaultValue: "Espacio lleno" }) }
                  : status.state === "paused_version"
                    ? { tone: "error", label: t("sync.status.paused_version", { defaultValue: "Requiere actualizar" }) }
                    : status.state === "disconnected"
                      ? { tone: "neutral", label: t("sync.status.disconnected", { defaultValue: "Sin destino" }) }
                      : status.lastSyncAt !== null
                        ? { tone: "success", label: t("backupAll.statusSynced") }
                        : { tone: "neutral", label: t("backupAll.statusIdle") };

  const DETAILS = "rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)]/40 p-3";
  const SUMMARY = "cursor-pointer text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text-muted)] hover:text-[var(--c-text)]";
  const ACCOUNT_BAR = "flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)] px-3 py-2.5";

  const serviceName = provider === "google-drive" ? t("backupAll.googleDrive") : t("backupAll.dropbox");
  const destinationSummary = (() => {
    if (d.kind === "local-folder") return cfg.folderPath ?? t("backupAll.noFolder");
    if (d.kind === "google-drive") {
      if (!connected) return t("backupAll.destinationNotReady");
      return [accountLabel || t("backupAll.connectedBadge"), d.folderName].filter(Boolean).join(" · ");
    }
    if (d.kind === "dropbox") {
      if (!connected) return t("backupAll.destinationNotReady");
      return accountLabel || t("backupAll.connectedBadge");
    }
    if (d.kind === "github") {
      if (d.owner && d.repo) return `${d.owner}/${d.repo}`;
      return t("backupAll.destinationNotReady");
    }
    return t("backupAll.destinationNotReady");
  })();

  return (
    <ViewLayout title={t("backupAll.title")} description={t("backupAll.hint")}>
      {platform === "web" && (
        <div role="note" className="flex items-start gap-2 rounded-[var(--radius-md)] bg-[var(--chip-warning-bg)] p-3 text-[length:var(--text-ui-size)] text-[var(--chip-warning-fg)]">
          <span className="mt-0.5 shrink-0"><Icon name="info" size={20} /></span>
          <div>
            <p>{t("backup.webNotice")}</p>
            <p>{t("backup.independentNotice")}</p>
          </div>
        </div>
      )}
      <div className="flex flex-col gap-2">
          <h2 className="text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text-muted)]">{t("backupAll.destination")}</h2>
          <div role="radiogroup" aria-label={t("backupAll.destination")} className="flex flex-wrap gap-3">
            {options.map((o) => {
              const selected = kind === o.value;
              return (
                <PlainButton
                  key={o.value}
                  role="radio"
                  aria-checked={selected}
                  onClick={() => chooseKind(o.value)}
                  className={cx(
                    "relative flex h-28 w-28 shrink-0 flex-col items-center justify-center gap-2 rounded-[var(--radius-lg)] border p-2 text-center transition-colors",
                    selected
                      ? "border-[var(--c-accent)] bg-[var(--c-accent)]/10 text-[var(--c-text)]"
                      : "border-[var(--c-border)] bg-[var(--c-card)] text-[var(--c-text-muted)] hover:bg-[var(--c-raised)] hover:text-[var(--c-text)]",
                  )}
                >
                  <span className="flex h-12 w-12 items-center justify-center text-[var(--c-text)]">
                    {o.brand ? <BrandLogo brand={o.brand} size={44} /> : <Icon name={o.icon} size={40} />}
                  </span>
                  <span className="text-[length:var(--text-ui-small-size)] font-medium leading-tight">{o.label}</span>
                  {selected && (
                    <span className="absolute right-1.5 top-1.5 text-[var(--c-accent)]">
                      <Icon name="check" size={14} />
                    </span>
                  )}
                </PlainButton>
              );
            })}
          </div>
      </div>

      <ViewSection>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-text-muted)]">
                {status.state !== "syncing" && activeOption?.brand
                  ? <span className="text-[var(--c-text)]"><BrandLogo brand={activeOption.brand} size={22} /></span>
                  : <Icon name={status.state === "syncing" ? "loading" : (activeOption?.icon ?? "backup")} size={20} className={status.state === "syncing" ? "animate-spin" : ""} />}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Chip tone={statusBadge.tone}>{statusBadge.label}</Chip>
                  {activeOption && (
                    <span className="truncate text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text)]">
                      {activeOption.label}
                    </span>
                  )}
                </div>
                <p className={`mt-1 truncate ${MUTED}`}>{destinationSummary}</p>
                <p className={`mt-0.5 flex items-center gap-1.5 ${MUTED}`}>
                  <Icon name="time" size={14} />
                  <span>{t("backup.lastSuccess", { when: when(status.lastSyncAt) })}</span>
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" disabled={busy || status.state === "syncing"} onClick={() => void runNow()}>
                {status.state === "syncing" ? t("backup.running") : t("backup.runNow")}
              </Button>
              <Button onClick={onRestoreAll}>{t("backupAll.restoreAll")}</Button>
              {onListRevisions && onRestoreRevision && (
                <Button onClick={() => void openHistory()}>{t("sync.history.openButton")}</Button>
              )}
            </div>
          </div>

          {msg && <InlineAlert tone={msg.tone}>{msg.text}</InlineAlert>}
          {status.state === "paused_auth" && (
            <InlineAlert
              tone="warning"
              {...(provider && oauth
                ? { action: { label: t("sync.status.reconnect"), onClick: () => void connect() } }
                : kind === "github" && effectiveGhClientId
                  ? { action: { label: t("sync.status.reconnect"), onClick: () => void startGitHubDeviceFlow() } }
                  : {})}
            >
              {status.message ? coreText(status.message) : t("sync.status.paused_auth")}
            </InlineAlert>
          )}
          {status.state === "paused_quota" && (
            <InlineAlert tone="error" action={{ label: t("backup.retry"), onClick: () => void runNow() }}>
              {status.message ? coreText(status.message) : t("sync.status.paused_quota")}
            </InlineAlert>
          )}
          {status.state === "paused_version" && (
            <InlineAlert tone="error">
              {status.message ? coreText(status.message) : t("sync.status.paused_version")}
            </InlineAlert>
          )}
          {status.state === "error" && (
            <InlineAlert tone="error" action={{ label: t("backup.retry"), onClick: () => void runNow() }}>
              {status.message ? coreText(status.message) : t("backupAll.statusError")}
            </InlineAlert>
          )}
          {(status.state === "retrying" || status.state === "offline_pending") && (
            <InlineAlert tone="warning" action={{ label: t("backup.retry"), onClick: () => void runNow() }}>
              {status.retryAt !== undefined
                ? `${t("sync.status.offline_pending")} · ${t("backup.retryingAt", { when: when(status.retryAt) })}`
                : t("backupAll.retrying")}
            </InlineAlert>
          )}
        </div>
      </ViewSection>

      <ViewSection>
        <div className="flex flex-col gap-4">
          {kind === "local-folder" && (
            <div className={ACCOUNT_BAR}>
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="shrink-0 text-[var(--c-text-muted)]"><Icon name="folder" size={16} /></span>
                <span className={`min-w-0 flex-1 truncate ${cfg.folderPath ? "text-[length:var(--text-ui-size)] font-medium text-[var(--c-text)]" : MUTED}`}>
                  {cfg.folderPath ?? t("backupAll.noFolder")}
                </span>
              </div>
              <Button size="sm" onClick={() => void pick()}>{t("backupAll.pickFolder")}</Button>
            </div>
          )}

          {provider && (
            <div className="flex flex-col gap-3">
              {connected ? (
                <div className={ACCOUNT_BAR}>
                  <div className="flex min-w-0 items-center gap-2">
                    <Chip tone={status.state === "paused_auth" ? "warning" : "success"}>
                      {status.state === "paused_auth" ? t("sync.status.paused_auth") : t("backupAll.connectedBadge")}
                    </Chip>
                    <span className="truncate text-[length:var(--text-ui-size)] font-medium text-[var(--c-text)]">
                      {accountLabel ? t("backupAll.connectedAs", { account: accountLabel }) : t("backupAll.connected")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {status.state === "paused_auth" && oauth && (
                      <Button size="sm" variant="primary" disabled={busy} onClick={() => void connect()}>
                        {t("sync.status.reconnect")}
                      </Button>
                    )}
                    <Button size="sm" onClick={() => setConfirmDisconnect(true)}>{t("backup.disconnect")}</Button>
                  </div>
                </div>
              ) : (
                <div className={cx(ACCOUNT_BAR, "flex-col !items-stretch")}>
                  <div className="flex items-center gap-3">
                    {provider && <BrandLogo brand={provider} size={28} />}
                    <div className="min-w-0">
                      <p className="text-[length:var(--text-ui-size)] font-medium text-[var(--c-text)]">{t("backupAll.connectWith", { service: serviceName })}</p>
                      <p className={MUTED}>{t("backupAll.connectIntro", { service: serviceName })}</p>
                    </div>
                  </div>
                  {connecting ? (
                    <div role="status" aria-live="polite" className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-[var(--c-accent)] bg-[var(--c-accent)]/10 p-3">
                      <p className="flex items-center gap-2 text-[length:var(--text-ui-size)] font-medium text-[var(--c-text)]">
                        <Icon name="loading" size={16} className="animate-spin" />
                        {t("backupAll.waitingTitle", { service: serviceName })}
                      </p>
                      <p className={MUTED}>{t("backupAll.waitingBody")}</p>
                      <div className="flex flex-wrap gap-2">
                        {openAuthUrl && <Button size="sm" onClick={() => { if (lastAuthUrl.current) openAuthUrl(lastAuthUrl.current); }}>{t("backupAll.reopenPage")}</Button>}
                        {oauth?.cancel && <Button size="sm" onClick={cancelConnect}>{t("backupAll.cancelAuthorize")}</Button>}
                      </div>
                    </div>
                  ) : (
                    <>
                      <ol className={cx(MUTED, "list-decimal pl-5")}>
                        <li>{t("backupAll.step1")}</li>
                        <li>{t("backupAll.step2")}</li>
                        <li>{t("backupAll.step3")}</li>
                      </ol>
                      <div>
                        <Button size="sm" variant="primary" disabled={busy} onClick={() => void connect()}>{t("backupAll.connectWith", { service: serviceName })}</Button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {kind === "google-drive" && connected && d.kind === "google-drive" && (
                <p className={cx(MUTED, "flex items-center gap-1.5")}>
                  <Icon name="folder" size={14} />
                  {t("backupAll.driveSavesIn", { folder: d.folderName ?? "v-note-backup" })}
                </p>
              )}

              {!builtInClientId && (
              <details open={!effectiveClientId} className={DETAILS}>
                <summary className={SUMMARY}>{t("backupAll.advanced")}</summary>
                <form onSubmit={(e) => void saveDestination(e)} className="mt-3 flex flex-col gap-3">
                  <label className={FIELD}>{t("backupAll.clientId")}
                    <Input value={form.clientId || clientIdOf(d)} onChange={(e) => setForm({ ...form, clientId: e.target.value })} />
                  </label>
                  {kind === "google-drive" && (
                    <label className={FIELD}>{t("backupAll.driveFolder")}
                      <Input value={form.folderId || ("folderId" in d ? d.folderId : "")} onChange={(e) => setForm({ ...form, folderId: e.target.value })} />
                    </label>
                  )}
                  <div>
                    <Button type="submit" size="sm">{t("backupAll.save")}</Button>
                  </div>
                </form>
              </details>
              )}
            </div>
          )}

          {kind === "github" && (
            <div className="flex flex-col gap-3">
              {ghConnected ? (
                <div className={ACCOUNT_BAR}>
                  <div className="flex min-w-0 items-center gap-2">
                    <Chip tone="success">{t("backupAll.connectedBadge")}</Chip>
                    <span className="truncate text-[length:var(--text-ui-size)] font-medium text-[var(--c-text)]">
                      {accountLabel ? t("backupAll.connectedAs", { account: accountLabel }) : t("backupAll.connected")}
                    </span>
                  </div>
                  <Button size="sm" onClick={() => setConfirmDisconnect(true)}>{t("backup.disconnect")}</Button>
                </div>
              ) : effectiveGhClientId && !ghDevice ? (
                <div>
                  <Button size="sm" variant="primary" disabled={busy} onClick={() => void startGitHubDeviceFlow()}>{t("backupAll.githubConnect")}</Button>
                </div>
              ) : null}

              {ghDevice && (
                <div className="flex flex-col gap-2.5 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)] p-3">
                  <p className="text-[length:var(--text-ui-size)]">{t("backupAll.githubDevicePrompt")}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-card)] px-2.5 py-1 font-mono text-[length:var(--text-ui-size)] font-semibold tracking-wider text-[var(--c-text)]">{ghDevice.userCode}</code>
                    <Button size="sm" variant="primary" onClick={() => void copyAndOpenGitHub()}>{t("backupAll.githubCopyAndOpen")}</Button>
                    <Button size="sm" onClick={() => { ghAbort.current?.abort(); setGhDevice(null); }}>{t("backupAll.cancel")}</Button>
                  </div>
                  <p className={MUTED}>{ghCopied ? t("backupAll.githubCopied") : t("backupAll.githubWaiting")}</p>
                </div>
              )}

              {ghConnected && d.kind === "github" && builtInGhClientId && (
                <p className={cx(MUTED, "flex items-center gap-1.5")}>
                  <Icon name="folder" size={14} />
                  {d.owner && d.repo ? t("backupAll.githubSavesIn", { repo: `${d.owner}/${d.repo}` }) : t("backupAll.githubPreparing")}
                </p>
              )}

              {ghConnected && d.kind === "github" && !builtInGhClientId && (
                <div className="flex flex-col gap-2">
                  {ghRepos.length > 0 && (
                    <div className="flex items-end gap-2">
                      <label className={`min-w-0 flex-1 ${FIELD}`}>{t("backupAll.githubRepoSelect")}
                        <Dropdown
                          value={d.owner && d.repo ? `${d.owner}/${d.repo}` : ""}
                          disabled={loadingRepos}
                          onChange={(e) => {
                            const chosen = ghRepos.find((r) => r.fullName === e.target.value);
                            if (chosen) {
                              commit({ ...cfg, destination: { ...d, owner: chosen.owner, repo: chosen.name } });
                              void runInspectDestination();
                            }
                          }}
                          className={INPUT}
                        >
                          <option value="">—</option>
                          {ghRepos.map((r) => <option key={r.fullName} value={r.fullName}>{r.fullName}{r.isPrivate ? ` (${t("backupAll.githubRepoPrivate")})` : ""}</option>)}
                        </Dropdown>
                      </label>
                      <Button
                        size="sm"
                        disabled={loadingRepos}
                        aria-label={t("backupAll.refreshList")}
                        onClick={() => void loadGitHubState(cfg)}
                      >
                        <Icon name={loadingRepos ? "loading" : "restore"} size={14} className={loadingRepos ? "animate-spin" : ""} />
                      </Button>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      value={newRepoName}
                      onChange={(e) => setNewRepoName(e.target.value)}
                      placeholder={t("backupAll.githubNewRepoPlaceholder")}
                      className="min-w-0 flex-1"
                    />
                    <Button size="sm" disabled={busy || !newRepoName.trim()} onClick={() => void createPrivateRepo()}>{t("backupAll.githubCreateRepo")}</Button>
                  </div>
                </div>
              )}

              {!builtInGhClientId && (
              <details open={!ghConnected && !effectiveGhClientId} className={DETAILS}>
                <summary className={SUMMARY}>{t("backupAll.githubManualToken")}</summary>
                <form onSubmit={(e) => void saveDestination(e)} className="mt-3 flex flex-col gap-3">
                  <label className={FIELD}>{t("backup.token")}
                    <Input type="password" autoComplete="off" value={form.token} onChange={(e) => setForm({ ...form, token: e.target.value })} />
                  </label>
                  <label className={FIELD}>{t("backup.owner")}
                    <Input value={form.owner || ("owner" in d ? d.owner : "")} onChange={(e) => setForm({ ...form, owner: e.target.value })} />
                  </label>
                  <label className={FIELD}>{t("backup.repo")}
                    <Input value={form.repo || ("repo" in d ? d.repo : "")} onChange={(e) => setForm({ ...form, repo: e.target.value })} />
                  </label>
                  <label className={FIELD}>{t("backupAll.githubClientId")}
                    <Input value={form.ghClientId} onChange={(e) => setForm({ ...form, ghClientId: e.target.value })} />
                  </label>
                  <p className={MUTED}>{t("backup.connectHint")}</p>
                  <div>
                    <Button type="submit" size="sm">{t("backupAll.save")}</Button>
                  </div>
                </form>
              </details>
              )}
            </div>
          )}
        </div>
      </ViewSection>

      <ViewSection title={t("backupAll.continuous")} hint={t("backupAll.continuousHint")}>
        <Switch label={t("backupAll.continuous")} checked={cfg.continuous} onChange={setContinuous} />
      </ViewSection>

      {syncState && (
        <ViewSection>
          <form onSubmit={(e) => void saveDeviceName(e)} className="flex flex-wrap items-end gap-2">
            <label className={`min-w-0 flex-1 ${FIELD}`}>
              {t("sync.device.label")}
              <Input
                value={deviceName}
                onChange={(e) => setDeviceName(e.target.value)}
                placeholder={t("sync.device.placeholder")}
              />
            </label>
            <Button type="submit" size="sm" disabled={savingDevice || !deviceName.trim()}>
              {t("sync.device.save")}
            </Button>
          </form>
        </ViewSection>
      )}

      {(onExportSnapshot || onImportSnapshot || (latestRollback && onRevertRollback)) && (
        <ViewSection title={t("sync.manual.title")}>
          <div className="flex flex-wrap items-center gap-2">
            {onExportSnapshot && (
              <Button size="sm" disabled={busy} onClick={() => void handleExportSnapshot()}>
                {t("sync.manual.exportSnapshot")}
              </Button>
            )}
            {onImportSnapshot && (
              <>
                <FilePicker size="sm" label={t("sync.manual.importSnapshot")} accept="application/json,.json" disabled={busy} onFiles={(fs) => void handleImportFile(fs[0])} />
              </>
            )}
            {latestRollback && onRevertRollback && (
              <Button size="sm" variant="danger" disabled={busy} onClick={() => setConfirmRollback(true)}>
                {t("sync.manual.rollbackButton")}
              </Button>
            )}
          </div>
        </ViewSection>
      )}

      <ConfirmDialog
        open={confirmDisconnect}
        onOpenChange={setConfirmDisconnect}
        title={t("backupAll.disconnectTitle")}
        description={t("backupAll.disconnectBody")}
        confirmLabel={t("backup.disconnect")}
        cancelLabel={t("backupAll.cancel")}
        onConfirm={() => { setConfirmDisconnect(false); void disconnect(); }}
      />

      <ConfirmDialog
        open={confirmRollback}
        onOpenChange={setConfirmRollback}
        title={t("sync.manual.rollbackButton")}
        description={t("sync.manual.rollbackConfirm")}
        confirmLabel={t("sync.manual.rollbackButton")}
        cancelLabel={t("backupAll.cancel")}
        onConfirm={() => { setConfirmRollback(false); void handleRevertRollback(); }}
      />

      {onboarding && (
        <SyncOnboardingDialog
          open
          summary={onboarding.summary}
          providerLabel={onboarding.providerLabel}
          hasLocalData={hasLocalData}
          busy={onboardingBusy}
          onSelect={(strategy) => void handleResolveOnboarding(strategy)}
          onCancel={() => { if (!onboardingBusy) setOnboarding(null); }}
        />
      )}

      <RevisionHistoryDialog
        open={historyOpen}
        revisions={historyRevisions}
        loading={historyLoading}
        busy={historyBusy}
        onRestore={(opts) => void handleRestoreRevision(opts)}
        onClose={() => { if (!historyBusy) setHistoryOpen(false); }}
      />
    </ViewLayout>
  );
}
