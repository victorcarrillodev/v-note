import { describe, it, expect, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { renderWithI18n } from "./testSupport/renderWithI18n";
import { ConflictReviewDialog, type ConflictComparisonData, type ConflictReviewItem } from "./ConflictReviewDialog";

const ITEMS: ConflictReviewItem[] = [
  {
    id: "p1-conflict-aa",
    workspaceId: "ws-1",
    originalPageId: "p1",
    conflictPageId: "p1-conflict-aa",
    title: "Redes (conflicto - Windows, 2026-12-28 10:00)",
    sourceDeviceName: "Windows",
    conflictAt: Date.UTC(2026, 11, 28, 10, 0),
  },
  {
    id: "p2-conflict-bb",
    workspaceId: "ws-1",
    originalPageId: "p2",
    conflictPageId: "p2-conflict-bb",
    title: "Sistemas (conflicto - Tablet, 2026-12-28 11:00)",
    sourceDeviceName: "Tablet",
    conflictAt: Date.UTC(2026, 11, 28, 11, 0),
  },
];

const CMP_1: ConflictComparisonData = {
  conflictId: "p1-conflict-aa",
  workspaceId: "ws-1",
  originalPageId: "p1",
  conflictPageId: "p1-conflict-aa",
  localTitle: "Redes",
  remoteTitle: "Redes v2",
  localDeviceName: "Linux",
  remoteDeviceName: "Windows",
  localUpdatedAt: Date.UTC(2026, 11, 28, 9, 55),
  remoteUpdatedAt: Date.UTC(2026, 11, 28, 10, 0),
  metadataDiffs: ["icon"],
  sameContent: false,
  rows: [
    {
      status: "unchanged",
      local: { id: "b1", type: "paragraph", text: "Bloque igual", depth: 0 },
      remote: { id: "b1", type: "paragraph", text: "Bloque igual", depth: 0 },
    },
    {
      status: "changed",
      local: { id: "b2", type: "paragraph", text: "Versión Linux", depth: 0 },
      remote: { id: "b2", type: "paragraph", text: "Versión Windows", depth: 0 },
    },
    {
      status: "added",
      local: null,
      remote: { id: "b3", type: "codeBlock", text: "console.log(1)", depth: 0 },
    },
  ],
};

describe("ConflictReviewDialog (RF-107, RF-111)", () => {
  it("muestra comparación lado a lado, metadatos, filtro Solo diferencias, navegación y acciones", async () => {
    const user = userEvent.setup();
    const loadComparison = vi.fn(async (item: ConflictReviewItem) => ({
      ...CMP_1,
      conflictId: item.id,
      remoteDeviceName: item.sourceDeviceName,
    }));
    const onResolve = vi.fn(async () => {});
    const onClose = vi.fn();

    await renderWithI18n(
      <ConflictReviewDialog
        open
        conflicts={ITEMS}
        loadComparison={loadComparison}
        onResolve={onResolve}
        onClose={onClose}
      />,
    );

    expect((await screen.findAllByText("Versión Linux")).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Versión Windows").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Linux").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Windows").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Modificado/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Añadido/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Bloque igual").length).toBeGreaterThan(0);

    // Filtrar solo diferencias oculta bloques sin cambios
    await user.click(screen.getByRole("switch", { name: "Solo diferencias" }));
    await waitFor(() => expect(screen.queryAllByText("Bloque igual")).toHaveLength(0));

    // Navegación entre conflictos
    await user.click(screen.getByRole("button", { name: "Siguiente" }));
    await waitFor(() => expect(loadComparison).toHaveBeenCalledWith(ITEMS[1]));

    // Resolución «Usar la otra», «Conservar ambas», «Usar esta»
    await user.click(screen.getByRole("button", { name: "Usar la otra" }));
    expect(onResolve).toHaveBeenLastCalledWith(ITEMS[1], "keep_remote");
    await user.click(screen.getByRole("button", { name: "Conservar ambas" }));
    expect(onResolve).toHaveBeenLastCalledWith(ITEMS[1], "keep_both");
    await user.click(screen.getByRole("button", { name: "Usar esta" }));
    expect(onResolve).toHaveBeenLastCalledWith(ITEMS[1], "keep_local");
  });

  it("muestra error con Reintentar si falla la carga y estado vacío sin conflictos", async () => {
    const user = userEvent.setup();
    let fail = true;
    const loadComparison = vi.fn(async () => {
      if (fail) throw new Error("Fallo de lectura");
      return CMP_1;
    });

    const { rerender } = await renderWithI18n(
      <ConflictReviewDialog
        open
        conflicts={[ITEMS[0]!]}
        loadComparison={loadComparison}
        onResolve={async () => {}}
        onClose={() => {}}
      />,
    );

    expect(await screen.findByText("Fallo de lectura")).toBeInTheDocument();
    fail = false;
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect((await screen.findAllByText("Versión Linux")).length).toBeGreaterThan(0);

    rerender(
      <ConflictReviewDialog
        open
        conflicts={[]}
        loadComparison={loadComparison}
        onResolve={async () => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText("No hay conflictos pendientes")).toBeInTheDocument();
  });

  it("cumple accesibilidad (axe sin infracciones graves ni críticas)", async () => {
    await renderWithI18n(
      <ConflictReviewDialog
        open
        conflicts={[ITEMS[0]!]}
        loadComparison={async () => CMP_1}
        onResolve={async () => {}}
        onClose={() => {}}
      />,
    );
    await screen.findAllByText("Versión Linux");
    const result = await axe.run(document.body, {
      rules: { "color-contrast": { enabled: false } },
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    });
    const serious = result.violations
      .filter((v) => v.impact === "serious" || v.impact === "critical")
      .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.html.slice(0, 100)) }));
    expect(serious).toEqual([]);
  });
});
