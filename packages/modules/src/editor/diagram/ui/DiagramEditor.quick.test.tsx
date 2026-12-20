// Spec 017 (T-028): conexión rápida con botones «+», teclado y mini-selector al soltar en vacío.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { DiagramEditor } from "./DiagramEditor";
import { GRID_PREFS_KEY } from "../../canvas/ui/gridPrefs";
import { addNode, emptyDiagram, parseDiagram, serializeDiagram, type Diagram } from "@vnote/modules/content";

beforeEach(() => { try { localStorage.setItem(GRID_PREFS_KEY, JSON.stringify({ show: true, snap: false })); } catch { /* sin almacenamiento */ } });
const must = <T,>(r: { ok: boolean; value?: T; error?: { message: string } }): T => { if (!r.ok) throw new Error(r.error?.message); return r.value as T; };
const one = (): Diagram => addNode(emptyDiagram(), { shape: "process", x: 0, y: 0, id: "a", text: "A" }).diagram;
async function mount(d: Diagram) {
  const saved: string[] = [];
  await renderWithI18n(<DiagramEditor value={serializeDiagram(d)} onChange={(t) => { saved.push(t); }} />);
  return { saved, last: (): Diagram => must(parseDiagram(saved[saved.length - 1]!)) };
}
const select = () => fireEvent.click(document.querySelector('[data-id="a"]')!);
const canvas = () => document.querySelector<HTMLElement>(".react-flow")!;

describe("conexión rápida (spec 017, T-028)", () => {
  it("con una forma seleccionada aparecen 4 botones «+»; uno crea y conecta la siguiente, lista para escribir", async () => {
    const { last } = await mount(one());
    expect(document.querySelector("[data-quick-connect]")).toBeNull();
    select();
    expect(await screen.findAllByRole("button", { name: /^Añadir forma/ })).toHaveLength(4);
    await userEvent.click(screen.getByRole("button", { name: "Añadir forma a la derecha" }));
    const d = last();
    expect(d.nodes).toHaveLength(2);
    expect(d.edges[0]).toMatchObject({ from: { node: "a", anchor: "e" } });
    const field = await screen.findByRole("textbox", { name: "Editar el texto de la forma" });
    await userEvent.type(field, "Siguiente{Enter}");
    expect(last().nodes.find((n) => n.id !== "a")!.text).toBe("Siguiente");
  });

  it("Tab crea la siguiente a la derecha y Ctrl+Flecha en esa dirección", async () => {
    const { last } = await mount(one());
    select();
    fireEvent.keyDown(canvas(), { key: "Tab" });
    expect(last().edges[0]!.from).toMatchObject({ node: "a", anchor: "e" });
    await userEvent.keyboard("{Escape}");
    select();
    fireEvent.keyDown(canvas(), { key: "ArrowDown", ctrlKey: true });
    expect(last().edges.some((e) => "node" in e.from && e.from.node === "a" && e.from.anchor === "s")).toBe(true);
  });

  it("soltar un conector en vacío ofrece el mini-selector; elegir una forma la crea atada al conector", async () => {
    const { last } = await mount(one());
    fireEvent.mouseEnter(document.querySelector('[data-id="a"]')!);
    const hit = document.querySelector<SVGElement>('[data-anchor-group][data-node="a"][data-anchor="e"] [data-anchor-hit]')!;
    fireEvent.pointerDown(hit, { clientX: 140, clientY: 30, button: 0, pointerId: 1, pointerType: "mouse" });
    fireEvent.pointerMove(window, { clientX: 400, clientY: 200, pointerId: 1, pointerType: "mouse" });
    fireEvent.pointerUp(window, { clientX: 400, clientY: 200, pointerId: 1, pointerType: "mouse" });
    await act(async () => {});
    expect(last().edges[0]!.to).not.toHaveProperty("node");
    const picker = await screen.findByRole("toolbar", { name: "Elegir la forma nueva" });
    await userEvent.click(picker.querySelector('[data-pick-shape="cylinder"]')!);
    expect(screen.queryByRole("toolbar", { name: "Elegir la forma nueva" })).toBeNull();
    const d = last();
    expect(d.nodes.find((n) => n.shape === "cylinder")).toBeDefined();
    expect(d.edges[0]!.to).toHaveProperty("node");
  });
});
