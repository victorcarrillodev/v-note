import { describe, it, expect, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "@vnote/shared/design";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { stickiesEsMX } from "../i18n/es-MX";
import { stickiesEn } from "../i18n/en";
import { pagesEsMX } from "../../content/pages/i18n/es-MX";
import { pagesEn } from "../../content/pages/i18n/en";
import type { StickyGroup, StickyNote } from "../domain/types";
import type { StickyCardActions } from "./StickyCard";
import { StickyCanvas } from "./StickyCanvas";

const renderSticky = (ui: Parameters<typeof renderWithDictionaries>[0]) =>
  renderWithDictionaries(ui, {
    "es-MX": { ...stickiesEsMX, ...pagesEsMX },
    en: { ...stickiesEn, ...pagesEn },
  });

const note: StickyNote = {
  id: "n1", boardId: "b1", groupId: null, title: "Libre", body: "Texto", color: "#fcf75f", colorStyle: "fill",
  tags: [], pinned: false, archived: false, trashedAt: null, sortOrder: 0,
  x: 40, y: 40, width: 240, height: 200, reminderAt: null, createdAt: 1, updatedAt: 1,
};

const group: StickyGroup = {
  id: "g1", boardId: "b1", title: "Grupo A", color: "#6b6a66", x: 10, y: 10, width: 320, height: 240, collapsed: false,
};

const actions: StickyCardActions = {
  onUpdate: vi.fn(), onToggleChecklist: vi.fn(), onPin: vi.fn(), onArchive: vi.fn(),
  onDuplicate: vi.fn(), onCopy: vi.fn(), onConvertToPage: vi.fn(), onExportMarkdown: vi.fn(),
  onTrash: vi.fn(), onRestore: vi.fn(), onDeleteForever: vi.fn(), onExpand: vi.fn(),
};

describe("StickyCanvas", () => {
  it("renderiza notas, grupos con contador/redimensión y crea grupo nuevo", async () => {
    const onCreateGroup = vi.fn();
    const onToggleCollapseGroup = vi.fn();
    await renderSticky(
      <TooltipProvider>
        <StickyCanvas
          notes={[{ ...note, groupId: "g1" }]}
          groups={[group]}
          actions={actions}
          onMoveNote={vi.fn()}
          onResizeNote={vi.fn()}
          onMoveGroup={vi.fn()}
          onToggleCollapseGroup={onToggleCollapseGroup}
          onRenameGroup={vi.fn()}
          onDeleteGroup={vi.fn()}
          onCreateGroup={onCreateGroup}
        />
      </TooltipProvider>,
    );

    expect(screen.getByTestId("canvas-note-n1")).toBeTruthy();
    expect(screen.getByTestId("sticky-group-g1")).toHaveAttribute("data-collapsed", "false");
    expect(screen.getByTestId("sticky-group-count-g1")).toHaveTextContent("1");
    expect(screen.getByTestId("sticky-group-resize-g1")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: /Colapsar grupo|Collapse group/ }));
    expect(onToggleCollapseGroup).toHaveBeenCalledWith("g1", true);

    await userEvent.click(screen.getByRole("button", { name: /Nuevo grupo|New group/ }));
    expect(onCreateGroup).toHaveBeenCalledTimes(1);
  });

  it("oculta cuerpo, tirador y notas miembro cuando el grupo está colapsado", async () => {
    await renderSticky(
      <TooltipProvider>
        <StickyCanvas
          notes={[{ ...note, groupId: "g1" }]}
          groups={[{ ...group, collapsed: true }]}
          actions={actions}
          onMoveNote={vi.fn()}
          onResizeNote={vi.fn()}
          onMoveGroup={vi.fn()}
          onRenameGroup={vi.fn()}
          onDeleteGroup={vi.fn()}
          onCreateGroup={vi.fn()}
        />
      </TooltipProvider>,
    );

    expect(screen.getByTestId("sticky-group-g1")).toHaveAttribute("data-collapsed", "true");
    expect(screen.queryByTestId("sticky-group-resize-g1")).toBeNull();
    expect(screen.queryByTestId("canvas-note-n1")).toBeNull();
  });

  it("actualiza coordenadas y detecta grupo destino al arrastrar una nota", async () => {
    const onMoveNote = vi.fn();
    const onDropNote = vi.fn();
    await renderSticky(
      <TooltipProvider>
        <StickyCanvas
          notes={[note]}
          groups={[{ ...group, x: 200, y: 0, width: 320, height: 240 }]}
          actions={actions}
          onMoveNote={onMoveNote}
          onDropNote={onDropNote}
          onResizeNote={vi.fn()}
          onMoveGroup={vi.fn()}
          onRenameGroup={vi.fn()}
          onDeleteGroup={vi.fn()}
          onCreateGroup={vi.fn()}
        />
      </TooltipProvider>,
    );

    const canvas = screen.getByTestId("sticky-canvas");
    const handle = screen.getByTestId("sticky-card-n1").querySelector(".vn-grab")!;
    fireEvent.pointerDown(handle, { clientX: 0, clientY: 0, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 50, clientY: 30, pointerId: 1 });
    expect(screen.getByText(/Soltar para agregar a Grupo A|Drop to add to Grupo A/)).toBeInTheDocument();
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    expect(onDropNote).toHaveBeenCalledWith("n1", 96, 64, "g1");
  });

  it("permite seleccionar notas y agrupar la selección", async () => {
    const onGroupSelected = vi.fn();
    await renderSticky(
      <TooltipProvider>
        <StickyCanvas
          notes={[note]}
          groups={[]}
          actions={actions}
          onMoveNote={vi.fn()}
          onResizeNote={vi.fn()}
          onMoveGroup={vi.fn()}
          onRenameGroup={vi.fn()}
          onDeleteGroup={vi.fn()}
          onCreateGroup={vi.fn()}
          onGroupSelected={onGroupSelected}
        />
      </TooltipProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: /Seleccionar sticky note|Select sticky note/ }));
    await userEvent.click(screen.getByRole("button", { name: /Agrupar selección|Group selection/ }));
    expect(onGroupSelected).toHaveBeenCalledWith(["n1"]);
  });
});
