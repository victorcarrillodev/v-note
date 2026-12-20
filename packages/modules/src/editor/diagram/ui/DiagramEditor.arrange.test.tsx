// Spec 017 (T-029): guías magnéticas, alinear/distribuir, auto-ordenar y copiar como Mermaid.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { DiagramEditor } from "./DiagramEditor";
import { SmartGuidesLayer } from "./SmartGuidesLayer";
import { GRID_PREFS_KEY } from "../../canvas/ui/gridPrefs";
import { addNode, connect, emptyDiagram, parseDiagram, serializeDiagram, type Diagram } from "@vnote/modules/content";

beforeEach(() => { try { localStorage.setItem(GRID_PREFS_KEY, JSON.stringify({ show: true, snap: false })); } catch { /* sin almacenamiento */ } });
const must = <T,>(r: { ok: boolean; value?: T; error?: { message: string } }): T => { if (!r.ok) throw new Error(r.error?.message); return r.value as T; };
const three = (): Diagram => {
  let d = emptyDiagram();
  d = addNode(d, { shape: "process", x: 0, y: 0, id: "a", text: "A" }).diagram;
  d = addNode(d, { shape: "process", x: 300, y: 90, id: "b", text: "B" }).diagram;
  d = addNode(d, { shape: "process", x: 700, y: 40, id: "c", text: "C" }).diagram;
  return d;
};
async function mount(d: Diagram) {
  const saved: string[] = [];
  await renderWithI18n(<DiagramEditor value={serializeDiagram(d)} onChange={(t) => { saved.push(t); }} />);
  return { saved, last: (): Diagram => must(parseDiagram(saved[saved.length - 1]!)) };
}
const pick = (...ids: string[]) => { fireEvent.click(document.querySelector(`[data-id="${ids[0]}"]`)!); fireEvent.keyDown(document, { key: "Control", code: "ControlLeft", ctrlKey: true }); for (const id of ids.slice(1)) fireEvent.click(document.querySelector(`[data-id="${id}"]`)!, { ctrlKey: true }); fireEvent.keyUp(document, { key: "Control", code: "ControlLeft" }); };

describe("guías magnéticas (spec 017, T-029)", () => {
  it("dibuja una línea por guía, vertical u horizontal, y nada si no hay guías", () => {
    const { container, rerender } = render(<svg><SmartGuidesLayer guides={[]} zoom={1} /></svg>);
    expect(container.querySelector("[data-smart-guide]")).toBeNull();
    rerender(<svg><SmartGuidesLayer guides={[{ axis: "x", pos: 50, from: 0, to: 100 }, { axis: "y", pos: 20, from: 0, to: 80 }]} zoom={2} /></svg>);
    const [v, h] = [...container.querySelectorAll("line")];
    expect([v!.getAttribute("x1"), v!.getAttribute("x2"), v!.getAttribute("y2")]).toEqual(["50", "50", "100"]);
    expect([h!.getAttribute("y1"), h!.getAttribute("x2")]).toEqual(["20", "80"]);
  });
});

describe("organizar el lienzo (spec 017, T-029)", () => {
  it("Auto-ordenar de arriba abajo reubica las formas en un solo paso deshacible", async () => {
    let d = three();
    d = must(connect(d, { node: "a", anchor: "s" }, { node: "b", anchor: "n" })).diagram;
    const { last, saved } = await mount(d);
    await userEvent.click(screen.getByRole("button", { name: "Organizar" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Auto-ordenar de arriba abajo" }));
    expect(saved).toHaveLength(1);
    const [a, b] = ["a", "b"].map((id) => last().nodes.find((n) => n.id === id)!);
    expect(b!.y).toBeGreaterThan(a!.y + a!.h);
    await act(async () => {});
  });

  it("Copiar como Mermaid deja el código en el portapapeles y avisa", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await mount(must(connect(three(), { node: "a", anchor: "e" }, { node: "b", anchor: "w" })).diagram);
    await userEvent.click(screen.getByRole("button", { name: "Organizar" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Copiar como Mermaid" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^flowchart/));
    expect(await screen.findByText(/Código Mermaid copiado/)).toBeInTheDocument();
  });

  it("con 2+ formas seleccionadas se ofrece alinear; distribuir solo con 3+", async () => {
    const { last } = await mount(three());
    pick("a", "b");
    await userEvent.click(await screen.findByRole("button", { name: "Alinear" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Arriba" }));
    const ys = ["a", "b"].map((id) => last().nodes.find((n) => n.id === id)!.y);
    expect(ys[0]).toBe(ys[1]);
    expect(screen.queryByRole("button", { name: "Distribuir" })).toBeNull();
    pick("a", "c"); // a y b ya estaban seleccionadas: Ctrl+clic en c añade la tercera
    fireEvent.click(document.querySelector('[data-id="b"]')!, { ctrlKey: true });
    expect(await screen.findByRole("button", { name: "Distribuir" })).toBeInTheDocument();
  });
});
