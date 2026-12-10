import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ConflictRecord } from "../ports/syncStatePort";
import { renderWithI18n } from "./testSupport/renderWithI18n";
import { ConflictNotice } from "./ConflictNotice";

const SAMPLE_CONFLICTS: ConflictRecord[] = [
  {
    id: "c1",
    workspaceId: "ws-1",
    originalPageId: "p-orig-1",
    conflictPageId: "p-conf-1",
    title: "Apuntes de Redes (conflicto - Laptop, 2026-12-09 18:00)",
    sourceDeviceName: "Laptop",
    conflictAt: Date.UTC(2026, 11, 9, 18, 0),
  },
  {
    id: "c2",
    workspaceId: "ws-2",
    originalPageId: "p-orig-2",
    conflictPageId: "p-conf-2",
    title: "Planificación (conflicto - Tablet, 2026-12-09 19:30)",
    sourceDeviceName: "Tablet",
    conflictAt: Date.UTC(2026, 11, 9, 19, 30),
  },
];

describe("ConflictNotice (T-065)", () => {
  it("devuelve null cuando no hay conflictos", async () => {
    const { container } = await renderWithI18n(
      <ConflictNotice conflicts={[]} onOpenPage={() => {}} onDismiss={() => {}} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("muestra aviso con role=region y aria-label, listando título, equipo origen y acciones por conflicto", async () => {
    const user = userEvent.setup();
    const onOpenPage = vi.fn();
    const onDismiss = vi.fn();
    const onDismissAll = vi.fn();

    await renderWithI18n(
      <ConflictNotice
        conflicts={SAMPLE_CONFLICTS}
        onOpenPage={onOpenPage}
        onDismiss={onDismiss}
        onDismissAll={onDismissAll}
      />,
    );

    const region = screen.getByRole("region", { name: "Copias de conflicto detectadas" });
    expect(region).toBeInTheDocument();
    expect(screen.getByText(/2 copia\(s\) de conflicto/i)).toBeInTheDocument();
    expect(screen.getByText(SAMPLE_CONFLICTS[0]!.title)).toBeInTheDocument();
    expect(screen.getByText(/^Laptop ·/)).toBeInTheDocument();
    expect(screen.getByText(SAMPLE_CONFLICTS[1]!.title)).toBeInTheDocument();
    expect(screen.getByText(/^Tablet ·/)).toBeInTheDocument();

    const openOriginals = screen.getAllByRole("button", { name: "Abrir original" });
    await user.click(openOriginals[0]!);
    expect(onOpenPage).toHaveBeenCalledWith("ws-1", "p-orig-1");

    const openConflicts = screen.getAllByRole("button", { name: "Abrir copia de conflicto" });
    await user.click(openConflicts[1]!);
    expect(onOpenPage).toHaveBeenCalledWith("ws-2", "p-conf-2");

    const dismissBtns = screen.getAllByRole("button", { name: "Marcar resuelto" });
    await user.click(dismissBtns[0]!);
    expect(onDismiss).toHaveBeenCalledWith("c1");

    await user.click(screen.getByRole("button", { name: "Descartar todos" }));
    expect(onDismissAll).toHaveBeenCalledTimes(1);
  });
});
