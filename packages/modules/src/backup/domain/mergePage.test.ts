import { describe, it, expect } from "vitest";
import { stableJson } from "@vnote/shared";
import type { Block } from "@vnote/modules/content";
import {
  comparePageBlocks,
  mergeSerializedPage,
  pagesHaveSameContent,
  type PageMergeResult,
  type SerializedPage,
} from "./mergePage";

function p(id: string, text: string, children: Block[] = [], props: Record<string, unknown> = {}): Block {
  return {
    id,
    type: "paragraph",
    props: { textColor: "default", textAlignment: "left", backgroundColor: "default", ...props },
    content: [{ type: "text", text, styles: {} }],
    children,
  };
}

function makePage(overrides: Partial<SerializedPage> = {}): SerializedPage {
  return {
    id: "page-1",
    parentId: null,
    position: "a0",
    title: "Apuntes",
    icon: null,
    cover: null,
    kind: "page",
    favorite: false,
    createdAt: 1000,
    updatedAt: 1000,
    deletedAt: null,
    deletedRootId: null,
    blocks: [p("b1", "Uno"), p("b2", "Dos")],
    ...overrides,
  };
}

function textOf(block: Block): string {
  if (!Array.isArray(block.content)) return "";
  return block.content.map((i) => (i.type === "text" ? i.text : "")).join("");
}

/** Verifica conmutatividad estricta (RF-111): `merge(base, A, B) === merge(base, B, A)`. */
function mergeAndVerifyCommutative(
  base: SerializedPage | undefined,
  a: SerializedPage,
  b: SerializedPage,
  devA = "Windows",
  devB = "Linux",
): PageMergeResult {
  const ab = mergeSerializedPage({ base, local: a, remote: b, localDeviceName: devA, remoteDeviceName: devB });
  const ba = mergeSerializedPage({ base, local: b, remote: a, localDeviceName: devB, remoteDeviceName: devA });

  expect(stableJson(ab.merged)).toBe(stableJson(ba.merged));
  expect(ab.merged).toEqual(ba.merged);
  expect(ab.metadataOnly).toBe(ba.metadataOnly);
  expect(ab.loserSnapshot).toEqual(ba.loserSnapshot);
  expect(ab.changedFromLocal).toBe(ba.changedFromRemote);
  expect(ab.changedFromRemote).toBe(ba.changedFromLocal);
  return ab;
}

describe("mergeSerializedPage (T-108, T-109, RF-98..103, RF-111)", () => {
  it("RF-98: solo metadatos (updatedAt, position, favorite) combina sin conflicto ni loserSnapshot", () => {
    const base = makePage({ updatedAt: 1000, position: "a0", favorite: false });
    const a = makePage({ updatedAt: 2000, position: "a0", favorite: true });
    const b = makePage({ updatedAt: 2500, position: "a5", favorite: false });

    const res = mergeAndVerifyCommutative(base, a, b);
    expect(res.metadataOnly).toBe(true);
    expect(res.loserSnapshot).toBeNull();
    expect(res.merged.favorite).toBe(true);
    expect(res.merged.position).toBe("a5");
    expect(res.merged.updatedAt).toBe(2500);
    expect(res.changedFromLocal).toBe(true);
    expect(res.changedFromRemote).toBe(true);
  });

  it("RF-102: combina propiedades de página por separado (título, icono, portada, estilo, diccionario, extras)", () => {
    const base = makePage({
      updatedAt: 1000,
      title: "Base",
      icon: null,
      cover: null,
      style: { accent: "blue", spellIgnoredWords: ["vnote"] },
      dictionary: ["alfa"],
      trashedAt: null,
    });
    const a = makePage({
      updatedAt: 2000,
      title: "Título A",
      icon: "📚",
      cover: null,
      style: { accent: "red", font: "serif", spellIgnoredWords: ["vnote", "tauri"] },
      dictionary: ["alfa", "beta"],
      locked: true,
      width: "wide",
      trashedAt: null,
      extraA: 42,
    });
    const b = makePage({
      updatedAt: 2200,
      title: "Base",
      icon: null,
      cover: "https://img/cover.jpg",
      style: { accent: "blue", spacing: { width: "full" }, spellIgnoredWords: ["vnote", "vite"] },
      dictionary: ["alfa", "gamma"],
      pageDefaults: { font: "mono" },
      trashedAt: null,
      extraB: "ok",
    });

    const res = mergeAndVerifyCommutative(base, a, b);
    expect(res.metadataOnly).toBe(true);
    expect(res.loserSnapshot).toBeNull();
    expect(res.merged.title).toBe("Título A");
    expect(res.merged.icon).toBe("📚");
    expect(res.merged.cover).toBe("https://img/cover.jpg");
    expect(res.merged.locked).toBe(true);
    expect(res.merged.width).toBe("wide");
    expect(res.merged.pageDefaults).toEqual({ font: "mono" });
    expect(res.merged.extraA).toBe(42);
    expect(res.merged.extraB).toBe("ok");
    expect(res.merged.style).toEqual({
      accent: "red",
      font: "serif",
      spacing: { width: "full" },
      spellIgnoredWords: ["tauri", "vite", "vnote"],
    });
    expect(res.merged.dictionary).toEqual(["alfa", "beta", "gamma"]);
  });

  it("RF-102: empate de updatedAt en propiedad conflictiva desempata deterministamente y conmutativamente", () => {
    const base = makePage({ updatedAt: 1000, title: "Base" });
    const a = makePage({ updatedAt: 2000, title: "Alfa" });
    const b = makePage({ updatedAt: 2000, title: "Zeta" });

    const res = mergeAndVerifyCommutative(base, a, b);
    expect(res.metadataOnly).toBe(true);
    expect(res.loserSnapshot).toBeNull();
    expect(["Alfa", "Zeta"]).toContain(res.merged.title);
  });

  it("RF-99: bloques distintos editados en A y B se combinan limpiamente sin loserSnapshot", () => {
    const base = makePage({ blocks: [p("b1", "Uno"), p("b2", "Dos"), p("b3", "Tres")] });
    const a = makePage({ updatedAt: 2000, blocks: [p("b1", "Uno A"), p("b2", "Dos"), p("b3", "Tres")] });
    const b = makePage({ updatedAt: 2500, blocks: [p("b1", "Uno"), p("b2", "Dos"), p("b3", "Tres B")] });

    const res = mergeAndVerifyCommutative(base, a, b);
    expect(res.metadataOnly).toBe(false);
    expect(res.loserSnapshot).toBeNull();
    expect(res.merged.blocks.map(textOf)).toEqual(["Uno A", "Dos", "Tres B"]);
  });

  it("RF-99: bloques añadidos en distintos huecos y en el mismo hueco conservan ambos en orden determinista", () => {
    const base = makePage({ blocks: [p("b1", "Uno"), p("b2", "Dos")] });
    const a = makePage({
      updatedAt: 2000,
      blocks: [p("a0", "Inicio A"), p("b1", "Uno"), p("b2", "Dos"), p("z-end", "Fin A")],
    });
    const b = makePage({
      updatedAt: 2500,
      blocks: [p("b1", "Uno"), p("m1", "Medio B"), p("b2", "Dos"), p("a-end", "Fin B")],
    });

    const res = mergeAndVerifyCommutative(base, a, b);
    expect(res.loserSnapshot).toBeNull();
    expect(res.merged.blocks.map((x) => x.id)).toEqual(["a0", "b1", "m1", "b2", "a-end", "z-end"]);
  });

  it("RF-99: bloque borrado en un lado y sin cambios en el otro se elimina", () => {
    const base = makePage({ blocks: [p("b1", "Uno"), p("b2", "Dos"), p("b3", "Tres")] });
    const a = makePage({ updatedAt: 2000, blocks: [p("b1", "Uno"), p("b3", "Tres")] });
    const b = makePage({ updatedAt: 2500, blocks: [p("b1", "Uno editado"), p("b2", "Dos"), p("b3", "Tres")] });

    const res = mergeAndVerifyCommutative(base, a, b);
    expect(res.loserSnapshot).toBeNull();
    expect(res.merged.blocks.map((x) => x.id)).toEqual(["b1", "b3"]);
    expect(textOf(res.merged.blocks[0]!)).toBe("Uno editado");
  });

  it("RF-101: borrar bloque en A (más reciente) y editarlo en B -> gana la edición de B", () => {
    const base = makePage({ blocks: [p("b1", "Uno"), p("b2", "Original")] });
    const a = makePage({ updatedAt: 3000, blocks: [p("b1", "Uno")] });
    const b = makePage({ updatedAt: 2000, blocks: [p("b1", "Uno"), p("b2", "Editado en B")] });

    const res = mergeAndVerifyCommutative(base, a, b);
    expect(res.loserSnapshot).toBeNull();
    expect(res.merged.blocks.map((x) => x.id)).toEqual(["b1", "b2"]);
    expect(textOf(res.merged.blocks[1]!)).toBe("Editado en B");
  });

  it("RF-101: borrar subárbol en A y editar un descendiente en B -> el padre y el descendiente editado sobreviven", () => {
    const base = makePage({
      blocks: [p("parent", "Padre", [p("c1", "Hijo 1"), p("c2", "Hijo 2")])],
    });
    const a = makePage({ updatedAt: 3000, blocks: [] });
    const b = makePage({
      updatedAt: 2000,
      blocks: [p("parent", "Padre", [p("c1", "Hijo 1 editado"), p("c2", "Hijo 2")])],
    });

    const res = mergeAndVerifyCommutative(base, a, b);
    expect(res.merged.blocks.map((x) => x.id)).toEqual(["parent"]);
    expect(res.merged.blocks[0]!.children.map((x) => x.id)).toEqual(["c1", "c2"]);
    expect(textOf(res.merged.blocks[0]!.children[0]!)).toBe("Hijo 1 editado");
  });

  it("RF-99: borrar solo un hijo en A (padre intacto) mientras B edita otro hijo -> borra el hijo sin tocar", () => {
    const base = makePage({
      blocks: [p("parent", "Padre", [p("c1", "Hijo 1"), p("c2", "Hijo 2")])],
    });
    const a = makePage({
      updatedAt: 2000,
      blocks: [p("parent", "Padre", [p("c1", "Hijo 1")])],
    });
    const b = makePage({
      updatedAt: 2500,
      blocks: [p("parent", "Padre", [p("c1", "Hijo 1 editado"), p("c2", "Hijo 2")])],
    });

    const res = mergeAndVerifyCommutative(base, a, b);
    expect(res.merged.blocks[0]!.children.map((x) => x.id)).toEqual(["c1"]);
    expect(textOf(res.merged.blocks[0]!.children[0]!)).toBe("Hijo 1 editado");
  });

  it("RF-99: editar el texto del bloque padre en A y añadir un hijo en B se combinan limpiamente", () => {
    const base = makePage({ blocks: [p("parent", "Padre", [p("c1", "Hijo 1")])] });
    const a = makePage({ updatedAt: 2000, blocks: [p("parent", "Padre editado", [p("c1", "Hijo 1")])] });
    const b = makePage({
      updatedAt: 2500,
      blocks: [p("parent", "Padre", [p("c1", "Hijo 1"), p("c2", "Hijo 2 nuevo")])],
    });

    const res = mergeAndVerifyCommutative(base, a, b);
    expect(res.loserSnapshot).toBeNull();
    expect(textOf(res.merged.blocks[0]!)).toBe("Padre editado");
    expect(res.merged.blocks[0]!.children.map(textOf)).toEqual(["Hijo 1", "Hijo 2 nuevo"]);
  });

  it("RF-99: mover bloque (reordenar y cambiar de padre) en un lado + editar su texto en el otro sin duplicarlo", () => {
    const base = makePage({
      blocks: [p("p1", "Sección 1", [p("item", "Elemento")]), p("p2", "Sección 2", [])],
    });
    const a = makePage({
      updatedAt: 2000,
      blocks: [p("p2", "Sección 2", [p("item", "Elemento")]), p("p1", "Sección 1", [])],
    });
    const b = makePage({
      updatedAt: 2500,
      blocks: [p("p1", "Sección 1", [p("item", "Elemento editado")]), p("p2", "Sección 2", [])],
    });

    const res = mergeAndVerifyCommutative(base, a, b);
    expect(res.loserSnapshot).toBeNull();
    expect(res.merged.blocks.map((x) => x.id)).toEqual(["p2", "p1"]);
    expect(res.merged.blocks[0]!.children.map((x) => x.id)).toEqual(["item"]);
    expect(textOf(res.merged.blocks[0]!.children[0]!)).toBe("Elemento editado");
    expect(res.merged.blocks[1]!.children).toEqual([]);
  });

  it("RF-99: movimientos opuestos que formarían ciclo (X bajo Y y Y bajo X) se rompen deterministamente sin perder bloques", () => {
    const base = makePage({ blocks: [p("x", "X"), p("y", "Y")] });
    const a = makePage({ updatedAt: 2000, blocks: [p("y", "Y", [p("x", "X")])] });
    const b = makePage({ updatedAt: 3000, blocks: [p("x", "X", [p("y", "Y")])] });

    const res = mergeAndVerifyCommutative(base, a, b);
    const collect = (list: Block[]): string[] => list.flatMap((bl) => [bl.id, ...collect(bl.children)]);
    expect(collect(res.merged.blocks).sort()).toEqual(["x", "y"]);
  });

  it("RF-99: bloques de columnas (columnList / column) combinan cambio de ancho en A y bloque añadido en B", () => {
    const colList = (w1: number, w2: number, left: Block[], right: Block[]): Block => ({
      id: "cl-1",
      type: "columnList",
      props: {},
      content: undefined,
      children: [
        { id: "col-1", type: "column", props: { width: w1 }, content: undefined, children: left },
        { id: "col-2", type: "column", props: { width: w2 }, content: undefined, children: right },
      ],
    });
    const base = makePage({ blocks: [colList(50, 50, [p("l1", "Izq")], [p("r1", "Der")])] });
    const a = makePage({ updatedAt: 2000, blocks: [colList(35, 65, [p("l1", "Izq A")], [p("r1", "Der")])] });
    const b = makePage({
      updatedAt: 2500,
      blocks: [colList(50, 50, [p("l1", "Izq")], [p("r1", "Der"), p("r2", "Der nuevo")])],
    });

    const res = mergeAndVerifyCommutative(base, a, b);
    expect(res.loserSnapshot).toBeNull();
    const mergedCols = res.merged.blocks[0]!.children;
    expect(mergedCols[0]!.props).toEqual({ width: 35 });
    expect(mergedCols[1]!.props).toEqual({ width: 65 });
    expect(mergedCols[0]!.children.map(textOf)).toEqual(["Izq A"]);
    expect(mergedCols[1]!.children.map(textOf)).toEqual(["Der", "Der nuevo"]);
  });

  it("RF-100/103: mismo bloque editado en ambos lados -> gana updatedAt más reciente y emite loserSnapshot", () => {
    const base = makePage({ blocks: [p("b1", "Base"), p("b2", "Igual")] });
    const a = makePage({ updatedAt: 2000, blocks: [p("b1", "Edición Windows"), p("b2", "Igual")] });
    const b = makePage({ updatedAt: 3500, blocks: [p("b1", "Edición Linux"), p("b2", "Igual")] });

    const res = mergeAndVerifyCommutative(base, a, b, "Windows", "Linux");
    expect(res.metadataOnly).toBe(false);
    expect(textOf(res.merged.blocks[0]!)).toBe("Edición Linux");
    expect(res.loserSnapshot).not.toBeNull();
    expect(res.loserSnapshot!.deviceName).toBe("Windows");
    expect(res.loserSnapshot!.updatedAt).toBe(2000);
    expect(textOf(res.loserSnapshot!.page.blocks[0]!)).toBe("Edición Windows");
  });

  it("RF-100/111: mismo bloque editado con updatedAt idéntico desempata deterministamente por contenido canónico", () => {
    const base = makePage({ blocks: [p("b1", "Base")] });
    const a = makePage({ updatedAt: 2000, blocks: [p("b1", "Versión Alfa")] });
    const b = makePage({ updatedAt: 2000, blocks: [p("b1", "Versión Zeta")] });

    const res = mergeAndVerifyCommutative(base, a, b, "Equipo A", "Equipo B");
    expect(res.loserSnapshot).not.toBeNull();
    // El ganador y el perdedor son opuestos y 100% conmutativos
    expect(textOf(res.merged.blocks[0]!)).not.toBe(textOf(res.loserSnapshot!.page.blocks[0]!));
  });

  it("RF-100: ambos lados editan el mismo bloque al mismo texto -> sin loserSnapshot", () => {
    const base = makePage({ blocks: [p("b1", "Base")] });
    const a = makePage({ updatedAt: 2000, blocks: [p("b1", "Idéntico")] });
    const b = makePage({ updatedAt: 2500, blocks: [p("b1", "Idéntico")] });

    const res = mergeAndVerifyCommutative(base, a, b);
    expect(res.metadataOnly).toBe(true);
    expect(res.loserSnapshot).toBeNull();
  });

  it("RF-102: bloques complejos (diagram, chart, mermaid, equation, databaseView) se tratan de forma atómica por id", () => {
    const diag = (id: string, data: string): Block => ({
      id,
      type: "diagram",
      props: { spec: data },
      content: undefined,
      children: [],
    });
    const chart = (id: string, data: string): Block => ({
      id,
      type: "chart",
      props: { series: data },
      content: undefined,
      children: [],
    });

    // Distintos diagramas/gráficos -> se combinan sin overwrite
    const base = makePage({ blocks: [diag("d1", "v0"), chart("ch1", "c0")] });
    const a = makePage({ updatedAt: 2000, blocks: [diag("d1", "vA"), chart("ch1", "c0")] });
    const b = makePage({ updatedAt: 2500, blocks: [diag("d1", "v0"), chart("ch1", "cB")] });
    const res1 = mergeAndVerifyCommutative(base, a, b);
    expect(res1.loserSnapshot).toBeNull();
    expect(res1.merged.blocks[0]!.props.spec).toBe("vA");
    expect(res1.merged.blocks[1]!.props.series).toBe("cB");

    // Mismo diagrama editado en ambos -> bloque atómico más reciente gana y emite loserSnapshot
    const a2 = makePage({ updatedAt: 2000, blocks: [diag("d1", "trazos-A")] });
    const b2 = makePage({ updatedAt: 3000, blocks: [diag("d1", "trazos-B")] });
    const res2 = mergeAndVerifyCommutative(base, a2, b2);
    expect(res2.merged.blocks[0]!.props.spec).toBe("trazos-B");
    expect(res2.loserSnapshot?.deviceName).toBe("Windows");
  });

  it("T-109: sin base conserva todos los bloques de ambos lados en orden estable sin perder texto", () => {
    const a = makePage({
      updatedAt: 2000,
      title: "Título A",
      blocks: [p("b1", "Común"), p("a-only", "Solo A"), p("b2", "Final")],
    });
    const b = makePage({
      updatedAt: 3000,
      title: "Título B",
      blocks: [p("b1", "Común"), p("b2", "Final"), p("b-only", "Solo B")],
    });

    const res = mergeAndVerifyCommutative(undefined, a, b);
    expect(res.loserSnapshot).toBeNull();
    expect(res.merged.title).toBe("Título B");
    expect(res.merged.blocks.map((x) => x.id)).toEqual(["b1", "a-only", "b2", "b-only"]);
  });

  it("T-109: sin base con bloques totalmente disjuntos y con colisión en un bloque compartido", () => {
    const a = makePage({
      updatedAt: 2000,
      blocks: [p("shared", "Texto A"), p("only-a", "Nota A")],
    });
    const b = makePage({
      updatedAt: 3000,
      blocks: [p("shared", "Texto B"), p("only-b", "Nota B")],
    });

    const res = mergeAndVerifyCommutative(undefined, a, b, "Windows", "Linux");
    expect(res.merged.blocks.map((x) => x.id)).toEqual(["shared", "only-a", "only-b"]);
    expect(textOf(res.merged.blocks[0]!)).toBe("Texto B");
    expect(res.loserSnapshot?.deviceName).toBe("Windows");

    // Bloques totalmente disjuntos sin base
    const d1 = makePage({ updatedAt: 2000, blocks: [p("a1", "A1")] });
    const d2 = makePage({ updatedAt: 3000, blocks: [p("b1", "B1")] });
    const resDisjoint = mergeAndVerifyCommutative(undefined, d1, d2);
    expect(resDisjoint.loserSnapshot).toBeNull();
    expect(resDisjoint.merged.blocks.map((x) => x.id)).toEqual(["b1", "a1"]);
  });
});

describe("comparePageBlocks (RF-107) y pagesHaveSameContent (RF-110)", () => {
  it("comparePageBlocks devuelve filas emparejadas unchanged | changed | added | removed con profundidad", () => {
    const local = [
      p("b1", "Igual"),
      p("b2", "Viejo", [p("c1", "Hijo igual")]),
      p("b3", "Solo local"),
    ];
    const remote = [
      p("b1", "Igual"),
      p("b2", "Nuevo", [p("c1", "Hijo igual"), p("c2", "Hijo remoto")]),
      p("b4", "Solo remoto"),
    ];

    const rows = comparePageBlocks(local, remote);
    expect(rows.map((r) => ({ id: r.id, status: r.status, depth: r.depth }))).toEqual([
      { id: "b1", status: "unchanged", depth: 0 },
      { id: "b2", status: "changed", depth: 0 },
      { id: "c1", status: "unchanged", depth: 1 },
      { id: "c2", status: "added", depth: 1 },
      { id: "b4", status: "added", depth: 0 },
      { id: "b3", status: "removed", depth: 0 },
    ]);
  });

  it("pagesHaveSameContent ignora metadatos, título e ids de bloque, pero detecta cambios reales de contenido", () => {
    const orig = makePage({
      id: "p1",
      title: "Redes",
      updatedAt: 1000,
      position: "a0",
      favorite: false,
      blocks: [p("b1", "Modelo OSI", [p("c1", "Capa física")])],
    });
    const copySame = makePage({
      id: "p1-conflict-abcd1234",
      title: "Redes (conflicto - Laptop, 2026-12-09 18:10)",
      updatedAt: 9999,
      position: "z9",
      favorite: true,
      style: { accent: "red" },
      blocks: [p("other-id-1", "Modelo OSI", [p("other-id-2", "Capa física")])],
    });
    const copyDiff = makePage({
      ...copySame,
      blocks: [p("other-id-1", "Modelo OSI", [p("other-id-2", "Capa de enlace")])],
    });

    expect(pagesHaveSameContent(orig, copySame)).toBe(true);
    expect(pagesHaveSameContent(orig, copyDiff)).toBe(false);
  });
});
