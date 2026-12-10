// B-12 / T-077: auditoría axe y controles de accesibilidad (roles ARIA, etiquetas, teclado, icono+texto).
import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { renderWithI18n } from "../testSupport/renderWithI18n";
import { makeController } from "@vnote/modules/editor/testing/withController";
import { ClipperHelp } from "@vnote/modules/capture/ui";
import { Backlinks } from "@vnote/modules/editor/ui";
import {
  ConflictNotice,
  RestoreAllPanel,
  SyncOnboardingDialog,
  SyncStatusBadge,
} from "@vnote/modules/backup/ui";
import type { ConflictRecord, UnifiedBackupState } from "@vnote/modules/backup";

async function serious(root: Element) {
  const r = await axe.run(root, { rules: { "color-contrast": { enabled: false } }, runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
  return r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.html.slice(0, 120)) }));
}

describe("accesibilidad", () => {
  it("recortador, retroenlaces y restaurar todo no tienen infracciones graves", async () => {
    const { controller } = await makeController();
    const p = await controller.createPage(null, "Uno");
    if (!p.ok) throw new Error("x");
    const { container } = await renderWithI18n(<main><ClipperHelp /><Backlinks controller={controller} pageId={p.value.id} /><RestoreAllPanel restore={async () => ({ restored: 0 }) as never} onDone={() => {}} onCancel={() => {}} /></main>);
    await screen.findByText("Ninguna página enlaza aquí.");
    expect(await serious(container)).toEqual([]);
  });

  it("T-077: SyncStatusBadge cumple ARIA, icono+texto (no solo color) y foco por teclado", async () => {
    const user = userEvent.setup();
    const onSyncNow = vi.fn();
    const states: UnifiedBackupState[] = ["disconnected", "idle", "syncing", "ok", "offline_pending", "conflict", "paused_auth", "paused_quota", "paused_version", "error"];
    const { container, rerender } = await renderWithI18n(
      <main>
        <SyncStatusBadge status={{ state: "ok", lastSyncAt: 1_000 }} onSyncNow={onSyncNow} />
      </main>,
    );

    for (const state of states) {
      rerender(
        <main>
          <SyncStatusBadge
            status={{ state, lastSyncAt: 1_000 }}
            onSyncNow={onSyncNow}
            onReconnect={() => {}}
            onOpenConflicts={() => {}}
            onOpenSettings={() => {}}
          />
        </main>,
      );
      const badge = screen.getByRole("status");
      expect(badge).toHaveAttribute("aria-live", "polite");
      expect(badge.textContent?.trim().length).toBeGreaterThan(0);
      expect(badge.querySelector("svg")).not.toBeNull();
    }

    rerender(
      <main>
        <SyncStatusBadge status={{ state: "ok", lastSyncAt: 1_000 }} onSyncNow={onSyncNow} />
      </main>,
    );
    expect(await serious(container)).toEqual([]);

    const syncBtn = screen.getByRole("button", { name: "Sincronizar ahora" });
    syncBtn.focus();
    expect(syncBtn).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onSyncNow).toHaveBeenCalledTimes(1);
  });

  it("T-077: ConflictNotice cumple ARIA region, icono+texto, teclado y axe", async () => {
    const user = userEvent.setup();
    const onOpenPage = vi.fn();
    const onDismiss = vi.fn();
    const conflicts: ConflictRecord[] = [
      {
        id: "c-1",
        workspaceId: "ws-1",
        originalPageId: "p-1",
        conflictPageId: "p-1-conflict",
        title: "Redes (conflicto - Laptop, 2026-12-10)",
        sourceDeviceName: "Laptop",
        conflictAt: Date.UTC(2026, 11, 10, 10, 0),
      },
    ];
    const { container } = await renderWithI18n(
      <main>
        <ConflictNotice conflicts={conflicts} onOpenPage={onOpenPage} onDismiss={onDismiss} onDismissAll={() => {}} />
      </main>,
    );

    const region = screen.getByRole("region", { name: "Copias de conflicto detectadas" });
    expect(region).toBeInTheDocument();
    expect(region.querySelector("svg")).not.toBeNull();
    expect(await serious(container)).toEqual([]);

    const openConflictBtn = screen.getByRole("button", { name: "Abrir copia de conflicto" });
    openConflictBtn.focus();
    expect(openConflictBtn).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onOpenPage).toHaveBeenCalledWith("ws-1", "p-1-conflict");

    const dismissBtn = screen.getByRole("button", { name: "Marcar resuelto" });
    dismissBtn.focus();
    await user.keyboard(" ");
    expect(onDismiss).toHaveBeenCalledWith("c-1");
  });

  it("T-077: SyncOnboardingDialog cumple ARIA dialog, navegación por teclado y axe", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onCancel = vi.fn();
    const summary = { workspaceCount: 2, pageCount: 8, updatedAt: Date.UTC(2026, 11, 10, 9, 0), deviceName: "Equipo A" };

    const { container, rerender } = await renderWithI18n(
      <SyncOnboardingDialog
        open
        summary={summary}
        providerLabel="Google Drive"
        hasLocalData={false}
        onSelect={onSelect}
        onCancel={onCancel}
      />,
    );

    const dialogEmpty = screen.getByRole("dialog");
    expect(dialogEmpty).toHaveAccessibleName("Datos existentes detectados en tu cuenta");
    expect(await serious(document.body)).toEqual([]);

    rerender(
      <SyncOnboardingDialog
        open
        summary={summary}
        providerLabel="GitHub"
        hasLocalData
        onSelect={onSelect}
        onCancel={onCancel}
      />,
    );
    expect(await serious(document.body)).toEqual([]);

    const mergeBtn = screen.getByRole("button", { name: /Fusionar ambos/ });
    mergeBtn.focus();
    expect(mergeBtn).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith("merge");

    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
    void container;
  });
});
