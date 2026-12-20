// Conversión Mermaid ↔ lienzo (spec 017, RF-4). TS puro y sin depender de `content` (que ya depende de `diagrams`):
// `mermaidToDiagram` devuelve un diagrama v3 «disperso» (sin estilos); `parseDiagram` de content completa los estilos al leerlo.
import { autoLayoutDiagram } from "./autoLayout";
import { detectMermaidKind } from "./mermaidCatalog";
import { entityHeight, parseEntity } from "./er";

type Caps = { startCap?: string; endCap?: string; dash?: "solid" | "dashed" | "dotted" };
export type SparseNode = { id: string; shape: string; x: number; y: number; w: number; h: number; text: string };
export type SparseEdge = { id: string; from: { node: string; anchor: string }; to: { node: string; anchor: string }; route: "orthogonal"; label: string; style?: Caps };
export type SparseDiagram = { version: 3; nodes: SparseNode[]; edges: SparseEdge[] };

const CONVERTIBLE = new Set(["flowchart", "state", "class", "er"]);
/** Solo flujo, estados, clases y ER tienen equivalente en el lienzo. */
export const canConvertMermaidToCanvas = (code: string): boolean => CONVERTIBLE.has(detectMermaidKind(code) ?? "");

const SIZE: Record<string, [number, number]> = {
  terminator: [140, 50], process: [140, 60], decision: [140, 80], io: [140, 60], circle: [80, 80], cylinder: [130, 80],
  state: [120, 50], initial: [24, 24], final: [28, 28],
};
const CLASS_W = 180;
const classH = (text: string) => text.split("\n").filter(Boolean).length * 18 + 3 * 8 + 2;

/** Líneas útiles del cuerpo (sin cabecera, vacíos, comentarios ni configuración). */
function body(code: string): string[] {
  const lines = code.split(/\r?\n/);
  let i = 0;
  if (lines[0]?.trim() === "---") i = lines.findIndex((l, k) => k > 0 && l.trim() === "---") + 1;
  const rest = lines.slice(i).map((l) => l.trim()).filter((l) => l !== "" && !l.startsWith("%%"));
  return rest.slice(1);
}
const unquote = (s: string) => s.trim().replace(/^"(.*)"$/, "$1").replace(/<br\s*\/?>/gi, "\n").replace(/#quot;/g, '"');

class Builder {
  nodes = new Map<string, SparseNode>();
  edges: SparseEdge[] = [];
  node(key: string, shape: string, text: string, size?: [number, number]): string {
    const existing = this.nodes.get(key);
    if (existing) {
      if (text && existing.text === key) Object.assign(existing, { shape, text, ...(size ? { w: size[0], h: size[1] } : {}) });
      return existing.id;
    }
    const [w, h] = size ?? SIZE[shape] ?? [140, 60];
    const n: SparseNode = { id: `m${this.nodes.size + 1}`, shape, x: 0, y: 0, w, h, text };
    this.nodes.set(key, n);
    return n.id;
  }
  edge(from: string, to: string, label = "", style?: Caps) {
    this.edges.push({ id: `c${this.edges.length + 1}`, from: { node: from, anchor: "s" }, to: { node: to, anchor: "n" }, route: "orthogonal", label, ...(style ? { style } : {}) });
  }
  done(direction: "TB" | "LR"): SparseDiagram {
    const laid = autoLayoutDiagram({ nodes: [...this.nodes.values()], edges: this.edges }, { direction });
    return { version: 3, nodes: laid.nodes, edges: laid.edges as SparseEdge[] };
  }
}

// --- Flujo ---
const NODE_RE = /^([\w-]+)\s*(?:\(\[(.*)\]\)|\(\((.*)\)\)|\[\((.*)\)\]|\[\/(.*)\/\]|\[(.*)\]|\((.*)\)|\{(.*)\})?$/;
const FLOW_SHAPES = ["terminator", "circle", "cylinder", "io", "process", "process", "decision"] as const;
const FLOW_EDGE = /\s*(?:--\s*([^>|-][^>]*?)\s*-->|-\.->|==>|-->|---)(?:\|([^|]*)\|)?\s*/g;

function flowNode(b: Builder, token: string): string | null {
  const m = NODE_RE.exec(token.trim());
  if (!m) return null;
  const at = m.slice(2).findIndex((g) => g !== undefined);
  return at < 0 ? b.node(m[1]!, "process", m[1]!) : b.node(m[1]!, FLOW_SHAPES[at]!, unquote(m[at + 2]!));
}

function parseFlow(code: string): SparseDiagram {
  const b = new Builder();
  const header = code.split(/\r?\n/).map((l) => l.trim()).find((l) => /^(flowchart|graph)\b/.test(l)) ?? "";
  const direction = /\b(LR|RL)\b/.test(header) ? "LR" : "TB";
  for (const line of body(code)) {
    if (/^(subgraph|end|classDef|class|style|linkStyle|click|direction)\b/.test(line)) continue;
    const ops = [...line.matchAll(FLOW_EDGE)];
    if (ops.length === 0) { flowNode(b, line.replace(/;$/, "")); continue; }
    let prev: string | null = null;
    let cursor = 0;
    for (let i = 0; i <= ops.length; i++) {
      const end = i < ops.length ? ops[i]!.index! : line.length;
      const id = flowNode(b, line.slice(cursor, end).replace(/;$/, ""));
      if (prev && id) {
        const op = ops[i - 1]!;
        b.edge(prev, id, unquote(op[1] ?? op[2] ?? ""), op[0].includes("---") ? { endCap: "none" } : op[0].includes(".") ? { dash: "dashed" } : undefined);
      }
      prev = id;
      if (i < ops.length) cursor = end + ops[i]![0].length;
    }
  }
  return b.done(direction);
}

// --- Estados ---
function parseState(code: string): SparseDiagram {
  const b = new Builder();
  const ref = (token: string, asSource: boolean) =>
    token === "[*]" ? (asSource ? b.node("[*]start", "initial", "") : b.node("[*]end", "final", "")) : b.node(token, "state", token);
  for (const line of body(code)) {
    const alias = /^state\s+"(.+)"\s+as\s+([\w-]+)$/.exec(line);
    if (alias) { b.node(alias[2]!, "state", alias[1]!); continue; }
    const t = /^(\[\*\]|[\w-]+)\s*-->\s*(\[\*\]|[\w-]+)\s*(?::\s*(.*))?$/.exec(line);
    if (t) b.edge(ref(t[1]!, true), ref(t[2]!, false), t[3]?.trim() ?? "");
    else if (/^[\w-]+$/.test(line)) ref(line, true);
  }
  return b.done("TB");
}

// --- Clases ---
const CLASS_REL: [RegExp, Caps, boolean][] = [
  [/<\|--/, { endCap: "triangle" }, true],
  [/--\|>/, { endCap: "triangle" }, false],
  [/\.\.\|>/, { endCap: "triangle", dash: "dashed" }, false],
  [/<\|\.\./, { endCap: "triangle", dash: "dashed" }, true],
  [/\*--/, { startCap: "diamond", endCap: "none" }, false],
  [/o--/, { startCap: "diamondOpen", endCap: "none" }, false],
  [/\.\.>/, { endCap: "open", dash: "dashed" }, false],
  [/-->/, { endCap: "open" }, false],
  [/--/, { endCap: "none" }, false],
];

function parseClassDiagram(code: string): SparseDiagram {
  const b = new Builder();
  const members = new Map<string, string[]>();
  const lines = body(code);
  const cls = (name: string) => { if (!members.has(name)) members.set(name, []); return name; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const open = /^class\s+([\w-]+)\s*\{$/.exec(line);
    if (open) {
      cls(open[1]!);
      for (i++; i < lines.length && lines[i] !== "}"; i++) members.get(open[1]!)!.push(lines[i]!);
      continue;
    }
    const bare = /^class\s+([\w-]+)$/.exec(line);
    if (bare) { cls(bare[1]!); continue; }
    const member = /^([\w-]+)\s*:\s*(.+)$/.exec(line);
    const rel = CLASS_REL.find(([re]) => re.test(line));
    if (rel && !member) {
      const [l, r] = line.split(rel[0]).map((s) => s.trim().split(/\s*:\s*/)[0]!.replace(/"[^"]*"/g, "").trim());
      const label = /:\s*(.+)$/.exec(line)?.[1]?.trim() ?? "";
      if (!l || !r) continue;
      const [from, to] = rel[2] ? [cls(r), cls(l)] : [cls(l), cls(r)];
      b.edge(from, to, label, rel[1]);
      continue;
    }
    if (member) members.set(cls(member[1]!), [...members.get(member[1]!)!, member[2]!.trim()]);
  }
  // Los nodos se crean después para tener su texto completo; las aristas guardan la clave del nombre.
  const ids = new Map<string, string>();
  for (const [name, list] of members) {
    const attrs = list.filter((m) => !m.includes("(")), methods = list.filter((m) => m.includes("("));
    const text = [name, "--", ...attrs, "--", ...methods].join("\n");
    ids.set(name, b.node(name, "class", text, [CLASS_W, classH(text)]));
  }
  b.edges = b.edges.map((e) => ({ ...e, from: { ...e.from, node: ids.get(e.from.node) ?? e.from.node }, to: { ...e.to, node: ids.get(e.to.node) ?? e.to.node } }));
  return b.done("TB");
}

// --- ER ---
const ER_CAP: Record<string, string> = { "||": "crowOne", "|o": "crowZeroOne", "o|": "crowZeroOne", "}|": "crowMany", "|{": "crowMany", "}o": "crowZeroMany", "o{": "crowZeroMany" };

function parseEr(code: string): SparseDiagram {
  const b = new Builder();
  const fields = new Map<string, string[]>();
  const ent = (name: string) => { if (!fields.has(name)) fields.set(name, []); return name; };
  const rels: [string, string, string, Caps][] = [];
  const lines = body(code);
  for (let i = 0; i < lines.length; i++) {
    const open = /^([\w-]+)\s*\{$/.exec(lines[i]!);
    if (open) {
      ent(open[1]!);
      for (i++; i < lines.length && lines[i] !== "}"; i++) {
        const [type, name, key] = lines[i]!.split(/\s+/);
        if (type && name) fields.get(open[1]!)!.push(`${key && /^(PK|FK|UK)$/.test(key) ? `${key} ` : ""}${name}: ${type}`);
      }
      continue;
    }
    const r = /^([\w-]+)\s+([|}o][|o])(?:--|\.\.)([|o][|{o])\s+([\w-]+)\s*(?::\s*(.*))?$/.exec(lines[i]!);
    if (r) rels.push([ent(r[1]!), ent(r[4]!), unquote(r[5] ?? ""), { startCap: ER_CAP[r[2]!] ?? "crowOne", endCap: ER_CAP[r[3]!] ?? "crowOne" }]);
  }
  const ids = new Map<string, string>();
  for (const [name, list] of fields) {
    const text = [name, ...list].join("\n");
    ids.set(name, b.node(name, "entity", text, [200, entityHeight(text)]));
  }
  for (const [l, r, label, caps] of rels) b.edge(ids.get(l)!, ids.get(r)!, label, caps);
  return b.done("LR");
}

/** Lienzo editable a partir de código Mermaid compatible; `null` si la familia no se puede convertir o no hay nada que dibujar. */
export function mermaidToDiagram(code: string): SparseDiagram | null {
  const kind = detectMermaidKind(code);
  const d = kind === "flowchart" ? parseFlow(code) : kind === "state" ? parseState(code) : kind === "class" ? parseClassDiagram(code) : kind === "er" ? parseEr(code) : null;
  return d && d.nodes.length > 0 ? d : null;
}

// --- Lienzo → Mermaid ---
type InNode = { id: string; shape: string; text: string };
type InEdge = { from: { node: string } | object; to: { node: string } | object; label?: string; style?: Caps };
const quote = (s: string) => `"${s.replace(/"/g, "#quot;").replace(/\n/g, "<br/>")}"`;
const endNode = (e: { node: string } | object) => ("node" in e ? e.node : null);
const FLOW_WRAP: Record<string, [string, string]> = { terminator: ["([", "])"], decision: ["{", "}"], io: ["[/", "/]"], circle: ["((", "))"], doubleCircle: ["((", "))"], cylinder: ["[(", ")]"] };
const CAP_ER = (c: string | undefined, left: boolean) =>
  c === "crowMany" ? (left ? "}|" : "|{") : c === "crowZeroMany" ? (left ? "}o" : "o{") : c === "crowZeroOne" ? (left ? "|o" : "o|") : "||";

/** Código Mermaid equivalente al lienzo (para «Copiar como Mermaid»): ER si hay tablas, clases, estados o, si no, flujo. */
export function diagramToMermaid(d: { nodes: InNode[]; edges: InEdge[] }): string {
  const nodes = d.nodes.filter((n) => n.shape !== "container" && n.shape !== "note" && n.shape !== "freeText");
  const ids = new Map(nodes.map((n, i) => [n.id, `n${i + 1}`]));
  const edges = d.edges.flatMap((e) => { const f = endNode(e.from), t = endNode(e.to); return f && t && ids.has(f) && ids.has(t) ? [{ f, t, e }] : []; });
  const has = (s: string) => nodes.some((n) => n.shape === s);
  const firstLine = (t: string) => t.split("\n").map((l) => l.trim()).find(Boolean) ?? "";
  const safe = (t: string, fallback: string) => firstLine(t).replace(/[^\p{L}\p{N}_-]/gu, "_") || fallback;

  if (has("entity")) {
    const name = new Map(nodes.map((n) => [n.id, safe(parseEntity(n.text).name, ids.get(n.id)!)]));
    const out = ["erDiagram"];
    for (const n of nodes.filter((x) => x.shape === "entity")) {
      const p = parseEntity(n.text);
      out.push(`  ${name.get(n.id)} {`, ...p.fields.map((f) => `    ${f.type ?? "string"} ${f.name}${f.key ? ` ${f.key}` : ""}`), "  }");
    }
    for (const { f, t, e } of edges) out.push(`  ${name.get(f)} ${CAP_ER(e.style?.startCap, true)}--${CAP_ER(e.style?.endCap, false)} ${name.get(t)} : ${quote(e.label || "rel")}`);
    return out.join("\n");
  }
  if (has("class")) {
    const name = new Map(nodes.map((n) => [n.id, safe(n.text.split("\n").map((l) => l.trim()).find((l) => l && !/^(«|<<)/.test(l)) ?? "", ids.get(n.id)!)]));
    const out = ["classDiagram"];
    for (const n of nodes.filter((x) => x.shape === "class")) {
      const lines = n.text.split("\n").map((l) => l.trim()).filter((l) => l && !/^-{2,}$/.test(l) && !/^(«|<<)/.test(l)).slice(1);
      out.push(lines.length ? `  class ${name.get(n.id)} {\n${lines.map((l) => `    ${l}`).join("\n")}\n  }` : `  class ${name.get(n.id)}`);
    }
    for (const { f, t, e } of edges) {
      const s = e.style ?? {};
      const op = s.startCap === "diamond" ? "*--" : s.startCap === "diamondOpen" ? "o--" : s.endCap === "triangle" ? (s.dash === "dashed" ? "..|>" : "--|>") : s.endCap === "open" ? (s.dash === "dashed" ? "..>" : "-->") : "--";
      out.push(`  ${name.get(f)} ${op} ${name.get(t)}${e.label ? ` : ${e.label}` : ""}`);
    }
    return out.join("\n");
  }
  if (has("state") || has("initial") || has("final")) {
    const ref = (id: string) => { const n = nodes.find((x) => x.id === id)!; return n.shape === "initial" || n.shape === "final" ? "[*]" : ids.get(id)!; };
    const out = ["stateDiagram-v2", ...nodes.filter((n) => n.shape !== "initial" && n.shape !== "final").map((n) => `  state ${quote(firstLine(n.text) || ids.get(n.id)!)} as ${ids.get(n.id)}`)];
    for (const { f, t, e } of edges) out.push(`  ${ref(f)} --> ${ref(t)}${e.label ? ` : ${e.label}` : ""}`);
    return out.join("\n");
  }
  const out = ["flowchart TD", ...nodes.map((n) => { const [a, z] = FLOW_WRAP[n.shape] ?? ["[", "]"]; return `  ${ids.get(n.id)}${a}${quote(n.text || " ")}${z}`; })];
  for (const { f, t, e } of edges) {
    const arrow = e.style?.endCap === "none" ? "---" : e.style?.dash === "dashed" ? "-.->" : "-->";
    out.push(`  ${ids.get(f)} ${arrow}${e.label ? `|${quote(e.label)}|` : ""} ${ids.get(t)}`);
  }
  return out.join("\n");
}

