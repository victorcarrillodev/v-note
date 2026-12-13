// T-046, T-049..T-053, T-056..T-061: galería, hoja de datos, estilo y enlace a bases de datos.
import { useState } from "react";
import { describe, it, expect, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { choose } from "@vnote/shared/testing";
import { fakeChartSource } from "../application/testSupport/fakes";
import { sampleSpec } from "../domain/samples";
import { newSpec, parseSpec, serializeSpec, type ChartSpec } from "../domain/spec";
import { buildDataset } from "../domain/dataset";
import { ChartBlock } from "./ChartBlock";
import { DataSheet } from "./DataSheet";
import { DataSourcePanel } from "./DataSourcePanel";
import { StylePanel } from "./StylePanel";
import { TypeGallery } from "./TypeGallery";
import { renderCharts } from "./testUtils";

/** Mantiene el spec en estado para probar los paneles como los usa el bloque. */
function Host({ initial, children, spy }: { initial: ChartSpec; children: (s: ChartSpec, set: (s: ChartSpec) => void) => React.ReactNode; spy?: (s: ChartSpec) => void }) {
  const [spec, setSpec] = useState(initial);
  return <>{children(spec, (s) => { setSpec(s); spy?.(s); })}</>;
}

describe("TypeGallery (T-046)", () => {
  it("lista los 27 tipos por familias con miniaturas y avisa del elegido", async () => {
    const onPick = vi.fn();
    renderCharts(<TypeGallery value="pie" onPick={onPick} />);
    expect(await screen.findAllByRole("button", { name: /\S/ }).then((b) => b.filter((x) => x.hasAttribute("data-chart-type")))).toHaveLength(27);
    expect(screen.getAllByRole("region")).toHaveLength(8);
    expect(screen.getByRole("button", { name: "Pastel" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Radar" }));
    expect(onPick).toHaveBeenCalledWith("radar");
  });
});

describe("DataSheet (T-049..T-052)", () => {
  const base = (): ChartSpec => ({ ...newSpec("column", { columns: ["Cat", "V"], rows: [["a", 1], ["b", 2]] }), mapping: { x: 0, y: [1] } });
  it("editar una celda actualiza el spec al instante y convierte números", async () => {
    const spy = vi.fn();
    renderCharts(<Host initial={base()} spy={spy}>{(s, set) => <DataSheet spec={s} onChange={set} />}</Host>);
    const cell = await screen.findByRole("textbox", { name: "Fila 1, V" });
    await userEvent.clear(cell);
    await userEvent.type(cell, "7,5");
    expect(spy.mock.calls.at(-1)![0].table.rows[0]).toEqual(["a", 7.5]);
    await userEvent.clear(cell);
    expect(spy.mock.calls.at(-1)![0].table.rows[0]).toEqual(["a", null]);
  });
  it("agregar y quitar filas y columnas; renombrar encabezados", async () => {
    const spy = vi.fn();
    renderCharts(<Host initial={base()} spy={spy}>{(s, set) => <DataSheet spec={s} onChange={set} />}</Host>);
    await userEvent.click(await screen.findByRole("button", { name: "Agregar fila" }));
    expect(spy.mock.calls.at(-1)![0].table.rows).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: "Agregar columna" }));
    expect(spy.mock.calls.at(-1)![0].table.columns).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: "Quitar fila 3" }));
    expect(spy.mock.calls.at(-1)![0].table.rows).toHaveLength(2);
    fireEvent.change(screen.getByRole("textbox", { name: "Encabezado de la columna 2" }), { target: { value: "Ventas" } });
    expect(spy.mock.calls.at(-1)![0].table.columns[1]).toBe("Ventas");
    await userEvent.click(screen.getByRole("button", { name: "Quitar columna Col 3" }));
    expect(spy.mock.calls.at(-1)![0].table.columns).toEqual(["Cat", "Ventas"]);
  });
  it("pegar desde una hoja de cálculo reparte filas y columnas (RF-3.3)", async () => {
    const spy = vi.fn();
    renderCharts(<Host initial={base()} spy={spy}>{(s, set) => <DataSheet spec={s} onChange={set} />}</Host>);
    const cell = await screen.findByRole("textbox", { name: "Fila 1, Cat" });
    fireEvent.paste(cell, { clipboardData: { getData: () => "x\t10\ny\t20\nz\t30" } });
    expect(spy.mock.calls.at(-1)![0].table.rows).toEqual([["x", 10], ["y", 20], ["z", 30]]);
  });
  it("rechaza lo que supera los límites con aviso y sin cambiar los datos (D-4)", async () => {
    const spy = vi.fn();
    const big = { ...base(), table: { columns: ["Cat", "V"], rows: Array.from({ length: 5000 }, () => ["a", 1] as [string, number]) } };
    renderCharts(<Host initial={big} spy={spy}>{(s, set) => <DataSheet spec={s} onChange={set} />}</Host>);
    await userEvent.click(await screen.findByRole("button", { name: "Agregar fila" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("5 000 filas");
    expect(spy).not.toHaveBeenCalled();
  }, 120_000);
  it("asigna columnas a canales y las recuerda al cambiar de tipo (RF-3.6)", async () => {
    const spy = vi.fn();
    const spec = { ...newSpec("column", { columns: ["A", "B", "C"], rows: [["x", 1, 2]] }), mapping: { x: 0, y: [1] } };
    renderCharts(<Host initial={spec} spy={spy}>{(s, set) => <DataSheet spec={s} onChange={set} />}</Host>);
    await userEvent.click(await screen.findByRole("checkbox", { name: "C" }));
    expect(spy.mock.calls.at(-1)![0].mapping.y).toEqual([1, 2]);
    await choose(userEvent, screen.getByLabelText("Serie (agrupar por)"), "2");
    expect(spy.mock.calls.at(-1)![0].mapping.group).toBe(2);
    await choose(userEvent, screen.getByLabelText("Categoría / eje X"), "");
    expect(spy.mock.calls.at(-1)![0].mapping.x).toBeUndefined();
  });
  it("importa un CSV con vista previa y solo cambia los datos al confirmar (RF-3.4)", async () => {
    const spy = vi.fn();
    renderCharts(<Host initial={base()} spy={spy}>{(s, set) => <DataSheet spec={s} onChange={set} />}</Host>);
    const file = new File(["Mes;Ventas\nEne;10\nFeb;20"], "datos.csv", { type: "text/csv" });
    fireEvent.change(await screen.findByLabelText("Importar CSV"), { target: { files: [file] } });
    const preview = await screen.findByRole("region", { name: "Vista previa del CSV" });
    expect(within(preview).getByText("Ene")).toBeInTheDocument();
    expect(spy).not.toHaveBeenCalled();
    await userEvent.click(within(preview).getByRole("button", { name: "Cargar datos" }));
    expect(spy.mock.calls.at(-1)![0].table).toEqual({ columns: ["Mes", "Ventas"], rows: [["Ene", 10], ["Feb", 20]] });
  });
  it("un CSV ilegible informa el motivo y no toca los datos (RF-3.5)", async () => {
    const spy = vi.fn();
    renderCharts(<Host initial={base()} spy={spy}>{(s, set) => <DataSheet spec={s} onChange={set} />}</Host>);
    fireEvent.change(await screen.findByLabelText("Importar CSV"), { target: { files: [new File([""], "v.csv")] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("El archivo está vacío.");
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("StylePanel (T-053)", () => {
  it("edita título, leyenda, ejes, paleta, color por serie, altura y texto alternativo", async () => {
    const spy = vi.fn();
    const spec = sampleSpec("grouped");
    renderCharts(<Host initial={spec} spy={spy}>{(s, set) => <StylePanel spec={s} dataset={buildDataset(s)} onChange={set} />}</Host>);
    const last = () => spy.mock.calls.at(-1)![0] as ChartSpec;
    fireEvent.change(await screen.findByLabelText("Título"), { target: { value: "Ventas" } });
    expect(last().style.title).toBe("Ventas");
    await choose(userEvent, screen.getByLabelText("Leyenda"), "right");
    expect(last().style.legend).toBe("right");
    await userEvent.click(screen.getByRole("checkbox", { name: "Etiquetas de datos" }));
    expect(last().style.labels).toBe(true);
    await userEvent.click(screen.getByRole("checkbox", { name: "Cuadrícula" }));
    expect(last().style.grid).toBe(false);
    await choose(userEvent, screen.getByLabelText("Escala del eje"), "log");
    expect(last().style.scale).toBe("log");
    fireEvent.change(screen.getByLabelText("Valor mínimo"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Valor máximo"), { target: { value: "90" } });
    expect([last().style.min, last().style.max]).toEqual([5, 90]);
    fireEvent.change(screen.getByLabelText("Valor mínimo"), { target: { value: "" } });
    expect(last().style.min).toBeUndefined();
    await choose(userEvent, screen.getByLabelText("Paleta"), "vivid");
    expect(last().style.palette).toBe("vivid");
    fireEvent.change(screen.getByLabelText("Color de «Serie 1»"), { target: { value: "#123456" } });
    expect(last().style.colors["Serie 1"]).toBe("#123456");
    fireEvent.change(screen.getByLabelText(/Altura/), { target: { value: "500" } });
    expect(last().style.height).toBe(500);
    fireEvent.change(screen.getByLabelText("Texto alternativo"), { target: { value: "Mi texto" } });
    expect(last().alt).toBe("Mi texto");
    fireEvent.change(screen.getByLabelText("Texto alternativo"), { target: { value: "" } });
    expect(last().alt).toBeUndefined();
  });
});

describe("enlace a bases de datos (T-056..T-061)", () => {
  const linked = (): ChartSpec => ({ ...newSpec("column", { columns: ["Tipo", "Monto"], rows: [["A", 1]] }), mapping: { x: 0, y: [1] }, source: { databaseId: "d1", x: "t", y: "m", fn: "sum" } });
  it("sin proveedor de bases no aparece el panel de enlace (D-10)", async () => {
    renderCharts(<Host initial={newSpec("column")}>{(s, set) => <DataSourcePanel spec={s} issue={null} onChange={set} />}</Host>);
    expect(screen.queryByRole("region", { name: "Datos de una base de datos" })).toBeNull();
  });
  it("liga a una base, elige columnas, función, agrupación y filtro", async () => {
    const { source } = fakeChartSource();
    const spy = vi.fn();
    renderCharts(<Host initial={newSpec("column")} spy={spy}>{(s, set) => <DataSourcePanel spec={s} issue={null} onChange={set} />}</Host>, { source });
    const last = () => spy.mock.calls.at(-1)![0] as ChartSpec;
    await choose(userEvent, await screen.findByLabelText("Base de datos"), "d1");
    expect(last().source).toEqual({ databaseId: "d1", x: "title", y: "count", fn: "count" });
    await choose(userEvent, await screen.findByLabelText("Categoría o fecha"), "t");
    await choose(userEvent, screen.getByLabelText("Valor"), "m");
    expect(last().source).toMatchObject({ x: "t", y: "m", fn: "sum" });
    await choose(userEvent, await screen.findByLabelText("Función"), "avg");
    expect(last().source!.fn).toBe("avg");
    await choose(userEvent, screen.getByLabelText("Agrupar en series por"), "f");
    expect(last().source!.group).toBe("f");
    await choose(userEvent, screen.getByLabelText("Agrupar en series por"), "");
    expect(last().source!.group).toBeUndefined();
    await choose(userEvent, screen.getByLabelText("Columna del filtro"), "m");
    await choose(userEvent, await screen.findByLabelText("Solo filas con valor"), "gt");
    fireEvent.change(screen.getByLabelText("Valor igual a"), { target: { value: "8" } });
    expect(last().source!.filter).toEqual({ type: "condition", property: "m", op: "gt", value: 8 });
    await choose(userEvent, screen.getByLabelText("Columna del filtro"), "");
    expect(last().source!.filter).toBeUndefined();
  });
  it("convertir en datos propios rompe el enlace y conserva los datos (RF-4.7)", async () => {
    const { source } = fakeChartSource();
    const spy = vi.fn();
    renderCharts(<Host initial={linked()} spy={spy}>{(s, set) => <DataSourcePanel spec={s} issue={null} onChange={set} />}</Host>, { source });
    await userEvent.click(await screen.findByRole("button", { name: "Convertir en datos propios" }));
    expect(spy.mock.calls.at(-1)![0].source).toBeUndefined();
    expect(spy.mock.calls.at(-1)![0].table.rows).toEqual([["A", 1]]);
  });
});

describe("bloque ligado a una base (T-060, T-061)", () => {
  const spec = (): string => serializeSpec({ ...newSpec("column", { columns: ["Tipo", "Monto"], rows: [["X", 0]] }), mapping: { x: 0, y: [1] }, source: { databaseId: "d1", x: "t", y: "m", fn: "sum" } });
  it("calcula al abrir y se recalcula cuando cambian las filas (RF-4.5)", async () => {
    const f = fakeChartSource();
    const onChange = vi.fn();
    renderCharts(<ChartBlock blockId="b" value={spec()} onChange={onChange} readOnly={false} />, { source: f.source });
    const img = await screen.findByRole("img");
    await waitFor(() => expect(img.querySelectorAll("[data-datum]").length).toBe(2));
    expect(screen.getByText("Ligada a «Gastos»; se actualiza sola.")).toBeInTheDocument();
    f.state.rows = [...f.state.rows, { pageId: "r9", title: "Nueva", position: "z", values: { t: "C", m: 9, f: null } } as never];
    await act(async () => { f.notify(); await new Promise((r) => setTimeout(r, 20)); });
    await waitFor(() => expect(screen.getByRole("img").querySelectorAll("[data-datum]").length).toBe(3));
    await act(async () => { await new Promise((r) => setTimeout(r, 500)); });
    const saved = parseSpec(onChange.mock.calls.at(-1)![0] as string);
    expect(saved.kind === "ok" && saved.spec.table.rows.map((r) => r[0])).toEqual(["A", "B", "C"]);
  });
  it("si la base se elimina conserva la última gráfica y avisa (RF-4.6, CL-8)", async () => {
    const f = fakeChartSource();
    f.state.exists = false;
    renderCharts(<ChartBlock blockId="b" value={spec()} onChange={() => {}} readOnly={false} />, { source: f.source });
    const img = await screen.findByRole("img");
    expect(img.querySelectorAll("[data-datum]").length).toBe(1);
    expect(await screen.findByText("La base de datos ya no existe. Se muestra la última gráfica calculada.")).toBeInTheDocument();
  });
});
