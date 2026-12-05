import { describe, it, expect } from "vitest";
import { brand } from "@vnote/shared";
import { type Block } from "@vnote/modules/content";
import { type PlanPage } from "@vnote/modules/import";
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

  it("la página principal es un índice: una mención a cada subpágina de la guía", () => {
    for (const lang of ["es", "en"] as const) {
      const root = buildGuidePlan(lang).root;
      const mentions = root.blocks.flatMap((b) => (Array.isArray(b.content) ? b.content : [])).filter((i) => i.type === "mention");
      for (const c of root.children) expect(mentions.some((m) => m.type === "mention" && m.pageId === c.id && m.title === c.title), `${lang}: sin enlace a «${c.title}»`).toBe(true);
    }
  });

  it("los idiomas dan títulos distintos", () => {
    expect(buildGuidePlan("es").root.title).not.toBe(buildGuidePlan("en").root.title);
  });

  it("cubre las 19 secciones del manual: cada una apunta a una página de la guía que existe", () => {
    const manual = readFileSync(resolve(__dirname, "../../../../../docs/manual/README.md"), "utf8");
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

/** Texto plano de los bloques de una página (sin sus subpáginas): párrafos, listas, avisos, celdas de tabla. */
const plain = (p: PlanPage): string => p.blocks.flatMap(function flat(b: Block): string[] {
  const c = b.content;
  const own = Array.isArray(c) ? c.map((i) => (i.type === "text" ? i.text : i.type === "mention" ? i.title : "")) : c && "rows" in c ? c.rows.flat().flatMap((cell) => cell.map((i) => (i.type === "text" ? i.text : ""))) : [];
  return [...own, ...b.children.flatMap(flat)];
}).join(" ");
const words = (t: string): number => t.split(/\s+/).filter(Boolean).length;
const h2s = (p: PlanPage): number => p.blocks.filter((b) => b.type === "heading" && b.props.level === 2).length;

describe("documentación de bienvenida extensa y descriptiva", () => {
  for (const lang of ["es", "en"] as const) {
    const root = buildGuidePlan(lang).root;
    it(`${lang}: la página principal describe la app y la guía antes del índice (los enlaces los cubre la prueba del índice)`, () => {
      const intro = root.blocks.filter((b) => b.type === "paragraph");
      expect(intro.length, "párrafos de descripción").toBeGreaterThanOrEqual(3);
      const descWords = words(intro.map((b) => (Array.isArray(b.content) ? b.content.map((i) => (i.type === "text" ? i.text : "")).join("") : "")).join(" "));
      expect(descWords, "palabras de descripción").toBeGreaterThanOrEqual(90);
    });
    it(`${lang}: cada subpágina es un tema extenso, con varias secciones`, () => {
      const short: string[] = [];
      for (const c of root.children) {
        const total = words([c, ...c.children].map(plain).join(" "));
        const min = c.title === "FAQ" || c.title === "Preguntas frecuentes" ? 150 : 220;
        if (total < min) short.push(`«${c.title}»: ${total} palabras (mín. ${min})`);
        if (h2s(c) + c.children.length < 3) short.push(`«${c.title}»: ${h2s(c) + c.children.length} secciones (mín. 3)`);
      }
      expect(short).toEqual([]);
    });
    it(`${lang}: cada subpágina de un componente explica qué es, cómo se inserta y cómo se usa`, () => {
      const comp = root.children[GUIDE_PAGE_KEYS.indexOf("components")];
      if (!comp) throw new Error("falta la página «components»");
      expect(comp.children.length, "subpáginas de componentes").toBeGreaterThan(0);
      for (const c of comp.children) expect(words(plain(c)), `«${c.title}»`).toBeGreaterThanOrEqual(90);
    });
  }
});

describe("guía específica: respaldo por destino, mapa de ajustes, recetas y personalización", () => {
  for (const lang of ["es", "en"] as const) {
    const root = buildGuidePlan(lang).root;
    const byKey = (k: (typeof GUIDE_PAGE_KEYS)[number]) => root.children[GUIDE_PAGE_KEYS.indexOf(k)]!;
    it(`${lang}: el respaldo tiene una subpágina por destino, para restaurar y para problemas`, () => {
      const backup = byKey("backup");
      expect(backup.children.length).toBeGreaterThanOrEqual(6);
      for (const c of backup.children) expect(words(plain(c)), `«${c.title}»`).toBeGreaterThanOrEqual(150);
      const mentions = backup.blocks.flatMap((b) => (Array.isArray(b.content) ? b.content : [])).filter((i) => i.type === "mention");
      for (const c of backup.children) expect(mentions.some((m) => m.type === "mention" && m.pageId === c.id), `sin enlace a «${c.title}»`).toBe(true);
    });
    it(`${lang}: hay mapa de ajustes, recetas de uso y personalización, cada uno extenso`, () => {
      for (const k of ["settingsmap", "recipes", "customize"] as const) {
        const pg = byKey(k);
        expect(words([pg, ...pg.children].map(plain).join(" ")), k).toBeGreaterThanOrEqual(260);
        expect(h2s(pg) + pg.children.length, k).toBeGreaterThanOrEqual(4);
      }
    });
  }
});
