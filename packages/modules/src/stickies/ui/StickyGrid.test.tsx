import { describe, it, expect, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { TooltipProvider } from "@vnote/shared/design";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { stickiesEsMX } from "../i18n/es-MX";
import { stickiesEn } from "../i18n/en";
import type { StickyNote } from "../domain/types";
import type { StickyCardActions } from "./StickyCard";
import { StickyGrid } from "./StickyGrid";

const renderSticky = (ui: Parameters<typeof renderWithDictionaries>[0]) => renderWithDictionaries(ui, { "es-MX": stickiesEsMX, en: stickiesEn });

const makeNote = (id: string, over: Partial<StickyNote> = {}): StickyNote => ({
  id, boardId: "b1", groupId: null, title: `Nota ${id}`, body: "", color: "yellow",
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
  it("separa notas fijadas arriba y reordena al arrastrar", async () => {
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
});
