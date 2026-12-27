import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import type { TFunction } from "i18next";
import { applyDeferredPage, type ApplyRemoteSyncResult, type DeferredRemotePage } from "@vnote/modules/backup";
import { saveStatusStore } from "@vnote/modules/settings/ui";
import type { WorkspaceController } from "@vnote/modules/editor/ui";
import type { AppServices } from "./services";
import type { Opened, View } from "./App";

export type RemoteApplyDeps = {
  backup: AppServices["backup"];
  workspaces: AppServices["workspaces"];
  isPageActivelyEdited: (wsId: string, pageId: string) => boolean;
  openedRef: { readonly current: Opened | null };
  view: View;
  opened: Opened | null;
  handleRemoteAppliedRef: { current: (result: ApplyRemoteSyncResult) => Promise<void> };
  setWorkspacesVersion: Dispatch<SetStateAction<number>>;
  setOpened: Dispatch<SetStateAction<Opened | null>>;
  setNoWorkspaces: (v: boolean) => void;
  setView: (v: View) => void;
  setSyncNotice: (v: string | null) => void;
  tRef: { readonly current: TFunction };
  openWorkspace: (id: string) => Promise<WorkspaceController | null>;
};

/**
 * Aplica en la interfaz lo que trajo la sincronización: recarga espacios y páginas, y deja para después
 * las páginas que la persona edita en ese momento (guardia de edición activa, RF-3.4).
 */
export function useRemoteApply({
  backup, workspaces, isPageActivelyEdited, openedRef, view, opened, handleRemoteAppliedRef,
  setWorkspacesVersion, setOpened, setNoWorkspaces, setView, setSyncNotice, tRef, openWorkspace,
}: RemoteApplyDeps): void {
  const deferredPagesRef = useRef<DeferredRemotePage[]>([]);
  const flushingDeferredRef = useRef(false);

  const flushDeferredPages = useCallback(async () => {
    if (!backup || flushingDeferredRef.current || deferredPagesRef.current.length === 0) return;
    flushingDeferredRef.current = true;
    try {
      const remaining: DeferredRemotePage[] = [];
      let shouldRefreshOpen = false;
      for (const d of deferredPagesRef.current) {
        if (isPageActivelyEdited(d.workspaceId, d.pageId)) {
          remaining.push(d);
          continue;
        }
        const applied = await applyDeferredPage({ workspaces, assetsFor: backup.assetsFor }, d);
        if (!applied.ok) {
          remaining.push(d);
        } else if (openedRef.current?.workspace.id === d.workspaceId) {
          shouldRefreshOpen = true;
        }
      }
      deferredPagesRef.current = remaining;
      if (shouldRefreshOpen) await openedRef.current?.controller.refresh();
    } finally {
      flushingDeferredRef.current = false;
    }
  }, [backup, workspaces, isPageActivelyEdited]);

  useEffect(() => {
    void flushDeferredPages();
  }, [view, opened, flushDeferredPages]);

  useEffect(() => {
    if (!opened) return;
    return opened.controller.subscribe(() => { void flushDeferredPages(); });
  }, [opened, flushDeferredPages]);

  useEffect(() => {
    const onSaveStatus = () => { void flushDeferredPages(); };
    const offSave = saveStatusStore.subscribe(onSaveStatus);
    const onFocusOut = () => { setTimeout(() => { void flushDeferredPages(); }, 0); };
    const mainEl = document.getElementById("contenido");
    mainEl?.addEventListener("focusout", onFocusOut);
    return () => {
      offSave();
      mainEl?.removeEventListener("focusout", onFocusOut);
    };
  }, [flushDeferredPages]);

  handleRemoteAppliedRef.current = async (result: ApplyRemoteSyncResult) => {
    if (result.deferredPages.length > 0) {
      const byKey = new Map(deferredPagesRef.current.map((d) => [`${d.workspaceId}:${d.pageId}`, d]));
      for (const d of result.deferredPages) byKey.set(`${d.workspaceId}:${d.pageId}`, d);
      deferredPagesRef.current = [...byKey.values()];
    }

    if (result.appliedWorkspaces.length > 0 || result.deletedWorkspaces.length > 0) {
      setWorkspacesVersion((v) => v + 1);
    }

    if (result.activeWorkspaceDeleted) {
      const list = await workspaces.list();
      const rest = list.ok ? list.value : [];
      setOpened(null);
      if (rest.length === 0) {
        setNoWorkspaces(true);
        setView("workspaces");
        setSyncNotice(tRef.current("syncNotice.activeWorkspaceDeletedEmpty"));
      } else {
        setNoWorkspaces(false);
        await openWorkspace((rest.find((w) => w.isCaptureDefault) ?? rest[0]!).id);
        setSyncNotice(tRef.current("syncNotice.activeWorkspaceDeleted"));
      }
      return;
    }

    if (!openedRef.current && (result.appliedWorkspaces.length > 0 || result.appliedPages > 0)) {
      const list = await workspaces.list();
      if (list.ok && list.value.length > 0) {
        setNoWorkspaces(false);
        await openWorkspace((list.value.find((w) => w.isCaptureDefault) ?? list.value[0]!).id);
        return;
      }
    }

    const cur = openedRef.current;
    if (cur) {
      if (result.appliedWorkspaces.includes(cur.workspace.id)) {
        const list = await workspaces.list();
        const updatedWs = list.ok ? list.value.find((w) => w.id === cur.workspace.id) : undefined;
        if (updatedWs) {
          setOpened((prev) => (prev && prev.workspace.id === updatedWs.id ? { ...prev, workspace: updatedWs } : prev));
        }
      }
      if (result.appliedPages > 0 || result.deletedPages > 0) {
        await cur.controller.refresh();
      }
      await cur.controller.dictionary.load(); // el respaldo escribe las palabras del espacio en su base
    }
  };
}
