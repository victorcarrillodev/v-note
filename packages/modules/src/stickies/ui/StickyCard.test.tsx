import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider, stickySurface } from "@vnote/shared/design";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { stickiesEsMX } from "../i18n/es-MX";
import { stickiesEn } from "../i18n/en";
import { pagesEsMX } from "../../content/pages/i18n/es-MX";
import { pagesEn } from "../../content/pages/i18n/en";
import type { StickyGroup, StickyNote } from "../domain/types";
import { StickyCard, type StickyCardActions } from "./StickyCard";
import { StickyComposer } from "./StickyComposer";

const renderSticky = (ui: Parameters<typeof renderWithDictionaries>[0]) =>
  renderWithDictionaries(ui, {
    "es-MX": { ...stickiesEsMX, ...pagesEsMX },
    en: { ...stickiesEn, ...pagesEn },
  });

const sampleNote: StickyNote = {
  id: "n1",
  boardId: "b1",
  groupId: null,
  title: "Lista",
  body: "- [ ] Tarea 1\nTexto **negrita**",
  color: "#fcf75f",
  colorStyle: "fill",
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

const sampleGroups: StickyGroup[] = [
  { id: "g1", boardId: "b1", title: "Estudio", color: "#5f8efc", x: 0, y: 0, width: 320, height: 240, collapsed: false },
];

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
  onAssignGroup: vi.fn(),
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

  it("al hacer clic abre el modal de detalle y permite fijar la tarjeta", async () => {
    const actions = makeActions();
    await renderSticky(
      <TooltipProvider>
        <StickyCard note={sampleNote} actions={actions} />
      </TooltipProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Lista" }));
    expect(actions.onExpand).toHaveBeenCalledWith(sampleNote);

    await userEvent.click(screen.getByRole("button", { name: /Fijar arriba|Pin to top/ }));
    expect(actions.onPin).toHaveBeenCalledWith("n1", true);
  });

  it("expone data-sticky-color, data-sticky-style, selección (.vn-selected) y asignación de grupo en menú", async () => {
    const actions = makeActions();
    const onToggleSelect = vi.fn();
    await renderSticky(
      <TooltipProvider>
        <StickyCard
          note={{ ...sampleNote, colorStyle: "panel" }}
          actions={actions}
          groups={sampleGroups}
          selected
          onToggleSelect={onToggleSelect}
        />
      </TooltipProvider>,
    );

    const card = screen.getByTestId("sticky-card-n1");
    expect(card).toHaveAttribute("data-sticky-color", "#fcf75f");
    expect(card).toHaveAttribute("data-sticky-style", "panel");
    expect(card.className).toContain("vn-selected");

    await userEvent.click(screen.getByRole("button", { name: /Seleccionar sticky note|Select sticky note/ }));
    expect(onToggleSelect).toHaveBeenCalledWith("n1", true);

    await userEvent.click(screen.getByRole("button", { name: /Acciones de sticky note|Sticky note actions/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: /Estudio/ }));
    expect(actions.onAssignGroup).toHaveBeenCalledWith("n1", "g1");
  });

  it("propaga variables CSS locales (--c-text, --c-text-muted, --c-raised, --c-card) en fill oscuro, fill claro, panel y StickyComposer (RF-87)", async () => {
    const actions = makeActions();
    const darkSurface = stickySurface("#133472", "fill");
    const panelSurface = stickySurface("#fcf75f", "panel");
    const lightSurface = stickySurface("#fcf75f", "fill");

    await renderSticky(
      <TooltipProvider>
        <StickyCard note={{ ...sampleNote, id: "dark", color: "#133472", colorStyle: "fill" }} actions={actions} />
        <StickyCard note={{ ...sampleNote, id: "panel", color: "#fcf75f", colorStyle: "panel" }} actions={actions} />
        <StickyComposer defaultColor="#fcf75f" onCreate={vi.fn()} />
      </TooltipProvider>,
    );

    const darkCard = screen.getByTestId("sticky-card-dark");
    expect(darkCard.style.getPropertyValue("--c-text")).toBe(darkSurface.textColor);
    expect(darkCard.style.getPropertyValue("--c-text-muted")).toBe(darkSurface.mutedColor);
    expect(darkCard.style.getPropertyValue("--c-raised")).toBe(darkSurface.raisedColor);
    expect(darkCard.style.getPropertyValue("--c-card")).toBe(darkSurface.cardColor);

    const panelCard = screen.getByTestId("sticky-card-panel");
    expect(panelCard.style.getPropertyValue("--c-text")).toBe(panelSurface.textColor);
    expect(panelCard.style.getPropertyValue("--c-text-muted")).toBe(panelSurface.mutedColor);
    expect(panelCard.style.getPropertyValue("--c-card")).toBe(panelSurface.cardColor);

    // Al expandir StickyComposer, un ancestro de «Cerrar» hereda las variables de la superficie
    await userEvent.click(screen.getByRole("button", { name: /Escribe una sticky note|Write a sticky note/ }));
    const closeBtn = screen.getByRole("button", { name: /Cerrar|Close/ });
    let el: HTMLElement | null = closeBtn.parentElement;
    while (el && !el.style.getPropertyValue("--c-text")) el = el.parentElement;
    expect(el).not.toBeNull();
    expect(el!.style.getPropertyValue("--c-text")).toBe(lightSurface.textColor);
    expect(el!.style.getPropertyValue("--c-text-muted")).toBe(lightSurface.mutedColor);
  });
});
