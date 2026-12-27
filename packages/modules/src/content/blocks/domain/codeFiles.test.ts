import { describe, it, expect } from "vitest";
import fc from "fast-check";
import * as Y from "yjs";
import { codeFileOf, fileNameError, groupCodeFiles, joinFile, mergeWithNext, moveFragment, planCodeFile, positionInFile, sameCodeFile, splitFragment, splitRange, type CodeFile, type CodeFilePlan, type CodeFragment } from "./codeFiles";
import { fromYjs } from "./fromYjs";
import { toYjs } from "./toYjs";
import { defaultProps, type Block } from "./types";

const code = (id: string, file: string, language: string, text: string, children: Block[] = []): Block =>
  ({ id, type: "codeBlock", props: { language, file }, content: [{ type: "text", text, styles: {} }], children }) as Block;
const para = (id: string): Block => ({ id, type: "paragraph", props: {}, content: [], children: [] }) as Block;

describe("groupCodeFiles", () => {
  const blocks = [code("a", "main.py", "python", "x = 1\ny = 2"), para("p"), code("b", "", "js", "solo"), code("c", "main.py", "javascript", "print(x)", [code("d", "util.py", "python", "z")])];
  const files = groupCodeFiles(blocks);

  it("agrupa por nombre en orden de aparición, incluso en hijos, e ignora los independientes", () => {
    expect([...files.keys()]).toEqual(["main.py", "util.py"]);
    expect(files.get("main.py")!.parts.map((p) => p.id)).toEqual(["a", "c"]);
  });
  it("el primer fragmento define el lenguaje y da posición n/total", () => {
    const main = files.get("main.py")!;
    expect(main.language).toBe("python");
    expect(main.parts.map((p) => [p.index, p.total])).toEqual([[1, 2], [2, 2]]);
  });
  it("calcula la línea inicial de cada fragmento (numeración continua)", () => {
    expect(files.get("main.py")!.parts.map((p) => p.startLine)).toEqual([1, 3]);
  });
  it("une los fragmentos, o solo hasta el pedido", () => {
    expect(joinFile(files.get("main.py")!)).toBe("x = 1\ny = 2\nprint(x)");
  });
  it("un archivo desaparece cuando se queda sin fragmentos (RF-42)", () => {
    expect([...groupCodeFiles([code("a", "", "python", "x"), code("d", "util.py", "python", "z")]).keys()]).toEqual(["util.py"]);
  });
  it("codeFileOf da el archivo del bloque y trata uno independiente como archivo de un fragmento (RF-45)", () => {
    expect(codeFileOf(blocks, "c")).toEqual(files.get("main.py"));
    expect(codeFileOf(blocks, "b")).toEqual({ name: "", language: "js", parts: [{ id: "b", text: "solo", index: 1, total: 1, startLine: 1 }] });
    expect(codeFileOf(blocks, "p")).toBeUndefined();
    expect(codeFileOf(blocks, "nadie")).toBeUndefined();
  });
});

describe("nombre de archivo (RF-40)", () => {
  it.each([
    ["", undefined, "empty"], ["   ", undefined, "empty"], [" main.py ", undefined, "duplicate"], ["MAIN.py", undefined, "duplicate"], ["nuevo.py", undefined, null],
    ["main.py", "main.py", null], [" main.py ", "main.py", null], ["Main.py", "main.py", null], ["Util.py", "main.py", "duplicate"], ["", "main.py", "empty"],
  ])("«%s» con nombre actual %s → %s", (name, current, expected) => expect(fileNameError(name, ["main.py", "util.py"], current)).toBe(expected));
  it("con dos archivos anteriores que solo difieren en mayúsculas, conservar el nombre vale y juntarlos no", () => {
    expect(fileNameError("main.py", ["main.py", "Main.py"], "main.py")).toBeNull();
    expect(fileNameError("Main.py", ["main.py", "Main.py"], "main.py")).toBe("duplicate");
  });
});

const frag = (id: string | null, text: string): CodeFragment => ({ id, text });

describe("dividir, unir y mover (RF-49)", () => {
  it.each([
    ["al final de una línea", "a\nb", 1, [1, 2], ["a", "b"]], ["al inicio de una línea", "a\nb", 2, [1, 2], ["a", "b"]], ["a media línea", "a\nbcd", 3, [3, 3], ["a\nb", "cd"]],
    ["al inicio del fragmento", "abc", 0, [0, 0], ["", "abc"]], ["al final del fragmento", "abc", 3, [3, 3], ["abc", ""]], ["en una línea en blanco", "a\n\nb", 2, [2, 3], ["a\n", "b"]],
    ["al final, tras un salto", "a\n", 2, [1, 2], ["a", ""]], ["vacío", "", 0, [0, 0], ["", ""]],
  ] as const)("dividir %s", (_n, text, offset, [from, to], parts) => {
    expect(splitRange(text, offset)).toEqual({ from, to });
    expect(splitFragment([frag("a", text)], 0, offset).map((f) => f.text)).toEqual(parts);
  });
  it("el fragmento nuevo es el vacío: antes si se divide al inicio, después si se divide al final", () => {
    expect(splitFragment([frag("a", "x")], 0, 0)).toEqual([frag(null, ""), frag("a", "x")]);
    expect(splitFragment([frag("a", "x")], 0, 1)).toEqual([frag("a", "x"), frag(null, "")]);
  });
  it("dividir conserva el bloque en la primera mitad y unir devuelve la lista original", () => {
    const list = [frag("a", "1\n2\n3"), frag("b", "4")];
    const split = splitFragment(list, 0, 2);
    expect(split).toEqual([frag("a", "1"), frag(null, "2\n3"), frag("b", "4")]);
    expect(joinFile({ parts: split })).toBe(joinFile({ parts: list }));
    expect(mergeWithNext(split, 0)).toEqual(list);
  });
  it("fuera de rango dividir no cambia nada, y unir el último devuelve null", () => {
    expect(splitFragment([frag("a", "x")], 5, 0)).toEqual([frag("a", "x")]);
    expect(mergeWithNext([frag("a", "x")], 0)).toBeNull();
  });
  it("unir un fragmento nuevo con uno existente conserva el bloque existente, y un fragmento vacío cuenta como línea vacía", () => {
    expect(mergeWithNext([frag(null, ""), frag("b", "x")], 0)).toEqual([frag("b", "\nx")]);
  });
  it("mover coloca el fragmento en la posición final pedida", () => {
    const list = [frag("a", ""), frag("b", ""), frag("c", "")];
    expect(moveFragment(list, 0, 2).map((f) => f.id)).toEqual(["b", "c", "a"]);
    expect(moveFragment(list, 2, 0).map((f) => f.id)).toEqual(["c", "a", "b"]);
    expect(moveFragment(list, 9, 0)).toEqual(list);
  });
  it("línea y columna en el archivo completo", () => {
    const list = [frag("a", "x\ny"), frag("b", ""), frag("c", "uno\ndos")];
    expect(positionInFile(list, 0, 0)).toEqual({ line: 1, column: 1 });
    expect(positionInFile(list, 1, 0)).toEqual({ line: 3, column: 1 });
    expect(positionInFile(list, 2, 6)).toEqual({ line: 5, column: 3 });
  });
});

describe("cambios externos (RF-60)", () => {
  const page = [code("a", "m.py", "python", "1"), code("b", "m.py", "python", "2")];
  const file = groupCodeFiles(page).get("m.py");
  const after = (blocks: Block[]) => sameCodeFile(file, groupCodeFiles(blocks).get("m.py"));
  it("no avisa si solo cambia lo que hay alrededor", () => expect(after([para("p"), page[0]!, para("q"), page[1]!])).toBe(true));
  it("detecta texto, orden, lenguaje, fragmentos y archivo borrado", () => {
    expect(after([page[0]!, code("b", "m.py", "python", "3")])).toBe(false);
    expect(after([page[1]!, page[0]!])).toBe(false);
    expect(after([code("a", "m.py", "js", "1"), page[1]!])).toBe(false);
    expect(after([page[0]!])).toBe(false);
    expect(after([])).toBe(false);
  });
});

/** Aplicación de referencia del plan sobre el modelo canónico, en el orden que fija `CodeFilePlan`. */
function applyPlan(blocks: Block[], plan: CodeFilePlan): Block[] {
  const page = structuredClone(blocks);
  const flat = (list: Block[]): Block[] => list.flatMap((b) => [b, ...flat(b.children)]);
  const place = (id: string, list = page): { list: Block[]; i: number } => {
    const i = list.findIndex((b) => b.id === id);
    if (i >= 0) return { list, i };
    return place(id, list.find((b) => flat(b.children).some((c) => c.id === id))!.children);
  };
  const at = (id: string) => { const { list, i } = place(id); return list[i]!; };
  let n = 0;
  for (const u of plan.updates) {
    const b = at(u.id);
    if (u.text !== undefined) b.content = u.text ? [{ type: "text", text: u.text, styles: {} }] : [];
    if (u.file !== undefined) b.props.file = u.file;
    if (u.language !== undefined) b.props.language = u.language;
  }
  for (const { anchor, placement, props, texts } of plan.inserts) {
    const made = texts.map((t) => code(`nuevo-${++n}`, props.file, props.language, t));
    if (anchor === null) { page.push(...made); continue; }
    const { list, i } = place(anchor);
    list.splice(placement === "before" ? i : i + 1, 0, ...made);
  }
  for (const id of plan.removes) { const { list, i } = place(id); list.splice(i, 1, ...list[i]!.children); }
  const before = new Map(plan.moves.map((m) => [m.id, { ...at(m.id) }]));
  for (const { target, id } of plan.moves.map((m) => ({ target: at(m.slot), id: m.id }))) {
    const { props, content } = before.get(id)!;
    Object.assign(target, { id, props, content });
  }
  return page;
}
const texts = (page: Block[], name = "m.py") => groupCodeFiles(page).get(name)?.parts.map((p) => p.text) ?? [];
const outline = (list: Block[]): unknown[] => list.map((b) => (b.children.length ? [b.id, outline(b.children)] : b.id));
const EMPTY: CodeFilePlan = { updates: [], inserts: [], removes: [], moves: [] };

describe("plan para aplicar el archivo a la página (RF-47/49/58)", () => {
  const plan = (page: Block[], edit: (f: CodeFragment[]) => CodeFragment[], file: CodeFile = groupCodeFiles(page).get("m.py")!) => {
    const p = planCodeFile(page, file, edit(file.parts.map(({ id, text }) => ({ id, text }))));
    return { p, page: applyPlan(page, p) };
  };
  const page = [para("p0"), code("a", "m.py", "python", "1\n2"), para("p1"), code("b", "m.py", "python", "3"), para("p2"), code("c", "m.py", "python", "4")];

  it("sin cambios no hay nada que aplicar, y editar toca solo el fragmento editado", () => {
    expect(plan(page, (f) => f).p).toEqual(EMPTY);
    expect(plan(page, ([a, b, c]) => [a!, { ...b!, text: "3b" }, c!]).p).toEqual({ ...EMPTY, updates: [{ id: "b", text: "3b" }] });
  });
  it("un fragmento vaciado conserva su bloque (RF-58)", () => {
    const r = plan(page, ([a, b, c]) => [a!, { ...b!, text: "" }, c!]);
    expect(r.p).toEqual({ ...EMPTY, updates: [{ id: "b", text: "" }] });
    expect(outline(r.page)).toEqual(["p0", "a", "p1", "b", "p2", "c"]);
  });
  it("dividir inserta el bloque nuevo justo después, con el mismo archivo y lenguaje", () => {
    const r = plan(page, (f) => splitFragment(f, 0, 1));
    expect(r.p).toEqual({ ...EMPTY, updates: [{ id: "a", text: "1" }], inserts: [{ anchor: "a", placement: "after", props: { file: "m.py", language: "python" }, texts: ["2"] }] });
    expect(outline(r.page)).toEqual(["p0", "a", "nuevo-1", "p1", "b", "p2", "c"]);
  });
  it("unir elimina solo el bloque sobrante", () => {
    const r = plan(page, (f) => mergeWithNext(f, 0)!);
    expect(r.p).toEqual({ ...EMPTY, updates: [{ id: "a", text: "1\n2\n3" }], removes: ["b"] });
    expect(outline(r.page)).toEqual(["p0", "a", "p1", "p2", "c"]);
  });
  it("reordenar mueve solo los fragmentos, con su id y sus props (oculto incluido)", () => {
    const hidden = page.map((b) => (b.id === "c" ? { ...b, props: { ...b.props, hidden: true } } : b));
    const r = plan(hidden, (f) => moveFragment(f, 2, 0));
    expect(outline(r.page)).toEqual(["p0", "c", "p1", "a", "p2", "b"]);
    expect(r.page[1]!.props.hidden).toBe(true);
    expect(r.p.updates).toEqual([]);
  });
  it("si queda primero un fragmento con otro lenguaje guardado, recibe el del archivo", () => {
    const mixed = [code("a", "m.py", "python", "1"), code("b", "m.py", "text", "2")];
    const r = plan(mixed, (f) => moveFragment(f, 1, 0));
    expect(r.p.updates).toEqual([{ id: "b", language: "python" }]);
    expect(groupCodeFiles(r.page).get("m.py")!.language).toBe("python");
  });
  it("en columnas, cada fragmento cambia de lugar sin mover las columnas ni lo demás", () => {
    const col = (id: string, children: Block[]): Block => ({ id, type: "column", props: {}, content: undefined, children });
    const cols = [{ id: "cl", type: "columnList", props: {}, content: undefined, children: [col("c1", [code("a", "m.py", "python", "1"), para("x")]), col("c2", [para("y"), code("b", "m.py", "python", "2")])] }];
    expect(outline(plan(cols, (f) => moveFragment(f, 0, 1)).page)).toEqual([["cl", [["c1", ["b", "x"]], ["c2", ["y", "a"]]]]]);
  });
  it("los hijos de un fragmento se quedan en su lugar al reordenar y suben al eliminarlo", () => {
    const kids = [code("a", "m.py", "python", "1", [para("x")]), code("b", "m.py", "python", "2", [para("y")])];
    expect(outline(plan(kids, (f) => moveFragment(f, 0, 1)).page)).toEqual([["b", ["x"]], ["a", ["y"]]]);
    expect(outline(plan(kids, (f) => mergeWithNext(f, 0)!).page)).toEqual([["a", ["x"]], "y"]);
  });
  it("entre un fragmento y otro anidado en él, el nuevo va como primer hijo (si no, cambiaría el orden del archivo)", () => {
    const nested = [code("a", "m.py", "python", "1\n2", [para("x"), code("b", "m.py", "python", "3")])];
    const r = plan(nested, (f) => splitFragment(f, 0, 1));
    expect(outline(r.page)).toEqual([["a", ["nuevo-1", "x", "b"]]]);
    expect(texts(r.page)).toEqual(["1", "2", "3"]);
    const swapped = plan(nested, (f) => moveFragment(f, 0, 1)).page;
    expect(outline(swapped)).toEqual([["b", ["x", "a"]]]);
    expect(texts(swapped)).toEqual(["3", "1\n2"]);
  });
  describe("la página cambió mientras la vista estaba abierta (RF-60)", () => {
    const file = groupCodeFiles(page).get("m.py")!;
    const edit = (id: string, text: string) => (f: CodeFragment[]) => f.map((x) => (x.id === id ? { ...x, text } : x));
    const same = (f: CodeFragment[]) => f;
    const outside = page.map((b) => (b.id === "b" ? code("b", "m.py", "python", "3 de fuera") : b));

    it("sin cambios propios no se toca nada: ni lo editado, ni lo borrado, ni lo agregado, ni lo reordenado fuera", () => {
      for (const p of [outside, page.filter((b) => b.id !== "b"), [para("p0")], [...page, code("z", "m.py", "python", "9")], page.toReversed()]) expect(plan(p, same, file).p).toEqual(EMPTY);
    });
    it("solo escribe el fragmento cambiado en la vista; si ambos lo cambiaron, gana la vista", () => {
      expect(plan(outside, edit("a", "mío"), file).p).toEqual({ ...EMPTY, updates: [{ id: "a", text: "mío" }] });
      expect(plan(outside, edit("b", "mío"), file).p).toEqual({ ...EMPTY, updates: [{ id: "b", text: "mío" }] });
    });
    it("un fragmento propio cuyo bloque ya no existe se crea en su lugar relativo", () => {
      const r = plan(page.filter((b) => b.id !== "b"), edit("b", "mío"), file);
      expect(r.p).toEqual({ ...EMPTY, inserts: [{ anchor: "a", placement: "after", props: { file: "m.py", language: "python" }, texts: ["mío"] }] });
      expect(texts(plan(page.filter((b) => b.id !== "a"), edit("a", "mío"), file).page)).toEqual(["mío", "3", "4"]);
      expect(plan([para("p0")], edit("b", "mío"), file).p.inserts).toEqual([{ anchor: null, placement: "before", props: { file: "m.py", language: "python" }, texts: ["mío"] }]);
    });
    it("un fragmento agregado fuera se queda en su sitio aunque la persona divida, una o reordene", () => {
      const more = page.toSpliced(3, 0, code("z", "m.py", "python", "9"));
      expect(texts(plan(more, (f) => splitFragment(f, 0, 1), file).page)).toEqual(["1", "2", "9", "3", "4"]);
      expect(texts(plan(more, (f) => mergeWithNext(f, 1)!, file).page)).toEqual(["1\n2", "9", "3\n4"]);
      expect(texts(plan(more, (f) => moveFragment(f, 0, 2), file).page)).toEqual(["3", "9", "4", "1\n2"]);
    });
    it("unir un fragmento que cambió fuera no elimina su bloque: se conserva ese texto", () => {
      const r = plan(outside, (f) => mergeWithNext(f, 0)!, file);
      expect(r.p.removes).toEqual([]);
      expect(texts(r.page)).toEqual(["1\n2\n3", "3 de fuera", "4"]);
    });
    it("reordenar en la vista no pisa el texto que cambió fuera", () => {
      expect(texts(plan(outside, (f) => moveFragment(f, 0, 2), file).page)).toEqual(["3 de fuera", "4", "1\n2"]);
    });
    it("si el archivo se renombró fuera, los cambios van a los mismos bloques y lo nuevo lleva el nombre actual", () => {
      const renamed = page.map((b) => (b.type === "codeBlock" ? { ...b, props: { ...b.props, file: "app.py" } } : b));
      const r = plan(renamed, (f) => splitFragment(f, 0, 1), file);
      expect(texts(r.page, "app.py")).toEqual(["1", "2", "3", "4"]);
      expect(texts(r.page)).toEqual([]);
    });
  });
  it("un bloque independiente también se aplica", () => {
    const solo = [para("p"), code("s", "", "python", "1")];
    expect(plan(solo, ([s]) => [{ ...s!, text: "2" }], codeFileOf(solo, "s")).p).toEqual({ ...EMPTY, updates: [{ id: "s", text: "2" }] });
  });

  describe("nombre y lenguaje finales (RF-59)", () => {
    const file = groupCodeFiles(page).get("m.py")!;
    const edited = { name: "app.ts", language: "typescript" };
    it("cambian en todos los fragmentos y en los nuevos, junto con el texto", () => {
      const p = planCodeFile(page, file, splitFragment(file.parts, 0, 1), edited);
      expect(p.updates).toEqual([{ id: "a", text: "1", file: "app.ts", language: "typescript" }, { id: "b", file: "app.ts", language: "typescript" }, { id: "c", file: "app.ts", language: "typescript" }]);
      expect(p.inserts[0]!.props).toEqual({ file: "app.ts", language: "typescript" });
      expect(texts(applyPlan(page, p), "app.ts")).toEqual(["1", "2", "3", "4"]);
    });
    it("iguales a los de `opened` no cambian nada, aunque el archivo se haya renombrado fuera", () => {
      const renamed = page.map((b) => (b.type === "codeBlock" ? { ...b, props: { ...b.props, file: "app.py" } } : b));
      expect(planCodeFile(renamed, file, file.parts, { name: file.name, language: file.language })).toEqual(EMPTY);
    });
    it("renombrar incluye los fragmentos agregados fuera", () => {
      const more = [...page, code("d", "m.py", "python", "5")];
      expect(planCodeFile(more, file, file.parts, { name: "app.py" }).updates.map((u) => [u.id, u.file])).toEqual(["a", "b", "c", "d"].map((id) => [id, "app.py"]));
    });
    it("uno nuevo con el nombre que dejó libre un renombrado no toma sus fragmentos; si lo creó alguien fuera, se une a él", () => {
      const nuevo: CodeFile = { name: "m.py", language: "sql", parts: [] };
      const added = [frag(null, "SELECT 1")];
      expect(planCodeFile(page, nuevo, added, {}, [file, nuevo])).toEqual({ ...EMPTY, inserts: [{ anchor: null, placement: "before", props: { file: "m.py", language: "sql" }, texts: ["SELECT 1"] }] });
      const other = codeFileOf([code("u", "util.js", "javascript", "1")], "u")!;
      expect(planCodeFile(page, nuevo, added, {}, [other, nuevo]).inserts).toEqual([{ anchor: "a", placement: "before", props: { file: "m.py", language: "python" }, texts: ["SELECT 1"] }]);
    });
    it("si fuera se renombró y otro archivo tomó su nombre, sigue a sus bloques", () => {
      const swapped = [...page.map((b) => (b.type === "codeBlock" ? { ...b, props: { ...b.props, file: "app.py" } } : b)), code("z", "m.py", "python", "9")];
      expect(planCodeFile(swapped, file, file.parts, { language: "sql" }).updates.map((u) => u.id)).toEqual(["a", "b", "c"]);
    });
  });
});

describe("propiedad: editar un archivo no pierde ni un carácter", () => {
  const source = fc.array(fc.constantFrom("a", "é", "😀", "\n", "\n", "\t", "  ", "}", "\r\n"), { maxLength: 12 }).map((c) => c.join(""));
  type Node = { kind: number; text: string; kids: Node[] };
  const node = (depth: number): fc.Arbitrary<Node> =>
    fc.record({ kind: fc.nat(5), text: source, kids: depth ? fc.array(node(depth - 1), { maxLength: 3 }) : fc.constant<Node[]>([]) });
  const build = (nodes: Node[], path = "b"): Block[] => nodes.map((n, i) => {
    const id = `${path}.${i}`;
    const kids = build(n.kids, id);
    if (n.kind === 0) return { ...para(id), children: kids };
    if (n.kind === 1 && kids.length) return { id, type: "columnList", props: {}, content: undefined, children: [{ id: `${id}c`, type: "column", props: {}, content: undefined, children: kids }] };
    const b = code(id, n.kind === 2 ? "otro.py" : "m.py", n.kind === 3 ? "text" : "python", n.text, kids);
    return { ...b, props: { ...b.props, hidden: n.kind === 4 } };
  });
  const op = fc.record({ kind: fc.constantFrom("split", "merge", "move", "type"), i: fc.nat(), j: fc.nat(), text: source });
  const all = (list: Block[]): Block[] => list.flatMap((b) => [b, ...all(b.children)]);
  const others = (page: Block[]) => all(page).filter((b) => b.props.file !== "m.py").map((b) => [b.id, b.props, b.content]);

  const editWith = (file: CodeFile, ops: { kind: string; i: number; j: number; text: string }[]): CodeFragment[] => {
    let list: CodeFragment[] = file.parts.map(({ id, text }) => ({ id, text }));
    for (const o of ops) {
      const i = o.i % list.length;
      const whole = joinFile({ parts: list });
      if (o.kind === "split") {
        const { text } = list[i]!;
        const at = o.j % (text.length + 1);
        const { from, to } = splitRange(text, at);
        const split = splitFragment(list, i, at);
        expect(split[i]!.text + text.slice(from, to) + split[i + 1]!.text).toBe(text);
        expect(["", "\n"]).toContain(text.slice(from, to));
        if (to > from) { expect(joinFile({ parts: split })).toBe(whole); expect(mergeWithNext(split, i)).toEqual(list); }
        list = split;
      } else if (o.kind === "merge") {
        list = mergeWithNext(list, i) ?? list;
        expect(joinFile({ parts: list })).toBe(whole);
      } else if (o.kind === "move") {
        const moved = moveFragment(list, i, o.j % list.length);
        expect(moved.map((f) => f.text).sort()).toEqual(list.map((f) => f.text).sort());
        list = moved;
      } else list = list.with(i, { ...list[i]!, text: o.text });
    }
    return list;
  };

  it("con cambios de fuera: queda lo propio, se respeta lo ajeno y el orden de la vista", () => {
    fc.assert(
      fc.property(fc.array(node(2), { minLength: 1, maxLength: 5 }), fc.array(op, { maxLength: 6 }), fc.array(fc.record({ kind: fc.constantFrom("text", "delete", "add"), i: fc.nat() }), { maxLength: 4 }), (nodes, ops, external) => {
        const page = build(nodes);
        const file = groupCodeFiles(page).get("m.py");
        if (!file) return;
        const list = editWith(file, ops);
        const outside = external.reduce((p, e, n) => {
          const parts = groupCodeFiles(p).get("m.py")?.parts ?? [];
          if (!parts.length) return p;
          const { id } = parts[e.i % parts.length]!;
          if (e.kind === "text") return applyPlan(p, { ...EMPTY, updates: [{ id, text: `fuera ${n}` }] });
          if (e.kind === "delete") return applyPlan(p, { ...EMPTY, removes: [id] });
          return [...p, code(`fuera-${n}`, "m.py", "python", `agregado ${n}`)];
        }, page);

        const now = new Map((groupCodeFiles(outside).get("m.py")?.parts ?? []).map((p) => [p.id, p.text]));
        const opened = new Map(file.parts.map((p) => [p.id, p.text]));
        const expected = list.flatMap((f) => {
          const own = f.id === null || opened.get(f.id) !== f.text;
          if (own) return [f.text];
          return now.has(f.id!) ? [now.get(f.id!)!] : [];
        });
        const result = applyPlan(outside, planCodeFile(outside, file, list));
        const parts = groupCodeFiles(result).get("m.py")?.parts ?? [];
        // De fuera: lo agregado, y lo que la vista unió pero cambió de texto en la página. Se queda tal cual.
        const foreign = new Map([...now].filter(([id, text]) => !opened.has(id) || (!list.some((f) => f.id === id) && opened.get(id) !== text)));
        expect(parts.filter((p) => !foreign.has(p.id)).map((p) => p.text)).toEqual(expected);
        for (const [id, text] of foreign) expect(parts.find((p) => p.id === id)?.text).toBe(text);
        expect(others(result)).toEqual(others(outside));
      }),
      { numRuns: 1000, seed: 18 },
    );
  });

  it("dividir, unir, mover, escribir y aplicar", () => {
    fc.assert(
      fc.property(fc.array(node(2), { minLength: 1, maxLength: 5 }), fc.array(op, { maxLength: 8 }), (nodes, ops) => {
        const page = build(nodes);
        const file = groupCodeFiles(page).get("m.py");
        if (!file) return;
        const list = editWith(file, ops);
        const result = applyPlan(page, planCodeFile(page, file, list));
        const after = groupCodeFiles(result).get("m.py")!;
        expect(after.parts.map((p) => p.text)).toEqual(list.map((f) => f.text));
        expect(after.language).toBe(file.language);
        const hidden = (p: Block[], id: string) => all(p).find((b) => b.id === id)!.props.hidden;
        list.forEach((f, k) => { if (f.id) { expect(after.parts[k]!.id).toBe(f.id); expect(hidden(result, f.id)).toBe(hidden(page, f.id)); } });
        expect(others(result)).toEqual(others(page)); // lo demás: mismo contenido y mismo orden
        expect(planCodeFile(result, after, after.parts)).toEqual(EMPTY);
      }),
      { numRuns: 1000, seed: 18 },
    );
  });
});

describe("prop hidden (RF-55)", () => {
  it("nace en false, viaja por el documento y una nota anterior sin ella se lee igual", () => {
    expect(defaultProps("codeBlock")).toEqual({ language: "text", file: "", hidden: false });
    const page = [{ ...code("a", "m.py", "python", "1"), props: { language: "python", file: "m.py", hidden: true } }, code("b", "m.py", "python", "2")];
    const fragment = new Y.Doc().getXmlFragment("doc");
    toYjs(page, fragment);
    expect(fromYjs(fragment)).toEqual(page);
    expect(texts(page)).toEqual(["1", "2"]);
  });
});
