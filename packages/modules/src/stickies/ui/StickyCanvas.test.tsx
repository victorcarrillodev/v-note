import { describe, it, expect, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "@vnote/shared/design";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { stickiesEsMX } from "../i18n/es-MX";
import { stickiesEn } from "../i18n/en";
import type { StickyNote } from "../domain/types";
import type { StickyCardActions } from "./StickyCard";
import { StickyCanvas } from "./StickyCanvas";

const renderSticky = (ui: Parameters<typeof renderWithDictionaries>[0]) =>
  renderWithDictionaries(ui, { "es-MX": stickiesEsMX, en: stickiesEn });

const note: StickyNote = {
  id: "n1", boardId: "b1", groupId: null, title: "Libre", body: "Texto", color: "yellow",
  tags: [], pinned: false, archived: false, trashedAt: null, sortOrder: 0,
  x: 40, y: 40, width: 240, height: 200, reminderAt: null, createdAt: 1, updatedAt: 1,
};

const actions: StickyCardActions = {
  onUpdate: vi.fn(), onToggleChecklist: vi.fn(), onPin: vi.fn(), onArchive: vi.fn(),
  onDuplicate: vi.fn(), onCopy: vi.fn(), onConvertToPage: vi.fn(), onExportMarkdown: vi.fn(),
  onTrash: vi.fn(), onRestore: vi.fn(), onDeleteForever: vi.fn(), onExpand: vi.fn(),
};

describe("StickyCanvas", () => {
  it("renderiza notas, grupos y crea grupo nuevo", async () => {
    const onCreateGroup = vi.fn();
    await renderSticky(
      <TooltipProvider>
        <StickyCanvas
          notes={[note]}
          groups={[{ id: "g1", boardId: "b1", title: "Grupo A", color: "gray", x: 10, y: 10, width: 320, height: 240 }]}
          actions={actions}
          onMoveNote={vi.fn()}
          onResizeNote={vi.fn()}
          onMoveGroup={vi.fn()}
          onRenameGroup={vi.fn()}
          onDeleteGroup={vi.fn()}
          onCreateGroup={onCreateGroup}
        />
      </TooltipProvider>,
    );

    expect(screen.getByTestId("canvas-note-n1")).toBeTruthy();
    expect(screen.getByTestId("sticky-group-g1")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /Nuevo grupo|New group/ }));
    expect(onCreateGroup).toHaveBeenCalledTimes(1);
  });

  it("actualiza coordenadas al arrastrar una nota", async () => {
    const onMoveNote = vi.fn();
    await renderSticky(
      <TooltipProvider>
        <StickyCanvas
          notes={[note]}
          groups={[]}
          actions={actions}
          onMoveNote={onMoveNote}
          onResizeNote={vi.fn()}
          onMoveGroup={vi.fn()}
          onRenameGroup={vi.fn()}
          onDeleteGroup={vi.fn()}
          onCreateGroup={vi.fn()}
        />
      </TooltipProvider>,
    );

    const canvas = screen.getByTestId("sticky-canvas");
    const handle = screen.getByTestId("sticky-card-n1").querySelector("[aria-label]")!;
    fireEvent.pointerDown(handle, { clientX: 0, clientY: 0, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 50, clientY: 30, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    expect(onMoveNote).toHaveBeenCalledWith("n1", 96, 64);
  });
});
