// Spec 011 (T-009): ActionBar, FloatingToolbar, EmptyState, SettingsSection y Disclosure.
import { describe, it, expect } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { ActionBar } from "./ActionBar";
import { Disclosure } from "./Disclosure";
import { EmptyState } from "./EmptyState";
import { FloatingToolbar } from "./FloatingToolbar";
import { SettingsSection } from "./SettingsSection";

describe("FloatingToolbar", () => {
  it("se coloca en el punto indicado, con nombre accesible y rol configurable", () => {
    render(<FloatingToolbar x={10} y={20} label="Opciones" role="menu"><button>Uno</button></FloatingToolbar>);
    const m = screen.getByRole("menu", { name: "Opciones" });
    expect(m).toHaveStyle({ left: "10px", top: "26px" });
  });
  it("con `offset` 0 y `above` se ancla exactamente al punto", () => {
    render(<FloatingToolbar x={1} y={50} above offset={0} label="Arriba"><button>Uno</button></FloatingToolbar>);
    expect(screen.getByRole("toolbar", { name: "Arriba" })).toHaveStyle({ top: "50px" });
  });
  it("no roba el foco del editor al pulsar un botón, pero sí deja escribir en un campo", () => {
    render(<FloatingToolbar x={0} y={0} label="Liga"><button>Abrir</button><input aria-label="Texto" /></FloatingToolbar>);
    expect(fireEvent.mouseDown(screen.getByRole("button", { name: "Abrir" }))).toBe(false); // preventDefault
    expect(fireEvent.mouseDown(screen.getByRole("textbox", { name: "Texto" }))).toBe(true);
  });
});

describe("Disclosure", () => {
  it("empieza cerrado, se abre y se cierra con el resumen y es alcanzable con teclado", async () => {
    render(<Disclosure summary="Más opciones"><p>Oculto</p></Disclosure>);
    const details = screen.getByText("Más opciones").closest("details")!;
    expect(details.open).toBe(false);
    await userEvent.tab();
    expect(screen.getByText("Más opciones").closest("summary")).toHaveFocus();
    // jsdom no convierte Enter en clic sobre `summary` (los navegadores sí): el cambio de estado se prueba con clic.
    await userEvent.click(screen.getByText("Más opciones"));
    expect(details.open).toBe(true);
    await userEvent.click(screen.getByText("Más opciones"));
    expect(details.open).toBe(false);
  });
  it("`defaultOpen` lo muestra abierto", () => {
    render(<Disclosure summary="Abierto" defaultOpen><p>Visible</p></Disclosure>);
    expect(screen.getByText("Abierto").closest("details")!.open).toBe(true);
  });
});

describe("ActionBar, EmptyState y SettingsSection", () => {
  it("ActionBar pone `end` a la derecha", () => {
    render(<ActionBar end={<button>Editar</button>}><span>Selector</span></ActionBar>);
    expect(screen.getByRole("button", { name: "Editar" }).parentElement!.className).toContain("ml-auto");
  });
  it("EmptyState anuncia el estado y ofrece la acción", () => {
    render(<EmptyState title="Sin resultados" description="Prueba otra búsqueda" action={<button>Limpiar</button>} />);
    expect(screen.getByRole("status")).toHaveTextContent("Sin resultados");
    expect(screen.getByRole("button", { name: "Limpiar" })).toBeInTheDocument();
  });
  it("SettingsSection es una región con el título como nombre", () => {
    render(<SettingsSection title="Ligas" description="Cómo se muestran"><button>Ajuste</button></SettingsSection>);
    expect(screen.getByRole("region", { name: "Ligas" })).toBeInTheDocument();
  });
  it("axe: sin infracciones graves", async () => {
    const { container } = render(<main><SettingsSection title="Ajustes"><Disclosure summary="Más"><p>x</p></Disclosure><EmptyState title="Nada" /></SettingsSection><ActionBar><button>Ok</button></ActionBar><FloatingToolbar x={0} y={0} label="Barra"><button>Ir</button></FloatingToolbar></main>);
    const r = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
    expect(r.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  });
});
