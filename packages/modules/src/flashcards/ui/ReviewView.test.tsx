// T-072 (spec 015, RF-24): «Exportar a Anki» guarda el mazo completo como CSV con el guardado de la plataforma.
import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { cardState } from "../domain/index";
import { flashcardsReviewEsMX } from "../i18n/es-MX";
import type { StudyUiPort } from "../ports/studyUi";
import { ReviewView } from "./ReviewView";

const es = { study: { review: flashcardsReviewEsMX } };
const port: StudyUiPort = {
  listFlashcards: async () => [{ ...cardState({}), blockId: "b1", front: "¿Qué es TCP?", back: "Un protocolo \"fiable\"", pageId: "p", pageTitle: "Redes" }],
  saveFlashcard: async () => true,
};

describe("ReviewView → Exportar a Anki", () => {
  it("guarda un CSV con frente, reverso y la página como etiqueta, y lo avisa", async () => {
    const save = vi.fn(async (_name: string, _data: Blob) => {});
    await renderWithDictionaries(<ReviewView controller={port} now={() => new Date(2026, 11, 20).getTime()} onOpenPage={() => {}} saver={{ save }} />, { "es-MX": es });
    await userEvent.click(await screen.findByRole("button", { name: flashcardsReviewEsMX.ankiExport }));
    expect(save).toHaveBeenCalledTimes(1);
    const [name, blob] = save.mock.calls[0]!;
    expect(name).toBe("anki-2026-12-20.csv");
    const text = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsText(blob); });
    expect(text).toContain('¿Qué es TCP?,"Un protocolo ""fiable""",Redes');
    expect((await screen.findByRole("status")).textContent).toBe("Se exportó 1 tarjeta a «anki-2026-12-20.csv».");
  });

  it("si el guardado falla, avisa con un error", async () => {
    await renderWithDictionaries(<ReviewView controller={port} now={() => 0} onOpenPage={() => {}} saver={{ save: async () => { throw new Error("disco"); } }} />, { "es-MX": es });
    await userEvent.click(await screen.findByRole("button", { name: flashcardsReviewEsMX.ankiExport }));
    expect(await screen.findByText(flashcardsReviewEsMX.ankiFailed)).toBeInTheDocument();
  });
});
