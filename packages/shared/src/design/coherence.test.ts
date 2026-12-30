// Spec 011: puertas de coherencia. Una infracción nueva rompe la prueba; la línea base solo puede encogerse.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve, relative } from "node:path";
import { RULES, RULE_HELP, declaredVars, scanCoherence, undefinedVars, type Rule } from "./coherence";
import { coherenceFiles, definedVars, designFiles, repoRoot } from "./coherenceFiles";

const none = new Set<string>();
const scan = (t: string) => scanCoherence(t, none);

describe("reglas de coherencia (fixtures)", () => {
  it("detecta variables CSS no definidas, pero no las declaradas, las externas ni las que tienen respaldo", () => {
    const defined = new Set(["--c-card"]);
    expect(undefinedVars("a{color:var(--c-card)}", defined)).toBe(0);
    expect(undefinedVars("a{border-radius:var(--radius-sm)}", defined)).toBe(1);
    expect(undefinedVars("a{x:var(--radius-sm, 4px)}", defined)).toBe(0);
    expect(undefinedVars("a{x:var(--bn-colors-menu-text)}", defined)).toBe(0);
    expect(undefinedVars("/* var(--nada) */", defined)).toBe(0);
  });
  it("reconoce variables declaradas en CSS, en estilos en línea y por asignación", () => {
    expect(declaredVars(":root{--a:1;--b : 2}")).toEqual(["--a", "--b"]);
    expect(declaredVars('style={{ "--c": 1 }}')).toEqual(["--c"]);
    expect(declaredVars('vars["--d"] = "x"')).toEqual(["--d"]);
  });
  it("detecta escalas por defecto de Tailwind y deja pasar los tokens", () => {
    expect(scan('className="text-sm rounded-md shadow-lg bg-red-500 text-white"').twScale).toBe(5);
    expect(scan('className="text-[length:var(--text-ui-size)] rounded-[var(--radius-md)] bg-[var(--c-card)] text-center"').twScale).toBe(0);
  });
  it("detecta rounded pelado, duration-*, alias legacy y ring-[var(--c-danger)] sin falsos positivos en JS o prosa", () => {
    expect(scan('className="rounded p-2 duration-150 bg-[var(--selected)] ring-[var(--c-danger)]"').twScale).toBe(4);
    expect(scan('const rounded = header.rounded; const msg = "90°, rounded or curved.";').twScale).toBe(0);
  });
  it("detecta sombras arbitrarias, text-shadow literal y rgb/rgba literales, permitiendo tokens", () => {
    expect(scan('className="shadow-[0_4px_12px_rgba(0,0,0,0.3)] [text-shadow:0_1px_3px_rgba(0,0,0,0.6)]"').twScale).toBe(4);
    expect(scan('className="shadow-[var(--elevation-3)] [text-shadow:var(--text-shadow-on-media)]"').twScale).toBe(0);
  });
  it("detecta controles crudos y no confunde otros nombres", () => {
    expect(scan("<button>a</button><input /><select></select><textarea/>").rawControl).toBe(4);
    expect(scan("<Button>a</Button><TextField /><buttonGroup>").rawControl).toBe(0);
  });
  it("detecta estilos visuales literales en línea y permite geometría, tokens y datos", () => {
    expect(scan('<p style={{ color: "red", padding: 8, fontSize: "12px" }} />').inlineVisual).toBe(3);
    expect(scan('<p style={{ color: "var(--c-text)", left: x, top: 4, width: "50%", background: item.color }} />').inlineVisual).toBe(0);
  });
  it("detecta title= como tooltip en elementos nativos, no en componentes ni en iframes", () => {
    expect(scan('<button title="Ayuda" onClick={() => go()}>x</button><a href="x" title={u}>y</a>').titleTooltip).toBe(2);
    expect(scan('<Dialog title="Hola" /><iframe title="Video" />').titleTooltip).toBe(0);
  });
  it("detecta capas propias y z-index numérico", () => {
    expect(scan('<div className="fixed inset-0" role="dialog" aria-modal="true" />').ownOverlay).toBe(3);
    expect(scan('className="z-50 z-[60]" style={{ zIndex: 5 }}').rawZIndex).toBe(3);
    expect(scan('className="z-[var(--z-menu)]"').rawZIndex).toBe(0);
  });
});

describe("la interfaz no suma infracciones de coherencia", () => {
  const baseline: Record<string, Partial<Record<Rule, number>>> = JSON.parse(readFileSync(resolve(__dirname, "coherence.baseline.json"), "utf8"));
  it("la línea base está vacía (0 excepciones)", () => {
    expect(baseline).toEqual({});
  });
  const defined = definedVars();
  const counts: Record<string, Partial<Record<Rule, number>>> = {};
  for (const f of coherenceFiles()) {
    const r = scanCoherence(readFileSync(f, "utf8"), defined);
    const hit = Object.fromEntries(RULES.filter((k) => r[k] > 0).map((k) => [k, r[k]]));
    if (Object.keys(hit).length) counts[relative(repoRoot, f)] = hit;
  }
  for (const rule of RULES) {
    it(`${rule}: ningún archivo supera su excepción; ${RULE_HELP[rule]}`, () => {
      const over = Object.entries(counts).filter(([f, c]) => (c[rule] ?? 0) > (baseline[f]?.[rule] ?? 0)).map(([f, c]) => `${f}: ${c[rule]} > ${baseline[f]?.[rule] ?? 0}`);
      expect(over).toEqual([]);
    });
    it(`${rule}: la lista de excepciones solo puede encogerse (quita lo ya migrado)`, () => {
      const loose = Object.entries(baseline).filter(([f, c]) => (c[rule] ?? 0) > (counts[f]?.[rule] ?? 0)).map(([f]) => f);
      expect(loose).toEqual([]);
    });
  }
});

describe("el propio sistema de diseño", () => {
  it("no usa variables CSS que no estén definidas", () => {
    const defined = definedVars();
    const bad = designFiles().map((f) => [relative(repoRoot, f), undefinedVars(readFileSync(f, "utf8"), defined)] as const).filter(([, n]) => n > 0);
    expect(bad).toEqual([]);
  });
  it("no usa escalas por defecto de Tailwind, rounded pelado, duration-*, alias legacy ni ring-[var(--c-danger)]", () => {
    const defined = definedVars();
    const bad = designFiles()
      .filter((f) => /\.tsx$/.test(f) || /[\\/]formStyles\.ts$/.test(f))
      .map((f) => [relative(repoRoot, f), scanCoherence(readFileSync(f, "utf8"), defined).twScale] as const)
      .filter(([, n]) => n > 0);
    expect(bad).toEqual([]);
  });
  it("los componentes .tsx de shared/design no contienen colores hexadecimales literales", () => {
    const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
    const bad = designFiles()
      .filter((f) => /\.tsx$/.test(f))
      .map((f) => [relative(repoRoot, f), (strip(readFileSync(f, "utf8")).match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).length] as const)
      .filter(([, n]) => n > 0);
    expect(bad).toEqual([]);
  });
});

describe("hojas de estilo propias", () => {
  const allowed: string[] = JSON.parse(readFileSync(resolve(__dirname, "cssAllowlist.json"), "utf8")).files;
  const css = coherenceFiles().filter((f) => f.endsWith(".css")).map((f) => relative(repoRoot, f)).sort();
  it("no hay .css nuevo: la UI nueva usa clases de Tailwind con tokens o un componente de shared/design", () => {
    expect(css.filter((f) => !allowed.includes(f))).toEqual([]);
  });
  it("la lista permitida solo puede encogerse (quita los .css ya eliminados)", () => {
    expect(allowed.filter((f) => !css.includes(f))).toEqual([]);
  });
  it("ningún .css fuera de shared/design contiene colores hexadecimales ni rgb/rgba literales", () => {
    const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, "");
    const bad = coherenceFiles()
      .filter((f) => f.endsWith(".css"))
      .map((f) => {
        const clean = strip(readFileSync(f, "utf8"));
        const hits = (clean.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).length + (clean.match(/(?<![a-zA-Z0-9-])rgba?\s*\(/g) ?? []).length;
        return [relative(repoRoot, f), hits] as const;
      })
      .filter(([, n]) => n > 0);
    expect(bad).toEqual([]);
  });
});
