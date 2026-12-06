// Arquitectura modular (docs/architecture.md): fronteras entre módulos, capas, plataformas y lista legacy que solo encoge.
import { describe, it, expect } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve, join, relative, dirname, sep } from "node:path";

const root = resolve(__dirname, "..");
const modulesSrc = resolve(root, "packages/modules/src");
const LAYERS = ["domain", "application", "ports", "ui", "i18n"];
const PURE_LAYERS = ["domain", "application", "ports"];
const LEGACY_DIRS = ["packages/core/src", "packages/ui/src"];

const walk = (dir: string): string[] =>
  !existsSync(dir) ? [] : readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? (n === "node_modules" || n === "dist" ? [] : walk(p)) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
const rel = (f: string) => relative(root, f).split(sep).join("/");
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const specifiers = (f: string): string[] =>
  [...strip(readFileSync(f, "utf8")).matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1]!);
const isTest = (f: string) => /\.test\.tsx?$/.test(f);
/** Módulos agrupados: sus hijos son submódulos (cada uno con sus capas) que pueden importarse entre sí, incluso en ciclo; hacia afuera el grupo es un solo módulo con un `index.ts`. */
const GROUPED = ["content", "editor"];
const moduleNames = () => (existsSync(modulesSrc) ? readdirSync(modulesSrc).filter((n) => statSync(join(modulesSrc, n)).isDirectory()) : []);
const unitDirs = () => moduleNames().flatMap((m) => GROUPED.includes(m)
  ? readdirSync(join(modulesSrc, m)).filter((n) => statSync(join(modulesSrc, m, n)).isDirectory()).map((n) => join(modulesSrc, m, n))
  : [join(modulesSrc, m)]);
const moduleFiles = () => walk(modulesSrc).filter((f) => !isTest(f));
const moduleOf = (f: string) => relative(modulesSrc, f).split(sep)[0]!;
/** Segmentos de ruta dentro de la unidad (módulo o submódulo): [capa, ...resto]. */
const inUnit = (f: string) => { const p = relative(modulesSrc, f).split(sep); return GROUPED.includes(p[0]!) ? p.slice(2) : p.slice(1); };
const layerOf = (f: string) => inUnit(f)[0]!;
const unitOfFile = (f: string) => { const p = relative(modulesSrc, f).split(sep); return GROUPED.includes(p[0]!) ? `${p[0]}/${p[1]}` : p[0]!; };

describe("arquitectura modular", () => {
  it.each(["modules", "shared", "platform-web", "platform-tauri"])("packages/%s es un paquete @vnote con src/index.ts", (d) => {
    const pkg = resolve(root, "packages", d, "package.json");
    expect(existsSync(pkg)).toBe(true);
    expect(JSON.parse(readFileSync(pkg, "utf8")).name).toBe(`@vnote/${d}`);
    expect(existsSync(resolve(root, "packages", d, "src/index.ts"))).toBe(true);
  });

  it("cada módulo tiene index.ts y solo carpetas de capa permitidas", () => {
    for (const m of moduleNames()) expect(existsSync(join(modulesSrc, m, "index.ts")), `${m}/index.ts`).toBe(true);
    for (const u of unitDirs()) {
      const dirs = readdirSync(u).filter((n) => statSync(join(u, n)).isDirectory());
      expect(dirs.filter((d) => !LAYERS.includes(d)), `carpetas no permitidas en ${relative(modulesSrc, u)}`).toEqual([]);
    }
  });

  it("domain, application y ports no importan React, DOM, Tauri, plataformas ni la capa ui", () => {
    const bad = moduleFiles().filter((f) => PURE_LAYERS.includes(layerOf(f))).filter((f) =>
      specifiers(f).some((s) => /^(react|react-dom|@tauri-apps\/.+|@vnote\/(platform-.+|adapters-.+|ui))$/.test(s) || /(^|\/)ui(\/|$)/.test(s))
      || /\b(window|document|localStorage|sessionStorage)\b/.test(strip(readFileSync(f, "utf8"))));
    expect(bad.map(rel)).toEqual([]);
  });

  it("domain no importa application; ports no importa application ni ui", () => {
    const bad = moduleFiles().filter((f) => {
      const layer = layerOf(f);
      const forbidden = layer === "domain" ? ["application"] : layer === "ports" ? ["application", "ui"] : [];
      return specifiers(f).some((s) => {
        if (!s.startsWith(".")) return false;
        const t = resolve(dirname(f), s);
        return unitOfFile(t) === unitOfFile(f) && forbidden.includes(layerOf(t));
      });
    });
    expect(bad.map(rel)).toEqual([]);
  });

  it("un módulo solo importa a otro por su index.ts (sin internos) y sin ciclos", () => {
    const deps = new Map<string, Set<string>>();
    const bad: string[] = [];
    for (const f of moduleFiles()) {
      const from = moduleOf(f);
      for (const s of specifiers(f)) {
        let target: string | null = null;
        let deep = false;
        if (s.startsWith(".")) {
          const parts = relative(modulesSrc, resolve(dirname(f), s)).split(sep);
          if (parts[0] === ".." ) continue;
          target = parts[0]!;
          deep = parts.length > 1 && !(parts.length === 2 && parts[1] === "index");
        } else if (s.startsWith("@vnote/modules/")) {
          const parts = s.slice("@vnote/modules/".length).split("/");
          target = parts[0]!;
          deep = parts.length > 1 && !(parts.length === 2 && parts[1] === "index") && !["testing", "contract"].includes(parts[1]!) && !(parts.length === 2 && parts[1] === "ui");
        }
        if (!target || target === from) continue;
        if (deep) bad.push(`${rel(f)} -> ${s}`);
        (deps.get(from) ?? deps.set(from, new Set()).get(from)!).add(target);
      }
    }
    expect(bad).toEqual([]);
    const state = new Map<string, number>();
    const cycle: string[] = [];
    const visit = (n: string, path: string[]) => {
      if (state.get(n) === 2) return;
      if (state.get(n) === 1) { cycle.push([...path, n].join(" -> ")); return; }
      state.set(n, 1);
      for (const d of deps.get(n) ?? []) visit(d, [...path, n]);
      state.set(n, 2);
    };
    for (const n of deps.keys()) visit(n, []);
    expect(cycle).toEqual([]);
  });

  it("solo las apps importan el shell (raíz de composición)", () => {
    const bad = moduleFiles().filter((f) => moduleOf(f) !== "shell" && specifiers(f).some((s) => /^@vnote\/modules\/shell(\/|$)/.test(s) || /(^|\/)shell(\/|$)/.test(s) && s.startsWith(".")));
    expect(bad.map(rel)).toEqual([]);
  });

  it("shared no importa módulos ni plataformas; los módulos no importan plataformas", () => {
    const sharedBad = walk(resolve(root, "packages/shared/src")).filter((f) => specifiers(f).some((s) => /^@vnote\/(modules|platform-.+|adapters-.+|core|ui)/.test(s)));
    const modBad = moduleFiles().filter((f) => specifiers(f).some((s) => /^@vnote\/(platform-.+|adapters-.+)/.test(s)));
    expect([...sharedBad, ...modBad].map(rel)).toEqual([]);
  });

  it("los módulos nuevos no usan ramas por sistema operativo", () => {
    const bad = moduleFiles().filter((f) => /\b(process\.platform|navigator\.(platform|userAgent))\b/.test(strip(readFileSync(f, "utf8"))));
    expect(bad.map(rel)).toEqual([]);
  });
});

describe("lista legacy (solo puede encogerse)", () => {
  const listed: string[] = JSON.parse(readFileSync(resolve(__dirname, "architecture.legacy.json"), "utf8")).files;
  const current = LEGACY_DIRS.flatMap((d) => walk(resolve(root, d))).map(rel).sort();

  it("no se agregan archivos nuevos a core, ui ni adapters-*: van al módulo dueño", () => {
    expect(current.filter((f) => !listed.includes(f))).toEqual([]);
  });
  it("los archivos ya migrados se quitan de la lista", () => {
    expect(listed.filter((f) => !current.includes(f))).toEqual([]);
  });
});
