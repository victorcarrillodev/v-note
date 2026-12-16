import { coreText } from "@vnote/shared/i18n";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Card, InlineAlert, PlainButton, Tooltip } from "@vnote/shared/design";
import { BrandLogo, Icon } from "@vnote/shared/design";
import { Input } from "@vnote/shared/design";
import { ConfirmDialog } from "@vnote/shared/design";
import { Button } from "@vnote/shared/design";
import { Chip } from "@vnote/shared/design";
import { IconButton } from "@vnote/shared/design";
import { ViewLayout, ViewSection, VIEW_ROW } from "@vnote/shared/design";
import { Popover } from "@vnote/shared/design";
import { MUTED } from "@vnote/shared/design";
import { AccentPicker } from "@vnote/modules/content/ui";
import { WorkspaceAvatar } from "./WorkspaceAvatar";
import { assignWorkspaceColors } from "./workspaceColors";
import { useTranslation } from "react-i18next";
import { parseCustomAccent } from "@vnote/modules/content";
import { type Workspace, type WorkspaceManager } from "@vnote/modules/workspaces";

type DeleteInfo = { lastBackupAt: number | null; hasNoBackup: boolean; backupUnknown: boolean } | null;

export interface WorkspaceManagerViewProps {
  manager: WorkspaceManager;
  activeId: string | null;
  onOpen: (id: string) => void;
  onCreated?: (w: Workspace) => void;
  /** Se eliminó un espacio: quien muestra el espacio abierto decide a dónde ir. */
  onDeleted?: (id: string) => void;
  onUpdated?: () => void;
  onRevealLocation?: (location: string) => void;
  /** Solo escritorio: diálogo nativo para elegir la carpeta de datos del espacio nuevo (RF-25). */
  pickFolder?: () => Promise<string | null>;
  showSyncBanner?: boolean;
  onConnectDrive?: () => void;
  onConnectGitHub?: () => void;
  onDismissSyncPrompt?: () => void;
}

const PRESET_KEYS = [
  "workspace.presetNotes",
  "workspace.presetStudy",
  "workspace.presetSystems",
  "workspace.presetProjects",
] as const;

export function WorkspaceManagerView({
  manager,
  activeId,
  onOpen,
  onCreated,
  onDeleted,
  onUpdated,
  onRevealLocation,
  pickFolder,
  showSyncBanner = false,
  onConnectDrive,
  onConnectGitHub,
  onDismissSyncPrompt,
}: WorkspaceManagerViewProps) {
  const [folder, setFolder] = useState<string | null>(null);
  const { t, i18n } = useTranslation();
  const [items, setItems] = useState<Workspace[]>([]);
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Workspace | null>(null);
  const [info, setInfo] = useState<DeleteInfo>(null);
  const [typed, setTyped] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const r = await manager.list();
    if (r.ok) setItems(r.value);
  }, [manager]);
  useEffect(() => { void reload(); }, [reload]);
  const colors = useMemo(() => assignWorkspaceColors(items), [items]);

  const create = async () => {
    if (name.trim() === "") return;
    const r = await manager.create({ name, ...(folder ? { location: folder } : {}) });
    if (r.ok) { setError(null); setName(""); setFolder(null); await reload(); onCreated?.(r.value); }
    else setError(coreText(r.error.message));
  };
  const startDelete = async (ws: Workspace) => {
    setDeleting(ws); setTyped(""); setInfo(null); setDeleteError(null);
    const r = await manager.prepareDelete(ws.id);
    setInfo(r.ok ? { lastBackupAt: r.value.lastBackupAt, hasNoBackup: r.value.hasNoBackup, backupUnknown: r.value.backupUnknown === true } : { lastBackupAt: null, hasNoBackup: false, backupUnknown: true });
  };
  const confirmDelete = async () => {
    if (!deleting || busy) return;
    setBusy(true); setDeleteError(null);
    const r = await manager.delete(deleting.id, { typedName: typed }).catch(() => null);
    setBusy(false);
    if (r?.ok) { const id = deleting.id; setDeleting(null); await reload(); onDeleted?.(id); }
    else setDeleteError(r && !r.ok ? coreText(r.error.message) : t("workspace.deleteFailed"));
  };

  return (
    <ViewLayout title={t("workspace.title")} description={t("workspace.hint")}>
      {error && <InlineAlert tone="error">{error}</InlineAlert>}
      {showSyncBanner && (onConnectDrive || onConnectGitHub) && (
        <Card className="flex flex-col gap-3 p-4">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-md)] bg-[var(--c-raised)] text-[var(--c-accent)]">
              <Icon name="backup" size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[length:var(--text-ui-size)] font-semibold text-[var(--c-text)]">{t("workspace.syncBannerTitle")}</h2>
              <p className={MUTED}>{t("workspace.syncBannerDesc")}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onConnectDrive && (
              <Button size="sm" variant="secondary" onClick={onConnectDrive}>
                <BrandLogo brand="google-drive" size={16} />
                {t("workspace.syncDrive")}
              </Button>
            )}
            {onConnectGitHub && (
              <Button size="sm" variant="secondary" onClick={onConnectGitHub}>
                <BrandLogo brand="github" size={16} />
                {t("workspace.syncGitHub")}
              </Button>
            )}
            {onDismissSyncPrompt && (
              <Button size="sm" variant="ghost" onClick={onDismissSyncPrompt}>
                {t("workspace.syncDismiss")}
              </Button>
            )}
          </div>
        </Card>
      )}
      <ViewSection flush>
        <ul className="flex flex-col gap-2 p-2">
          {items.map((w) => (
            <li key={w.id}>
              <Card className={VIEW_ROW}>
              <Popover
                wide
                trigger={(
                  <PlainButton
                    aria-label={t("workspace.colorItem", { name: w.name })}
                    className="inline-flex shrink-0 cursor-pointer rounded-[var(--radius-md)]"
                  >
                    <WorkspaceAvatar name={w.name} color={colors.get(w.id)} size={28} />
                  </PlainButton>
                )}
              >
                <AccentPicker
                  value={w.color}
                  label={t("workspace.colorItem", { name: w.name })}
                  onChange={(c) => {
                    void manager.setColor(w.id, parseCustomAccent(c)).then(async (r) => {
                      if (r.ok) { await reload(); onUpdated?.(); }
                    });
                  }}
                />
              </Popover>
              <div className="flex min-w-0 flex-1 flex-col">
                {renaming === w.id ? (
                  <Input
                    autoFocus
                    aria-label={t("workspace.newName", { name: w.name })}
                    defaultValue={w.name}
                    onKeyDown={async (e) => {
                      if (e.key === "Enter") { await manager.rename(w.id, e.currentTarget.value); setRenaming(null); await reload(); onUpdated?.(); }
                      if (e.key === "Escape") setRenaming(null);
                    }}
                  />
                ) : (
                  <PlainButton aria-label={t("workspace.open", { name: w.name })} aria-current={w.id === activeId ? "true" : undefined} onClick={() => onOpen(w.id)} className="truncate rounded text-left font-medium hover:underline">
                    {w.name}
                  </PlainButton>
                )}
                {onRevealLocation && <Tooltip label={w.location}><code className={`truncate ${MUTED}`}>{w.location}</code></Tooltip>}
              </div>
              {w.id === activeId && <Chip tone="info">{t("workspace.current")}</Chip>}
              {w.isCaptureDefault && <Chip>{t("capture.isDefault")}</Chip>}
              <div className="flex shrink-0 items-center">
                {onRevealLocation && <IconButton icon="folder" label={t("workspace.revealItem", { name: w.name })} onClick={() => onRevealLocation(w.location)} />}
                <IconButton icon="inbox" label={t("capture.useWorkspace", { name: w.name })} aria-pressed={w.isCaptureDefault} disabled={w.isCaptureDefault} onClick={() => void manager.setCaptureDefault(w.id).then(reload)} />
                <IconButton icon="edit" label={t("workspace.renameItem", { name: w.name })} onClick={() => setRenaming(w.id)} />
                <IconButton icon="delete" label={t("workspace.deleteItem", { name: w.name })} className="hover:text-[var(--c-danger)]" onClick={() => void startDelete(w)} />
              </div>
              </Card>
            </li>
          ))}
        </ul>
      </ViewSection>

      <ViewSection title={t("workspace.newSection")}>
        <div className="flex flex-wrap items-center gap-2">
          <Input aria-label={t("workspace.namePlaceholder")} placeholder={t("workspace.namePlaceholder")} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void create()} className="max-w-xs" />
          {pickFolder && <Button onClick={() => void pickFolder().then((f) => { if (f) setFolder(f); }).catch(() => {})}>{t("workspace.pickFolder")}</Button>}
          <Button variant="primary" onClick={() => void create()}>{t("workspace.create")}</Button>
          {folder && <span className={`w-full truncate ${MUTED}`}>{folder}</span>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className={MUTED}>{t("workspace.suggestions")}</span>
          {PRESET_KEYS.map((key) => {
            const preset = t(key);
            return (
              <Button key={key} size="sm" variant="ghost" onClick={() => setName(preset)}>
                {preset}
              </Button>
            );
          })}
        </div>
      </ViewSection>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(o) => { if (!o) setDeleting(null); }}
        title={t("workspace.delete")}
        description={info ? (info.backupUnknown ? t("workspace.backupUnknown") : info.hasNoBackup ? t("workspace.noBackup") : t("workspace.lastBackup", { date: new Date(info.lastBackupAt!).toLocaleString(i18n.language) })) : ""}
        confirmLabel={t("workspace.confirmDelete")}
        cancelLabel={t("workspace.cancel")}
        confirmDisabled={typed !== deleting?.name || busy}
        closeOnConfirm={false}
        onConfirm={() => void confirmDelete()}
      >
        <label className="flex flex-col gap-1">
          <span>{t("workspace.typeNameToDelete", { name: deleting?.name ?? "" })}</span>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} />
        </label>
        {deleteError && <p role="alert" className="text-[length:var(--text-ui-small-size)] text-[var(--c-danger)]">{deleteError}</p>}
      </ConfirmDialog>
    </ViewLayout>
  );
}
