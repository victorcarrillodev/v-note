import { describe, it, expect, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { TooltipProvider } from "@vnote/shared/design";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { stickiesEsMX } from "../i18n/es-MX";
import { stickiesEn } from "../i18n/en";
import { pagesEsMX } from "../../content/pages/i18n/es-MX";
import { pagesEn } from "../../content/pages/i18n/en";
import type { StickyGroup, StickyNote } from "../domain/types";
import type { StickyCardActions } from "./StickyCard";
import { StickyGrid } from "./StickyGrid";

const renderSticky = (ui: Parameters<typeof renderWithDictionaries>[0]) =>
  renderWithDictionaries(ui, {
    "es-MX": { ...stickiesEsMX, ...pagesEsMX },
    en: { ...stickiesEn, ...pagesEn },
  });

const makeNote = (id: string, over: Partial<StickyNote> = {}): StickyNote => ({
  id, boardId: "b1", groupId: null, title: `Nota ${id}`, body: "", color: "#fcf75f", colorStyle: "fill",
  tags: [], pinned: false, archived: false, trashedAt: null, sortOrder: 0,
  x: 40, y: 40, width: 240, height: 200, reminderAt: null, createdAt: 1, updatedAt: 1,
  ...over,
});

const actions: StickyCardActions = {
  onUpdate: vi.fn(), onToggleChecklist: vi.fn(), onPin: vi.fn(), onArchive: vi.fn(),
  onDuplicate: vi.fn(), onCopy: vi.fn(), onConvertToPage: vi.fn(), onExportMarkdown: vi.fn(),
  onTrash: vi.fn(), onRestore: vi.fn(), onDeleteForever: vi.fn(), onExpand: vi.fn(),
};

describe("StickyGrid", () => {
  it("separa notas fijadas arriba y reordena al arrastrar cuando no hay grupos", async () => {
    const onReorder = vi.fn();
    const notes = [makeNote("1", { pinned: true }), makeNote("2"), makeNote("3")];
    await renderSticky(
      <TooltipProvider>
        <StickyGrid notes={notes} actions={actions} onReorder={onReorder} />
      </TooltipProvider>,
    );

    expect(screen.getByRole("region", { name: /Fijadas|Pinned/ })).toBeTruthy();
    expect(screen.getByRole("region", { name: /Otras|Others/ })).toBeTruthy();

    const card2 = screen.getByTestId("sticky-card-2").parentElement!;
    const card3 = screen.getByTestId("sticky-card-3").parentElement!;
    fireEvent.dragStart(card2);
    fireEvent.dragOver(card3);
    fireEvent.drop(card3);
    expect(onReorder).toHaveBeenCalledWith(["1", "3", "2"]);
  });

  it("agrupa por secciones cuando existen grupos y omite vacíos con filtros activos", async () => {
    const groups: StickyGroup[] = [
      { id: "g1", boardId: "b1", title: "Sistemas", color: "#5f8efc", x: 0, y: 0, width: 320, height: 240, collapsed: false },
      { id: "g2", boardId: "b1", title: "Vacío", color: "#5ffc93", x: 0, y: 0, width: 320, height: 240, collapsed: false },
    ];
    const notes = [makeNote("1", { groupId: "g1" }), makeNote("2", { groupId: null })];

    const { rerender } = await renderSticky(
      <TooltipProvider>
        <StickyGrid notes={notes} groups={groups} actions={actions} onReorder={vi.fn()} />
      </TooltipProvider>,
    );

    expect(screen.getByTestId("grid-group-g1")).toBeInTheDocument();
    expect(screen.getByTestId("grid-group-g2")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /Sin grupo|Ungrouped/ })).toBeInTheDocument();

    await rerender(
      <TooltipProvider>
        <StickyGrid notes={notes} groups={groups} hasFilters actions={actions} onReorder={vi.fn()} />
      </TooltipProvider>,
    );

    expect(screen.getByTestId("grid-group-g1")).toBeInTheDocument();
    expect(screen.queryByTestId("grid-group-g2")).toBeNull();
  });

  it("reordena también con eventos de puntero (compatibilidad WebKitGTK/WebView2)", async () => {
    const onReorder = vi.fn();
    const notes = [makeNote("1"), makeNote("2"), makeNote("3")];
    await renderSticky(
      <TooltipProvider>
        <StickyGrid notes={notes} actions={actions} onReorder={onReorder} />
      </TooltipProvider>,
    );
    const card2 = screen.getByTestId("sticky-card-2").parentElement!;
    const card3 = screen.getByTestId("sticky-card-3").parentElement!;
    const originalElementsFromPoint = document.elementsFromPoint;
    document.elementsFromPoint = vi.fn(() => [card3]);
    try {
      fireEvent.pointerDown(card2, { button: 0, clientX: 10, clientY: 10 });
      fireEvent.pointerMove(window, { clientX: 40, clientY: 10 });
      fireEvent.pointerUp(window);
      expect(onReorder).toHaveBeenCalledWith(["1", "3", "2"]);
    } finally {
      document.elementsFromPoint = originalElementsFromPoint;
    }
  });
});
