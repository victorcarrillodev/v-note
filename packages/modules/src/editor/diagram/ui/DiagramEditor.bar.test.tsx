// Spec 017 (T-030): barra limpia, «Más figuras», título/pie, solo lectura y atajos de una tecla.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { DiagramEditor } from "./DiagramEditor";
import { GRID_PREFS_KEY } from "../../canvas/ui/gridPrefs";
import { addNode, emptyDiagram, parseDiagram, serializeDiagram, setDiagramMeta, type Diagram } from "@vnote/modules/content";

beforeEach(() => { try { localStorage.setItem(GRID_PREFS_KEY, JSON.stringify({ show: true, snap: false })); } catch { /* sin almacenamiento */ } });
const must = <T,>(r: { ok: boolean; value?: T; error?: { message: string } }): T => { if (!r.ok) throw new Error(r.error?.message); return r.value as T; };
async function mount(d: Diagram, editable = true) {
  const saved: string[] = [];
  await renderWithI18n(<DiagramEditor value={serializeDiagram(d)} editable={editable} onChange={(t) => { saved.push(t); }} />);
  return { saved, last: (): Diagram => must(parseDiagram(saved[saved.length - 1]!)) };
}
const one = () => addNode(emptyDiagram(), { shape: "process", x: 0, y: 0, id: "a", text: "A" }).diagram;

describe("barra del diagrama (spec 017, T-030)", () => {
  it("«Más figuras» busca y añade una figura v3", async () => {
    const { last } = await mount(emptyDiagram());
    await userEvent.click(screen.getByRole("button", { name: "Más figuras" }));
    await userEvent.type(await screen.findByRole("textbox", { name: "Buscar figura" }), "base");
    await userEvent.click(document.querySelector('[data-more-shape="cylinder"]')!);
    expect(last().nodes[0]!.shape).toBe("cylinder");
  });

  it("una tecla inserta la figura cuando nada está seleccionado", async () => {
    const { last } = await mount(emptyDiagram());
    fireEvent.keyDown(document.querySelector(".react-flow")!, { key: "d" });
    expect(last().nodes[0]!.shape).toBe("decision");
  });

  it("título y pie se editan y se guardan; el estilo cambia el aspecto", async () => {
    const { last } = await mount(one());
    await userEvent.click(screen.getByRole("button", { name: "Agregar título" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Título del diagrama (opcional)" }), "Mi flujo{Enter}");
    expect(last().meta?.title).toBe("Mi flujo");
    await userEvent.click(screen.getByRole("button", { name: "Estilo" }));
    await userEvent.click(await screen.findByRole("radio", { name: /Boceto/ }));
    expect(last().meta?.look).toBe("sketch");
  });

  it("bloqueado: muestra título y pie sin barra, sin edición ni conexión rápida", async () => {
    await mount(setDiagramMeta(one(), { title: "Red", caption: "Figura 1" }), false);
    expect(screen.getByRole("heading", { name: "Red" })).toBeInTheDocument();
    expect(screen.getByText("Figura 1")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Más figuras" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.doubleClick(document.querySelector('[data-shape="process"]')!);
    expect(screen.queryByRole("textbox", { name: "Editar el texto de la forma" })).toBeNull();
  });
});

describe("Modo repaso del lienzo libre", () => {
  it("tapa las etiquetas y las revela al pulsar", async () => {
    const { addNode, emptyDiagram, serializeDiagram } = await import("@vnote/modules/content");
    const d = addNode(emptyDiagram(), { shape: "process", x: 0, y: 0, text: "Secreto" }).diagram;
    await renderWithI18n(<DiagramEditor value={serializeDiagram(d)} editable={false} onChange={() => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: "Repaso" }));
    expect(document.querySelectorAll("[data-occlusion]")).toHaveLength(1);
    fireEvent.click(document.querySelector("[data-occlusion]")!); // sin mousedown: d3-zoom exige event.view, que jsdom no da
    expect(document.querySelectorAll("[data-occlusion]")).toHaveLength(0);
  });
});
