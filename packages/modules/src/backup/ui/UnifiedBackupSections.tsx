import type { FormEvent, MutableRefObject } from "react";
import { useTranslation } from "react-i18next";
import { coreText } from "@vnote/shared/i18n";
import type { DestinationConfig, GitHubRepoSummary, OAuthPort, OAuthProviderId, UnifiedBackupStatus } from "@vnote/modules/backup";
import { BrandLogo, Button, Chip, Dropdown, FIELD, INPUT, Icon, InlineAlert, Input, MUTED, PlainButton, ViewSection, cx, type BrandName, type ChipTone, type IconName } from "@vnote/shared/design";

// Piezas de presentación del panel de respaldo unificado (spec 013, T-007): sin estado propio, todo llega por props.

export const DETAILS = "rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)]/40 p-3";
export const SUMMARY = "cursor-pointer text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text-muted)] hover:text-[var(--c-text)]";
export const ACCOUNT_BAR = "flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)] px-3 py-2.5";

export const clientIdOf = (d: DestinationConfig): string => ("clientId" in d ? (d.clientId ?? "") : "");
export const accountLabelOf = (d: DestinationConfig): string => ("accountLabel" in d ? (d.accountLabel ?? "") : "");

export type DestinationOption = { value: DestinationConfig["kind"]; label: string; icon: IconName; brand?: BrandName };
export type BackupForm = { token: string; owner: string; repo: string; clientId: string; clientSecret: string; folderId: string; ghClientId: string };
type SetForm = (next: BackupForm) => void;

export function DestinationPicker({ options, kind, onChoose }: { options: DestinationOption[]; kind: DestinationConfig["kind"]; onChoose: (k: DestinationConfig["kind"]) => void }) {
  const { t } = useTranslation();
  return (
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
                  onClick={() => onChoose(o.value)}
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
  );
}

export function BackupStatusSection({
  status, statusBadge, activeOption, destinationSummary, when, busy, msg, onRunNow, onRestoreAll, onOpenHistory, onReconnect, onOpenConflicts,
}: {
  status: UnifiedBackupStatus;
  statusBadge: { tone: ChipTone; label: string };
  activeOption: DestinationOption | undefined;
  destinationSummary: string;
  when: (ms: number | null) => string;
  busy: boolean;
  msg: { tone: "error" | "success"; text: string } | null;
  onRunNow: () => void;
  onRestoreAll: () => void;
  onOpenHistory?: () => void;
  onReconnect?: () => void;
  onOpenConflicts?: () => void;
}) {
  const { t } = useTranslation();
  return (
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
              <Button variant="primary" disabled={busy || status.state === "syncing"} onClick={onRunNow}>
                {status.state === "syncing" ? t("backup.running") : t("backup.runNow")}
              </Button>
              <Button onClick={onRestoreAll}>{t("backupAll.restoreAll")}</Button>
              {onOpenHistory && (
                <Button onClick={onOpenHistory}>{t("sync.history.openButton")}</Button>
              )}
            </div>
          </div>

          {msg && <InlineAlert tone={msg.tone}>{msg.text}</InlineAlert>}
          {status.state === "conflict" && onOpenConflicts && (status.pendingConflicts?.length ?? 0) > 0 && (
            <InlineAlert tone="warning" action={{ label: t("sync.conflicts.reviewTitle"), onClick: onOpenConflicts }}>
              {t("sync.conflicts.bannerCount", { count: status.pendingConflicts?.length ?? 0 })}
            </InlineAlert>
          )}
          {status.state === "paused_auth" && (
            <InlineAlert
              tone="warning"
              {...(onReconnect ? { action: { label: t("sync.status.reconnect"), onClick: onReconnect } } : {})}
            >
              {status.message ? coreText(status.message) : t("sync.status.paused_auth")}
            </InlineAlert>
          )}
          {status.state === "paused_quota" && (
            <InlineAlert tone="error" action={{ label: t("backup.retry"), onClick: onRunNow }}>
              {status.message ? coreText(status.message) : t("sync.status.paused_quota")}
            </InlineAlert>
          )}
          {status.state === "paused_version" && (
            <InlineAlert tone="error">
              {status.message ? coreText(status.message) : t("sync.status.paused_version")}
            </InlineAlert>
          )}
          {status.state === "error" && (
            <InlineAlert tone="error" action={{ label: t("backup.retry"), onClick: onRunNow }}>
              {status.message ? coreText(status.message) : t("backupAll.statusError")}
            </InlineAlert>
          )}
          {(status.state === "retrying" || status.state === "offline_pending") && (
            <InlineAlert tone="warning" action={{ label: t("backup.retry"), onClick: onRunNow }}>
              {status.retryAt !== undefined
                ? `${t("sync.status.offline_pending")} · ${t("backup.retryingAt", { when: when(status.retryAt) })}`
                : t("backupAll.retrying")}
            </InlineAlert>
          )}
        </div>
      </ViewSection>
  );
}

export function OAuthDestinationSection({
  provider, kind, d, status, connected, accountLabel, busy, oauth, openAuthUrl, lastAuthUrl, connecting, serviceName,
  builtInClientId, missingBuiltInSecret = false, showAdvanced, effectiveClientId, form, setForm, onConnect, onCancelConnect, onDisconnect, onSaveDestination,
}: {
  provider: OAuthProviderId;
  kind: DestinationConfig["kind"];
  d: DestinationConfig;
  status: UnifiedBackupStatus;
  connected: boolean;
  accountLabel: string;
  busy: boolean;
  oauth: OAuthPort | undefined;
  openAuthUrl: ((url: string) => void) | undefined;
  lastAuthUrl: MutableRefObject<string | null>;
  connecting: boolean;
  serviceName: string;
  builtInClientId: boolean;
  missingBuiltInSecret?: boolean;
  showAdvanced?: boolean;
  effectiveClientId: string;
  form: BackupForm;
  setForm: SetForm;
  onConnect: () => void;
  onCancelConnect: () => void;
  onDisconnect: () => void;
  onSaveDestination: (e: FormEvent) => void;
}) {
  const { t } = useTranslation();
  return (
      <div className="flex flex-col gap-3">
        {missingBuiltInSecret && (
          <InlineAlert tone="warning">{t("backupAll.googleSecretMissing")}</InlineAlert>
        )}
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
                <Button size="sm" variant="primary" disabled={busy} onClick={onConnect}>
                  {t("sync.status.reconnect")}
                </Button>
              )}
              <Button size="sm" onClick={onDisconnect}>{t("backup.disconnect")}</Button>
            </div>
          </div>
        ) : (
          <div className={cx(ACCOUNT_BAR, "flex-col !items-stretch")}>
            <div className="flex items-center gap-3">
              <BrandLogo brand={provider} size={28} />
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
                  {oauth?.cancel && <Button size="sm" onClick={onCancelConnect}>{t("backupAll.cancelAuthorize")}</Button>}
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
                  <Button size="sm" variant="primary" disabled={busy} onClick={onConnect}>{t("backupAll.connectWith", { service: serviceName })}</Button>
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

        {(showAdvanced ?? (!builtInClientId || missingBuiltInSecret)) && (
        <details open={!effectiveClientId || missingBuiltInSecret} className={DETAILS}>
          <summary className={SUMMARY}>{t("backupAll.advanced")}</summary>
          <form onSubmit={onSaveDestination} className="mt-3 flex flex-col gap-3">
            <label className={FIELD}>{t("backupAll.clientId")}
              <Input value={form.clientId || clientIdOf(d)} onChange={(e) => setForm({ ...form, clientId: e.target.value })} />
            </label>
            <label className={FIELD}>{t("backupAll.clientSecret")}
              <Input type="password" autoComplete="off" value={form.clientSecret} onChange={(e) => setForm({ ...form, clientSecret: e.target.value })} />
            </label>
            <p className={MUTED}>{t("backupAll.clientSecretHint")}</p>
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
  );
}

export function GitHubDestinationSection({
  d, accountLabel, busy, form, setForm, ghConnected, effectiveGhClientId, builtInGhClientId, ghDevice, ghCopied, ghRepos, loadingRepos,
  newRepoName, setNewRepoName, onStartDeviceFlow, onCopyAndOpen, onCancelDevice, onDisconnect, onChooseRepo, onRefreshRepos, onCreateRepo, onSaveDestination,
}: {
  d: DestinationConfig;
  accountLabel: string;
  busy: boolean;
  form: BackupForm;
  setForm: SetForm;
  ghConnected: boolean;
  effectiveGhClientId: string;
  builtInGhClientId: boolean;
  ghDevice: { userCode: string; verificationUri: string } | null;
  ghCopied: boolean;
  ghRepos: GitHubRepoSummary[];
  loadingRepos: boolean;
  newRepoName: string;
  setNewRepoName: (v: string) => void;
  onStartDeviceFlow: () => void;
  onCopyAndOpen: () => void;
  onCancelDevice: () => void;
  onDisconnect: () => void;
  onChooseRepo: (repo: GitHubRepoSummary) => void;
  onRefreshRepos: () => void;
  onCreateRepo: () => void;
  onSaveDestination: (e: FormEvent) => void;
}) {
  const { t } = useTranslation();
  return (
      <div className="flex flex-col gap-3">
        {ghConnected ? (
          <div className={ACCOUNT_BAR}>
            <div className="flex min-w-0 items-center gap-2">
              <Chip tone="success">{t("backupAll.connectedBadge")}</Chip>
              <span className="truncate text-[length:var(--text-ui-size)] font-medium text-[var(--c-text)]">
                {accountLabel ? t("backupAll.connectedAs", { account: accountLabel }) : t("backupAll.connected")}
              </span>
            </div>
            <Button size="sm" onClick={onDisconnect}>{t("backup.disconnect")}</Button>
          </div>
        ) : effectiveGhClientId && !ghDevice ? (
          <div>
            <Button size="sm" variant="primary" disabled={busy} onClick={onStartDeviceFlow}>{t("backupAll.githubConnect")}</Button>
          </div>
        ) : null}

        {ghDevice && (
          <div className="flex flex-col gap-2.5 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-raised)] p-3">
            <p className="text-[length:var(--text-ui-size)]">{t("backupAll.githubDevicePrompt")}</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="rounded-[var(--radius-base)] border border-[var(--c-border)] bg-[var(--c-card)] px-2.5 py-1 font-mono text-[length:var(--text-ui-size)] font-semibold tracking-wider text-[var(--c-text)]">{ghDevice.userCode}</code>
              <Button size="sm" variant="primary" onClick={onCopyAndOpen}>{t("backupAll.githubCopyAndOpen")}</Button>
              <Button size="sm" onClick={onCancelDevice}>{t("backupAll.cancel")}</Button>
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
                      if (chosen) onChooseRepo(chosen);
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
                  onClick={onRefreshRepos}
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
              <Button size="sm" disabled={busy || !newRepoName.trim()} onClick={onCreateRepo}>{t("backupAll.githubCreateRepo")}</Button>
            </div>
          </div>
        )}

        {!builtInGhClientId && (
        <details open={!ghConnected && !effectiveGhClientId} className={DETAILS}>
          <summary className={SUMMARY}>{t("backupAll.githubManualToken")}</summary>
          <form onSubmit={onSaveDestination} className="mt-3 flex flex-col gap-3">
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
  );
}
