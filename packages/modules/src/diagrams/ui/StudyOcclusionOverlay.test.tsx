import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { diagramsEsMX } from "../i18n/es-MX";
import { StudyOcclusionOverlay, useDiagramStudyMode, type StudyLabel } from "./StudyOcclusionOverlay";
import type { DiagramFlashcardPort } from "../ports/diagramPorts";

const labels: StudyLabel[] = [
  { id: "a", text: "TCP", rect: { x: 0, y: 0, w: 60, h: 20 } },
  { id: "b", text: "UDP", rect: { x: 80, y: 0, w: 60, h: 20 } },
];

function Harness({ flashcards, onLabels }: { flashcards?: DiagramFlashcardPort; onLabels?: (l: StudyLabel[]) => void }) {
  const study = useDiagramStudyMode(labels.map((l) => l.id));
  onLabels?.(labels);
  return (
    <div>
      {!study.active && <button onClick={study.toggle}>empezar</button>}
      <StudyOcclusionOverlay labels={labels} study={study} title="Transporte" {...(flashcards ? { flashcards } : {})} />
    </div>
  );
}

describe("Modo Repaso (spec 017, T-018)", () => {
  it("tapa cada etiqueta, la revela al clic y lleva la cuenta; revelar/ocultar todo y salir", async () => {
    const labelsBefore = structuredClone(labels);
    await renderWithDictionaries(<Harness />, { "es-MX": diagramsEsMX });
    expect(document.querySelector("[data-study-overlay]")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "empezar" }));
    expect(screen.getAllByRole("button", { name: "Haz clic para revelar" })).toHaveLength(2);
    expect(screen.getByRole("status")).toHaveTextContent("0 de 2 reveladas");
    await userEvent.click(document.querySelector<HTMLElement>('[data-occlusion="a"]')!);
    expect(screen.getAllByRole("button", { name: "Haz clic para revelar" })).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("1 de 2 reveladas");
    await userEvent.click(screen.getByRole("button", { name: "Revelar todo" }));
    expect(screen.queryByRole("button", { name: "Haz clic para revelar" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Ocultar todo" }));
    expect(screen.getAllByRole("button", { name: "Haz clic para revelar" })).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Salir de repaso" }));
    expect(document.querySelector("[data-study-overlay]")).toBeNull();
    expect(labels).toEqual(labelsBefore); // no muta el diagrama
  });

  it("crea una tarjeta con el título al frente y las etiquetas atrás", async () => {
    const createCard = vi.fn();
    await renderWithDictionaries(<Harness flashcards={{ createCard }} />, { "es-MX": diagramsEsMX });
    await userEvent.click(screen.getByRole("button", { name: "empezar" }));
    await userEvent.click(screen.getByRole("button", { name: "Crear tarjeta" }));
    expect(createCard).toHaveBeenCalledWith({ front: "Transporte", back: "TCP\nUDP" });
  });
});
