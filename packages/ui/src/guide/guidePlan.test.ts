import { describe, it, expect } from "vitest";
import { brand, type Block, type PlanPage } from "@vnote/core";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { buildGuidePlan, GUIDE_BLOCK_TYPES, GUIDE_COVERAGE, GUIDE_PAGE_KEYS, type GuideShots } from "./guidePlan";

const walk = (p: PlanPage): PlanPage[] => [p, ...p.children.flatMap(walk)];
const blocksOf = (p: PlanPage): Block[] => walk(p).flatMap((x) => x.blocks.flatMap(function flat(b: Block): Block[] { return [b, ...b.children.flatMap(flat)]; }));

describe("espacio de bienvenida (guía de la app)", () => {
  for (const lang of ["es", "en"] as const) {
    const plan = buildGuidePlan(lang);
    const pages = walk(plan.root);

    it(`${lang}: trae páginas para cada grupo de funciones, con título y contenido`, () => {
      expect(plan.pageCount).toBe(pages.length);
      expect(plan.root.children.length).toBeGreaterThanOrEqual(15);
      for (const p of pages) expect(p.title.trim(), "título").not.toBe("");
      for (const p of plan.root.children) expect(p.blocks.length, p.title).toBeGreaterThan(0);
      expect(new Set(pages.map((p) => p.id)).size).toBe(pages.length);
    });

    it(`${lang}: muestra de verdad los componentes principales`, () => {
      const types = new Set(blocksOf(plan.root).map((b) => b.type));
      for (const t of GUIDE_BLOCK_TYPES) expect(types.has(t), `falta el bloque «${t}»`).toBe(true);
    });

    it(`${lang}: no repite ids de bloque y no deja textos sin traducir`, () => {
      const ids = blocksOf(plan.root).map((b) => b.id);
      expect(new Set(ids).size).toBe(ids.length);
      const text = JSON.stringify(plan.root);
      expect(text).not.toMatch(/guide\.[a-z]+\./i);
      expect(text).toContain(brand.name);
    });
  }

  it("los idiomas dan títulos distintos", () => {
    expect(buildGuidePlan("es").root.title).not.toBe(buildGuidePlan("en").root.title);
  });

  it("cubre las 19 secciones del manual: cada una apunta a una página de la guía que existe", () => {
    const manual = readFileSync(resolve(__dirname, "../../../../docs/manual/README.md"), "utf8");
    const numbers = [...manual.matchAll(/^## (\d+)\. /gm)].map((m) => Number(m[1]));
    expect(numbers.length).toBeGreaterThanOrEqual(19);
    for (const n of numbers) expect(GUIDE_COVERAGE[n], `sección ${n} del manual sin página en la guía`).toBeDefined();
    const children = buildGuidePlan("es").root.children;
    expect(GUIDE_PAGE_KEYS.length).toBe(children.length); // una clave por página, en el mismo orden
    for (const key of Object.values(GUIDE_COVERAGE)) expect(GUIDE_PAGE_KEYS, `la clave «${key}» no es una página de la guía`).toContain(key);
  });

  it("con capturas: pone imágenes que apuntan a adjuntos del plan", () => {
    const shots: GuideShots = {};
    for (const id of ["01-espacios", "02-espacio-vacio", "03-menu-barra", "04-pagina-editor", "05-paleta-recientes", "07-base-de-datos", "11-grafo", "14-respaldo", "15-ajustes"]) shots[id] = { hash: `h-${id}`, bytes: new Uint8Array([1, 2, 3]) };
    const plan = buildGuidePlan("es", shots);
    const imgs = blocksOf(plan.root).filter((b) => b.type === "image");
    expect(imgs.length).toBeGreaterThanOrEqual(9);
    for (const b of imgs) {
      const hash = String(b.props.url).replace("asset:", "");
      expect(plan.assets.has(hash), `adjunto ${hash}`).toBe(true);
      expect(String(b.props.caption)).not.toBe("");
    }
    expect(plan.assets.size).toBe(9);
  });

  it("sin capturas el plan no lleva imágenes ni adjuntos", () => {
    const plan = buildGuidePlan("en");
    expect(blocksOf(plan.root).some((b) => b.type === "image")).toBe(false);
    expect(plan.assets.size).toBe(0);
  });
});
