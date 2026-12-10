import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UnifiedBackupState, UnifiedBackupStatus } from "../application/unifiedBackupController";
import { renderWithI18n } from "./testSupport/renderWithI18n";
import { SyncStatusBadge } from "./SyncStatusBadge";

const ALL_STATES: UnifiedBackupState[] = [
  "disconnected",
  "idle",
  "syncing",
  "ok",
  "offline_pending",
  "conflict",
  "retrying",
  "paused_auth",
  "paused_quota",
  "paused_version",
  "error",
];

describe("SyncStatusBadge (T-064)", () => {
  it.each(ALL_STATES)("muestra siempre icono + texto y role=status para el estado %s", async (state) => {
    const status: UnifiedBackupStatus = { state, lastSyncAt: state === "ok" ? 1_000 : null };
    const { container } = await renderWithI18n(<SyncStatusBadge status={status} />);

    const region = screen.getByRole("status");
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region.textContent?.trim().length).toBeGreaterThan(0);
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("muestra acciones contextuales según el estado (Sincronizar ahora, Reconectar, Ver conflictos, Actualizar app)", async () => {
    const user = userEvent.setup();
    const onSyncNow = vi.fn();
    const onReconnect = vi.fn();
    const onOpenConflicts = vi.fn();
    const onOpenSettings = vi.fn();

    const { rerender } = await renderWithI18n(
      <SyncStatusBadge
        status={{ state: "ok", lastSyncAt: 1_000 }}
        onSyncNow={onSyncNow}
        onReconnect={onReconnect}
        onOpenConflicts={onOpenConflicts}
        onOpenSettings={onOpenSettings}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Sincronizar ahora" }));
    expect(onSyncNow).toHaveBeenCalledTimes(1);

    rerender(
      <SyncStatusBadge
        status={{ state: "paused_auth", lastSyncAt: null }}
        onSyncNow={onSyncNow}
        onReconnect={onReconnect}
        onOpenConflicts={onOpenConflicts}
        onOpenSettings={onOpenSettings}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Reconectar cuenta" }));
    expect(onReconnect).toHaveBeenCalledTimes(1);

    rerender(
      <SyncStatusBadge
        status={{ state: "conflict", lastSyncAt: 1_000 }}
        onSyncNow={onSyncNow}
        onReconnect={onReconnect}
        onOpenConflicts={onOpenConflicts}
        onOpenSettings={onOpenSettings}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Revisar conflictos" }));
    expect(onOpenConflicts).toHaveBeenCalledTimes(1);

    rerender(
      <SyncStatusBadge
        status={{ state: "paused_version", lastSyncAt: null }}
        onSyncNow={onSyncNow}
        onReconnect={onReconnect}
        onOpenConflicts={onOpenConflicts}
        onOpenSettings={onOpenSettings}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Actualizar app" }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it("no muestra el botón de sincronizar mientras está en curso (syncing)", async () => {
    await renderWithI18n(
      <SyncStatusBadge
        status={{ state: "syncing", lastSyncAt: null }}
        onSyncNow={() => {}}
      />,
    );
    expect(screen.queryByRole("button", { name: "Sincronizar ahora" })).toBeNull();
  });
});
