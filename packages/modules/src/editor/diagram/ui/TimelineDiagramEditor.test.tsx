import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { parseTimeline } from "@vnote/modules/content";
import { TimelineDiagramEditor } from "./TimelineDiagramEditor";

describe("TimelineDiagramEditor (spec 017, T-034)", () => {
  it("modo libre con orientación vertical: añade hitos con etiqueta y se guarda", async () => {
    const saved: string[] = [];
    await renderWithI18n(<TimelineDiagramEditor value="" onChange={(t) => saved.push(t)} />);
    await userEvent.click(screen.getByRole("radio", { name: "Etiquetas libres" }));
    await userEvent.click(screen.getByRole("radio", { name: "Vertical" }));
    await userEvent.click(screen.getByRole("button", { name: "Agregar evento" }));
    const box = screen.getByTestId("timeline-diagram");
    expect(box).toHaveAttribute("data-mode", "free");
    expect(box).toHaveAttribute("data-orientation", "vertical");
    const back = parseTimeline(saved.at(-1)!);
    expect(back.ok && [back.value.mode, back.value.orientation, back.value.events.length]).toEqual(["free", "vertical", 1]);
  });

  it("deshacer revierte el último cambio; bloqueado no muestra el panel", async () => {
    const saved: string[] = [];
    const { unmount } = await renderWithI18n(<TimelineDiagramEditor value="" onChange={(t) => saved.push(t)} />);
    await userEvent.click(screen.getByRole("button", { name: "Agregar evento" }));
    expect(document.querySelectorAll("[data-event-id]")).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(document.querySelectorAll("[data-event-id]")).toHaveLength(0);
    unmount();
    await renderWithI18n(<TimelineDiagramEditor value="" onChange={() => {}} editable={false} />);
    expect(screen.queryByRole("button", { name: "Agregar evento" })).toBeNull();
  });
});
