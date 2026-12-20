import { describe, expect, it } from "vitest";
import { addNode, connect, emptyDiagram, type Diagram } from "./diagram";
import { DIRS, QUICK_GAP, attachFreeEnd, nextShapeFor, quickConnect } from "./quickConnect";

const one = (shape: "process" | "initial" = "process"): Diagram => addNode(emptyDiagram(), { shape, x: 100, y: 100, id: "a", text: "A" }).diagram;
const ok = <T,>(r: { ok: boolean; value?: T } | null): T => { if (!r || !r.ok) throw new Error("falló"); return r.value as T; };

describe("conexión rápida (spec 017, T-028)", () => {
  it.each(DIRS)("crea y conecta la forma siguiente hacia %s, alineada y separada", (dir) => {
    const r = ok(quickConnect(one(), "a", dir));
    const a = r.diagram.nodes.find((n) => n.id === "a")!, b = r.diagram.nodes.find((n) => n.id === r.nodeId)!;
    const gapX = dir === "e" ? b.x - (a.x + a.w) : dir === "w" ? a.x - (b.x + b.w) : 0;
    const gapY = dir === "s" ? b.y - (a.y + a.h) : dir === "n" ? a.y - (b.y + b.h) : 0;
    expect(gapX + gapY).toBe(QUICK_GAP);
    expect(r.diagram.edges).toHaveLength(1);
    expect(r.diagram.edges[0]).toMatchObject({ from: { node: "a", anchor: dir }, to: { node: r.nodeId } });
  });

  it("no pisa a otra forma: se corre en perpendicular", () => {
    let d = one();
    const first = ok(quickConnect(d, "a", "e"));
    d = first.diagram;
    const second = ok(quickConnect(d, "a", "e"));
    const [x, y] = [second.diagram.nodes.at(-1)!, first.diagram.nodes.at(-1)!];
    expect(x.x).toBe(y.x);
    expect(x.y).not.toBe(y.y);
    expect(Math.abs(x.y - y.y)).toBeGreaterThanOrEqual(y.h);
  });

  it("repite la forma salvo inicio/fin/nota, y devuelve null si el origen no existe", () => {
    expect(nextShapeFor(one("initial").nodes[0]!)).toBe("process");
    expect(nextShapeFor({ ...one().nodes[0]!, shape: "cylinder" })).toBe("cylinder");
    expect(quickConnect(one(), "zzz", "e")).toBeNull();
  });

  it("un extremo libre se convierte en una forma nueva atada al conector", () => {
    const d = one();
    const e = ok(connect(d, { node: "a", anchor: "e" }, { x: 500, y: 130 }));
    const r = ok(attachFreeEnd(e.diagram, e.edge, "to", "cylinder"));
    const edge = r.diagram.edges[0]!;
    expect(edge.to).toMatchObject({ node: r.nodeId, anchor: "w" });
    expect(r.diagram.nodes.find((n) => n.id === r.nodeId)).toMatchObject({ shape: "cylinder", x: 500 });
    expect(attachFreeEnd(r.diagram, edge, "to", "process")).toBeNull();
  });
});
