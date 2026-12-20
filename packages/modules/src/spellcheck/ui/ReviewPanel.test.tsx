// T-16 (S10): panel de revisión de todo el documento.
import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { spellcheckEsMX } from "../i18n/es-MX";
import { spellcheckEn } from "../i18n/en";
import { ReviewPanel } from "./ReviewPanel";

const render = (ui: React.ReactElement) => renderWithDictionaries(ui, { "es-MX": spellcheckEsMX, en: spellcheckEn });
const errors = [{ text: "uno", from: 1, to: 4 }, { text: "dos", from: 10, to: 13 }, { text: "tres", from: 20, to: 24 }];

describe("ReviewPanel", () => {
  it("muestra el conteo y la lista de errores", async () => {
    render(<ReviewPanel errors={errors} onJump={() => {}} />);
    expect(await screen.findByText("3 errores")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Ir al error/ })).toHaveLength(3);
  });
  it("sin errores lo dice", async () => {
    render(<ReviewPanel errors={[]} onJump={() => {}} />);
    expect(await screen.findByText("No hay errores ortográficos.")).toBeInTheDocument();
  });
  it("un solo error usa el singular", async () => {
    render(<ReviewPanel errors={errors.slice(0, 1)} onJump={() => {}} />);
    expect(await screen.findByText("1 error")).toBeInTheDocument();
  });
  it("clic en un error salta a él", async () => {
    const onJump = vi.fn();
    render(<ReviewPanel errors={errors} onJump={onJump} />);
    await userEvent.click(await screen.findByRole("button", { name: "Ir al error «dos»" }));
    expect(onJump).toHaveBeenCalledWith(errors[1]);
  });
  it("siguiente y anterior recorren los errores de forma circular", async () => {
    const onJump = vi.fn(); const user = userEvent.setup();
    render(<ReviewPanel errors={errors} onJump={onJump} />);
    const next = await screen.findByRole("button", { name: "Siguiente error" });
    await user.click(next); await user.click(next);
    expect(onJump.mock.calls.map((c) => c[0].text)).toEqual(["uno", "dos"]);
    await user.click(screen.getByRole("button", { name: "Error anterior" }));
    expect(onJump).toHaveBeenLastCalledWith(errors[0]);
    await user.click(screen.getByRole("button", { name: "Error anterior" })); // desde el primero, vuelve al último
    expect(onJump).toHaveBeenLastCalledWith(errors[2]);
  });
  it("con la lista vacía los botones de navegación están deshabilitados", async () => {
    render(<ReviewPanel errors={[]} onJump={() => {}} />);
    expect(await screen.findByRole("button", { name: "Siguiente error" })).toBeDisabled();
  });
  it("distingue categorías, filtra y permite reemplazar estilo Word", async () => {
    const onReplace = vi.fn();
    const rich = [
      { text: "cassa", from: 0, to: 5, kind: "spelling" as const, suggestions: ["casa"], isError: true },
      { text: "xqz", from: 6, to: 9, kind: "doubt" as const, suggestions: [], isError: true },
      { text: "backend", from: 10, to: 17, kind: "english" as const, suggestions: [], isError: false },
      { text: "Como estas?", from: 18, to: 29, kind: "question" as const, suggestions: ["¿Cómo estás?"], isError: true },
    ];
    const user = userEvent.setup();
    render(<ReviewPanel errors={rich} onJump={() => {}} onReplace={onReplace} />);
    expect(await screen.findByText("3 errores")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reemplazar por «casa»" }));
    expect(onReplace).toHaveBeenCalledWith(rich[0], "casa");
    await user.click(screen.getByRole("button", { name: /^Inglés \d/ }));
    expect(screen.getByText("Palabra reconocida en inglés; no se marca como error ortográfico.")).toBeInTheDocument();
  });
});

describe("ReviewPanel: Cambiar por", () => {
  const withSug = [{ text: "cassa", from: 1, to: 6, kind: "spelling" as const, suggestions: ["casa", "caza"] }];
  it("trae la primera sugerencia, permite editarla y cambia con Enter", async () => {
    const onReplace = vi.fn(); const user = userEvent.setup();
    render(<ReviewPanel errors={withSug} onJump={() => {}} onReplace={onReplace} />);
    const box = await screen.findByRole("textbox", { name: "Cambiar por" });
    expect(box).toHaveValue("casa");
    await user.clear(box); await user.type(box, "cosa{Enter}");
    expect(onReplace).toHaveBeenCalledWith(withSug[0], "cosa");
  });
  it("«Cambiar todas» usa el texto del campo", async () => {
    const onReplaceAll = vi.fn();
    render(<ReviewPanel errors={withSug} onJump={() => {}} onReplace={() => {}} onReplaceAll={onReplaceAll} />);
    await userEvent.click(await screen.findByRole("button", { name: "Cambiar todas" }));
    expect(onReplaceAll).toHaveBeenCalledWith(withSug[0], "casa");
  });
  it("agrupa por tipo, navega con flechas y ejecuta «Corregir todo lo seguro»", async () => {
    const onJump = vi.fn();
    const onFixAllSafe = vi.fn();
    const user = userEvent.setup();
    const list = [
      { text: "tambien", from: 0, to: 7, kind: "spelling" as const, suggestions: ["también"], isError: true },
      { text: "teh", from: 10, to: 13, kind: "spelling" as const, suggestions: ["the"], isError: true },
      { text: "subir arriba", from: 20, to: 32, kind: "doubt" as const, suggestions: ["subir"], isError: true },
    ];
    render(<ReviewPanel errors={list} onJump={onJump} onFixAllSafe={onFixAllSafe} />);
    const btn = await screen.findByRole("button", { name: "Corregir 2 seguras" });
    await user.click(btn);
    expect(onFixAllSafe).toHaveBeenCalledWith([
      { error: list[0], replacement: "también" },
      { error: list[1], replacement: "the" },
    ]);
    await user.keyboard("{ArrowDown}");
    expect(onJump).toHaveBeenCalledWith(list[0]);
    await user.keyboard("{ArrowDown}");
    expect(onJump).toHaveBeenCalledWith(list[1]);
    await user.keyboard("{ArrowUp}");
    expect(onJump).toHaveBeenCalledWith(list[0]);
  });
});
