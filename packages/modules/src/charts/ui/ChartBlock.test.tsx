// T-045..T-055, T-067..T-073: el bloque completo (insertar, editar, leyenda, tooltip, teclado, solo lectura, versión desconocida).
import { useState } from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { act, screen, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CHART_OPEN_EVENT, newSpec, serializeSpec } from "../domain/spec";
import { sampleSpec } from "../domain/samples";
import { ChartBlock } from "./ChartBlock";
import { renderCharts } from "./testUtils";

afterEach(() => { vi.useRealTimers(); });
const data = (type: Parameters<typeof sampleSpec>[0] = "grouped") => serializeSpec(sampleSpec(type));
const show = (value: string, o: { onChange?: (d: string) => void; readOnly?: boolean } = {}) => renderCharts(<ChartBlock blockId="b1" value={value} onChange={o.onChange ?? (() => {})} readOnly={o.readOnly ?? false} />);

describe("ChartBlock", () => {
  it("dibuja la gráfica con rol de imagen y descripción automática (RF-8.1)", async () => {
    show(data());
    const img = await screen.findByRole("img");
    expect(img.getAttribute("aria-label")).toMatch(/Gráfica de Columnas agrupadas\. Gráfica sin título\. 2 series/);
    expect(img.querySelectorAll("[data-datum]").length).toBe(10);
  });
  it("una gráfica nueva (sin datos) abre el panel con la galería (RF-1.2, RF-1.3)", async () => {
    show("");
    expect(await screen.findByRole("complementary", { name: "Editar gráfica" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /\S/ }).filter((x) => x.hasAttribute("data-chart-type")).length).toBe(27);
  });
  it("elegir un tipo en una gráfica nueva trae sus datos de ejemplo y guarda tras una pausa (un solo guardado)", async () => {
    const onChange = vi.fn();
    show("", { onChange });
    await userEvent.click(await screen.findByRole("button", { name: "Radar" }));
    expect(await screen.findByRole("img")).toHaveAttribute("aria-label", expect.stringContaining("Radar"));
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(JSON.parse(onChange.mock.calls[0]![0] as string).type).toBe("radar");
  });
  it("cambiar de tipo en una gráfica existente conserva los datos (RF-2.2)", async () => {
    const onChange = vi.fn();
    show(data("column"), { onChange });
    await userEvent.click(await screen.findByRole("button", { name: "Editar gráfica" }));
    await userEvent.click(await screen.findByRole("button", { name: "Pastel" }));
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    const saved = JSON.parse(onChange.mock.calls.at(-1)![0] as string);
    expect(saved.type).toBe("pie");
    expect(saved.table).toEqual(JSON.parse(data("column")).table);
  });
  it("la leyenda oculta y muestra una serie (RF-5.2)", async () => {
    show(data());
    const img = await screen.findByRole("img");
    const btn = screen.getByRole("button", { name: "Serie 2" });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(btn);
    expect(screen.getByRole("button", { name: "Serie 2" })).toHaveAttribute("aria-pressed", "false");
    expect(img.querySelectorAll("[data-datum]").length).toBe(5);
    await userEvent.click(screen.getByRole("button", { name: "Serie 2" }));
    expect(img.querySelectorAll("[data-datum]").length).toBe(10);
  });
  it("el tooltip aparece al pasar el cursor con serie, categoría y valor (RF-5.1)", async () => {
    show(data());
    const img = await screen.findByRole("img");
    fireEvent.pointerMove(img.querySelector("[data-datum]")!, { clientX: 10, clientY: 10 });
    expect(await screen.findByRole("tooltip")).toHaveTextContent(/Serie 1 · A: 30/);
    fireEvent.pointerLeave(img.querySelector("[data-datum]")!);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
  it("el teclado recorre los elementos con las flechas y anuncia el valor (RF-8.3)", async () => {
    show(data("column"));
    const img = await screen.findByRole("img");
    img.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(await screen.findByRole("tooltip")).toHaveTextContent("A: 30");
    await userEvent.keyboard("{ArrowRight}{ArrowRight}");
    expect(screen.getByRole("tooltip")).toHaveTextContent("C: 40");
    expect(img.querySelector('[data-active="true"]')).not.toBeNull();
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("tooltip")).toHaveTextContent("E: 55");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
  it("la tabla de datos es una alternativa textual (RF-8.2)", async () => {
    show(data("column"));
    await screen.findByRole("img");
    await userEvent.click(screen.getByRole("button", { name: "Ver tabla de datos" }));
    const table = screen.getByRole("table", { name: "Datos de la gráfica" });
    expect(within(table).getAllByRole("row")).toHaveLength(6);
    expect(within(table).getByRole("columnheader", { name: "Serie 1" })).toBeInTheDocument();
  });
  it("el texto alternativo manual gana al automático (RF-8.5)", async () => {
    const spec = { ...newSpec("column"), alt: "Ventas por mes" };
    show(serializeSpec(spec));
    expect(await screen.findByRole("img")).toHaveAttribute("aria-label", "Ventas por mes");
  });
  it("solo lectura: hay tooltip y leyenda pero no hay edición (RF-5.5, CL-7)", async () => {
    show(data(), { readOnly: true });
    await screen.findByRole("img");
    expect(screen.queryByRole("button", { name: "Editar gráfica" })).toBeNull();
    expect(screen.getByRole("button", { name: "Serie 1" })).toBeInTheDocument();
    expect(screen.getByText("Solo lectura")).toBeInTheDocument();
  });
  it("una versión desconocida se muestra intacta, sin editar y sin guardar (RF-10.4)", async () => {
    const onChange = vi.fn();
    const raw = JSON.stringify({ v: 9, type: "sankey", x: 1 });
    show(raw, { onChange });
    expect(await screen.findByText("Gráfica de una versión más reciente")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar gráfica" })).toBeNull();
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    expect(onChange).not.toHaveBeenCalled();
  });
  it("sin datos suficientes avisa qué falta en vez de romper (RF-2.4)", async () => {
    const spec = { ...newSpec("radar", { columns: ["c", "v"], rows: [["a", 1], ["b", 2]] }), mapping: { x: 0, y: [1] } };
    show(serializeSpec(spec));
    expect(await screen.findByText("El radar necesita al menos 3 categorías (ejes).")).toBeInTheDocument();
  });
  it("muestra los avisos de datos omitidos (RF-2.5)", async () => {
    const spec = { ...newSpec("column", { columns: ["c", "v"], rows: [["a", 1], ["b", "x"], ["c", ""], ["d", 4]] }), mapping: { x: 0, y: [1] } };
    show(serializeSpec(spec));
    expect(await screen.findByText("Se omitieron 2 valores vacíos o no numéricos.")).toBeInTheDocument();
  });
  it("el editor puede pedir abrir el panel de un bloque recién insertado (RF-1.3)", async () => {
    show(data());
    await screen.findByRole("img");
    expect(screen.queryByRole("complementary")).toBeNull();
    act(() => { window.dispatchEvent(new CustomEvent(CHART_OPEN_EVENT, { detail: { id: "otro" } })); });
    expect(screen.queryByRole("complementary")).toBeNull();
    act(() => { window.dispatchEvent(new CustomEvent(CHART_OPEN_EVENT, { detail: { id: "b1" } })); });
    expect(await screen.findByRole("complementary", { name: "Editar gráfica" })).toBeInTheDocument();
  });
  it("cambios que llegan de fuera (otro equipo) se leen de nuevo", async () => {
    const other = serializeSpec({ ...sampleSpec("column"), style: { ...sampleSpec("column").style, title: "Remota" } });
    function Harness() {
      const [v, setV] = useState(data("column"));
      return <><button onClick={() => setV(other)}>llega</button><ChartBlock blockId="b1" value={v} onChange={() => {}} readOnly={false} /></>;
    }
    renderCharts(<Harness />);
    await screen.findByRole("img");
    await userEvent.click(screen.getByRole("button", { name: "llega" }));
    expect(await screen.findByText("Remota")).toBeInTheDocument();
  });
});
