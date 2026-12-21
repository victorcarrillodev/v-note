import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { diagramsEsMX } from "../i18n/es-MX";
import { DiagramShell, type DiagramShellProps } from "./DiagramShell";

const svg = '<svg viewBox="0 0 10 10"><rect/></svg>';
const render = (props: Partial<DiagramShellProps> = {}) =>
  renderWithDictionaries(
    <DiagramShell editable onMetaChange={vi.fn()} history={{ canUndo: true, canRedo: false, undo: vi.fn(), redo: vi.fn() }}
      zoom={{ zoomIn: vi.fn(), zoomOut: vi.fn(), reset: vi.fn(), fit: vi.fn() }} grid={{ on: false, toggle: vi.fn() }} {...props}>
      <div>lienzo</div>
    </DiagramShell>,
    { "es-MX": diagramsEsMX },
  );

describe("DiagramShell (spec 017, T-019)", () => {
  it("muestra el editor, deshacer/rehacer, zoom y cuadrícula; título y pie se editan", async () => {
    const onMetaChange = vi.fn();
    await render({ onMetaChange });
    expect(screen.getByText("lienzo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Deshacer" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Rehacer" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /Agregar título/ }));
    await userEvent.type(screen.getByRole("textbox"), "Modelo OSI{Enter}");
    expect(onMetaChange).toHaveBeenCalledWith({ title: "Modelo OSI" });
  });

  it("bloqueado: sin edición ni estilo, pero con zoom, repaso y exportación", async () => {
    await render({ editable: false, meta: { title: "Red", caption: "Figura 1" }, study: { labels: [{ id: "a", text: "TCP", rect: { x: 0, y: 0, w: 10, h: 10 } }] }, exporter: { getSvg: () => svg, saver: { save: vi.fn() } } });
    expect(document.querySelector("[data-locked]")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Deshacer" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Estilo" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("heading", { name: "Red" })).toBeInTheDocument();
    expect(screen.getByText("Figura 1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Acercar" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Repaso/ }));
    expect(document.querySelector('[data-occlusion="a"]')).not.toBeNull();
  });

  it("exporta SVG con el título como nombre", async () => {
    const save = vi.fn(async () => {});
    await render({ meta: { title: "Flujo" }, exporter: { getSvg: () => svg, saver: { save } } });
    await userEvent.click(screen.getByRole("button", { name: /Exportar/ }));
    await userEvent.click(screen.getByRole("button", { name: /SVG/ }));
    expect(save).toHaveBeenCalledWith("Flujo.svg", expect.any(Blob));
  });

  it("la altura cambia por pasos dentro de los límites", async () => {
    const onHeightChange = vi.fn();
    await render({ height: 200, onHeightChange });
    expect(screen.getByRole("button", { name: /más bajo/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /más alto/ }));
    expect(onHeightChange).toHaveBeenCalledWith(280);
  });
  it("en pantalla completa las herramientas pasan a un panel «Formato» que Ctrl+Mayús+K oculta", async () => {
    let current: Element | null = null;
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => current });
    HTMLElement.prototype.requestFullscreen = vi.fn(async function (this: HTMLElement) { current = this; document.dispatchEvent(new Event("fullscreenchange")); });
    await render({ tools: <button type="button">Herramienta propia</button> });
    expect(document.querySelector("[data-diagram-panel=format]")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Ampliar diagrama" }));
    const panel = await screen.findByRole("complementary", { name: "Formato" });
    expect(panel).toContainElement(screen.getByRole("button", { name: "Herramienta propia" }));
    await userEvent.keyboard("{Control>}{Shift>}k{/Shift}{/Control}");
    expect(document.querySelector("[data-diagram-panel=format]")).toBeNull();
    expect(screen.getByRole("button", { name: "Herramienta propia" })).toBeInTheDocument();
    current = null;
  });
});
