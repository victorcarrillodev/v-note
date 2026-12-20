// Spec 017 (T-026): figuras v3, formato inline, esquema/aspecto y edición del texto dentro de la forma.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { DiagramEditor } from "./DiagramEditor";
import { GRID_PREFS_KEY } from "../../canvas/ui/gridPrefs";
import { addNode, connect, emptyDiagram, setEdgeLabel, parseDiagram, serializeDiagram, setDiagramMeta, type Diagram } from "@vnote/modules/content";

beforeEach(() => { try { localStorage.setItem(GRID_PREFS_KEY, JSON.stringify({ show: true, snap: false })); } catch { /* sin almacenamiento */ } });

const must = <T,>(r: { ok: boolean; value?: T; error?: { message: string } }): T => { if (!r.ok) throw new Error(r.error?.message); return r.value as T; };
const diagram = (shape: "process" | "entity" | "cylinder", text: string, meta?: Parameters<typeof setDiagramMeta>[1]): Diagram => {
  const d = addNode(emptyDiagram(), { shape, x: 0, y: 0, id: "a", text }).diagram;
  return meta ? setDiagramMeta(d, meta) : d;
};
async function mount(d: Diagram) {
  const saved: string[] = [];
  const onChange = vi.fn((text: string) => { saved.push(text); });
  await renderWithI18n(<DiagramEditor value={serializeDiagram(d)} onChange={onChange} />);
  return { saved, last: (): Diagram => must(parseDiagram(saved[saved.length - 1]!)) };
}
const shape = (name: string) => document.querySelector<HTMLElement>(`[data-shape="${name}"]`)!;

describe("figuras y texto (spec 017, T-026)", () => {
  it("una figura v3 dibuja su contorno SVG y una entidad muestra columnas con PK", async () => {
    await mount(diagram("cylinder", "BD"));
    expect(document.querySelector('[data-v3-outline="cylinder"] path')).not.toBeNull();
    document.body.innerHTML = "";
    await mount(diagram("entity", "Alumno\nPK id: int\nnombre: text"));
    expect(document.querySelectorAll("[data-entity-row]")).toHaveLength(2);
    expect(screen.getByText("PK")).toBeInTheDocument();
  });

  it("el formato ligero se dibuja como negrita, cursiva y código, sin HTML", async () => {
    await mount(diagram("process", "**fuerte** *suave* `x=1` <b>no</b>"));
    const g = shape("process");
    expect(g.querySelector("strong")?.textContent).toBe("fuerte");
    expect(g.querySelector("em")?.textContent).toBe("suave");
    expect(g.querySelector("code")?.textContent).toBe("x=1");
    expect(g.querySelector("b")).toBeNull();
    expect(g.textContent).toContain("<b>no</b>");
  });

  it("el esquema y el aspecto del diagrama cambian los colores y la fuente de las formas", async () => {
    await mount(diagram("process", "A", { scheme: "monochrome", look: "sketch" }));
    const g = shape("process");
    expect(g.getAttribute("data-look")).toBe("sketch");
    expect(g.style.fontFamily).toContain("--font-indie-flower");
    expect(g.getAttribute("data-fill")).not.toBe("palette:blue");
  });

  it("doble clic edita el texto dentro de la forma; Enter confirma y se guarda", async () => {
    const { last } = await mount(diagram("process", "Viejo"));
    fireEvent.doubleClick(shape("process"));
    const field = await screen.findByRole("textbox", { name: "Editar el texto de la forma" });
    await userEvent.clear(field);
    await userEvent.type(field, "Nuevo{Enter}");
    expect(screen.queryByRole("textbox", { name: "Editar el texto de la forma" })).toBeNull();
    expect(last().nodes[0]!.text).toBe("Nuevo");
  });

  it("Escape cancela la edición sin guardar", async () => {
    const { saved } = await mount(diagram("process", "Igual"));
    fireEvent.doubleClick(shape("process"));
    const field = await screen.findByRole("textbox", { name: "Editar el texto de la forma" });
    await userEvent.type(field, "xxx{Escape}");
    expect(screen.queryByRole("textbox", { name: "Editar el texto de la forma" })).toBeNull();
    expect(saved).toHaveLength(0);
    await act(async () => {});
  });
});

describe("conectores y cambio de figura (spec 017, T-027)", () => {
  const linked = (label = "envía"): Diagram => {
    let d = addNode(emptyDiagram(), { shape: "process", x: 0, y: 0, id: "a", text: "A" }).diagram;
    d = addNode(d, { shape: "process", x: 400, y: 200, id: "b", text: "B" }).diagram;
    const r = must(connect(d, { node: "a", anchor: "e" }, { node: "b", anchor: "w" }, { route: "straight" }));
    return setEdgeLabel(r.diagram, r.edge.id, label);
  };
  const edge = () => document.querySelector<SVGGElement>("[data-connector]")!;

  it("la etiqueta se dibuja en una pastilla y se edita con doble clic sobre ella", async () => {
    const { last } = await mount(linked());
    const pill = document.querySelector("[data-connector-label]")!;
    expect(pill.querySelector("rect")).not.toBeNull();
    fireEvent.doubleClick(pill);
    const field = await screen.findByRole("textbox", { name: "Editar el texto del conector" });
    await userEvent.clear(field);
    await userEvent.type(field, "recibe{Enter}");
    expect(last().edges[0]!.label).toBe("recibe");
  });

  it("Enter sobre un conector seleccionado abre la edición, también con la etiqueta vacía; Esc cancela", async () => {
    const { saved } = await mount(linked(""));
    fireEvent.click(edge());
    fireEvent.keyDown(document.querySelector("[data-diagram-canvas], .react-flow")!, { key: "Enter" });
    const field = await screen.findByRole("textbox", { name: "Editar el texto del conector" });
    await userEvent.type(field, "x{Escape}");
    expect(screen.queryByRole("textbox", { name: "Editar el texto del conector" })).toBeNull();
    expect(saved).toHaveLength(0);
  });

  it("«Cambiar figura» conserva texto y conexiones", async () => {
    const { last } = await mount(linked());
    fireEvent.click(document.querySelector('[data-id="a"]')!);
    const dd = await screen.findByRole("combobox", { name: "Cambiar figura" });
    await userEvent.click(dd);
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Base de datos" }));
    const d = last();
    expect(d.nodes.find((n) => n.id === "a")).toMatchObject({ shape: "cylinder", text: "A" });
    expect(d.edges[0]!.from).toEqual({ node: "a", anchor: "e" });
  });
});
