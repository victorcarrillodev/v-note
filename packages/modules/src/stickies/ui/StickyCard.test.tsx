import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "@vnote/shared/design";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { stickiesEsMX } from "../i18n/es-MX";
import { stickiesEn } from "../i18n/en";
import type { StickyNote } from "../domain/types";
import { StickyCard, type StickyCardActions } from "./StickyCard";

const renderSticky = (ui: Parameters<typeof renderWithDictionaries>[0]) => renderWithDictionaries(ui, { "es-MX": stickiesEsMX, en: stickiesEn });

const sampleNote: StickyNote = {
  id: "n1",
  boardId: "b1",
  groupId: null,
  title: "Lista",
  body: "- [ ] Tarea 1\nTexto **negrita**",
  color: "yellow",
  tags: ["estudio"],
  pinned: false,
  archived: false,
  trashedAt: null,
  sortOrder: 0,
  x: 40,
  y: 40,
  width: 240,
  height: 200,
  reminderAt: null,
  createdAt: 1,
  updatedAt: 1,
};

const makeActions = (): StickyCardActions => ({
  onUpdate: vi.fn(),
  onToggleChecklist: vi.fn(),
  onPin: vi.fn(),
  onArchive: vi.fn(),
  onDuplicate: vi.fn(),
  onCopy: vi.fn(),
  onConvertToPage: vi.fn(),
  onExportMarkdown: vi.fn(),
  onTrash: vi.fn(),
  onRestore: vi.fn(),
  onDeleteForever: vi.fn(),
  onExpand: vi.fn(),
});

describe("StickyCard", () => {
  it("marca una casilla de verificación con un clic sin abrir edición", async () => {
    const actions = makeActions();
    await renderSticky(
      <TooltipProvider>
        <StickyCard note={sampleNote} actions={actions} />
      </TooltipProvider>,
    );

    const checkbox = screen.getByRole("checkbox");
    await userEvent.click(checkbox);
    expect(actions.onToggleChecklist).toHaveBeenCalledWith("n1", 0);
    expect(screen.queryByRole("button", { name: /Listo|Done/ })).toBeNull();
  });

  it("permite edición inline y guarda al confirmar", async () => {
    const actions = makeActions();
    await renderSticky(
      <TooltipProvider>
        <StickyCard note={sampleNote} actions={actions} />
      </TooltipProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Lista" }));
    const titleInput = screen.getByLabelText(/Título|Title/);
    await userEvent.clear(titleInput);
    await userEvent.type(titleInput, "Nuevo título");
    await userEvent.click(screen.getByRole("button", { name: /Listo|Done/ }));

    expect(actions.onUpdate).toHaveBeenCalledWith("n1", {
      title: "Nuevo título",
      body: sampleNote.body,
    });
  });
});
