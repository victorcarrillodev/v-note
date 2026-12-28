// E2E de Sticky notes (navegador real): bienvenida, compositor rápido, modal, lienzo libre y conexión con páginas.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { ensureSpace, startWeb, type Web } from "./webHarness";

let web: Web;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
beforeAll(async () => { web = await startWeb(4202, 9362); }, 120000);
afterAll(() => web?.stop());

describe("Sticky notes y bienvenida (navegador real)", () => {
  it("abre Sticky notes, crea una nota desde la barra rápida, la edita en modal y alterna al lienzo libre", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await p.waitFor("!!document.querySelector('aside nav')", 20000);

    // 1. La barra lateral muestra «Sticky notes» (ya no «Post-its»)
    const hasStickyNav = await p.eval<boolean>(`
      [...document.querySelectorAll('aside button')].some(b => b.innerText.trim() === 'Sticky notes')
    `);
    expect(hasStickyNav).toBe(true);

    // 2. Abrir Sticky notes
    await p.eval(`
      [...document.querySelectorAll('aside button')].find(b => b.innerText.trim() === 'Sticky notes').click()
    `);
    await p.waitFor("!!document.querySelector('[data-testid=\"stickies-view\"]')", 15000);

    // 3. Abrir el compositor rápido estilo Google Keep y crear una sticky note
    await p.eval(`
      [...document.querySelectorAll('button')].find(b => b.innerText.includes('Escribe una sticky note')).click()
    `);
    await p.waitFor("!!document.querySelector('input[aria-label^=\"Título\"]')", 10000);
    await p.click('input[aria-label^="Título"]');
    await p.typeText("Plan de estudio");
    await p.click('textarea[aria-label^="Escribe una sticky note"]');
    await p.typeText("- [ ] Repasar algoritmos\n#examen");
    await p.eval(`
      [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Guardar').click()
    `);

    // 4. Verificar que aparece la tarjeta con su título y chip de etiqueta sin duplicación
    await p.waitFor("document.querySelectorAll('[data-testid^=\"sticky-card-\"]').length >= 1", 10000);
    const cardText = await p.eval<string>(`document.querySelector('[data-testid^="sticky-card-"]').innerText`);
    expect(cardText).toContain("Plan de estudio");
    expect(cardText).toContain("#examen");

    // 5. Hacer clic en la tarjeta abre el modal centrado
    await p.eval(`document.querySelector('[data-testid^="sticky-card-"] [role="button"]').click()`);
    await p.waitFor("!!document.querySelector('[role=\"dialog\"]')", 10000);
    await p.eval(`
      [...document.querySelectorAll('[role="dialog"] button')].find(b => b.innerText.trim() === 'Listo').click()
    `);
    await sleep(300);

    // 6. Alternar a Lienzo libre y verificar la barra flotante
    await p.eval(`
      [...document.querySelectorAll('[role="radio"]')].find(b => b.innerText.includes('Lienzo libre')).click()
    `);
    await p.waitFor("!!document.querySelector('[data-testid=\"sticky-canvas\"]')", 10000);
    const hasToolbar = await p.eval<boolean>(`!!document.querySelector('[data-canvas-toolbar]')`);
    expect(hasToolbar).toBe(true);

    // 7. Grupos (spec 018 §6): crear, colapsar, conservar al recargar y borrar.
    const clickToolbar = (label: string) =>
      p.eval(`[...document.querySelectorAll('[data-canvas-toolbar] button')].find(b => b.innerText.includes(${JSON.stringify(label)})).click()`);
    const groups = () => p.eval<number>(`document.querySelectorAll('[data-testid^="sticky-group-"]:not([data-testid^="sticky-group-count"]):not([data-testid^="sticky-group-resize"])').length`);
    const before = await groups();
    await clickToolbar("Nuevo grupo");
    await p.waitFor(`document.querySelectorAll('[data-testid^="sticky-group-count-"]').length === ${before + 1}`, 10000);

    // Colapsar: el cuerpo y el tirador desaparecen y el estado sobrevive a la recarga.
    await p.eval(`document.querySelector('button[aria-label="Colapsar grupo"]').click()`);
    await p.waitFor("!!document.querySelector('button[aria-label=\"Expandir grupo\"]')", 10000);
    expect(await p.eval<boolean>(`!document.querySelector('[data-testid^="sticky-group-resize-"]')`)).toBe(true);
    await sleep(500);
    await p.reload(); await ensureSpace(p);
    await p.waitFor("!!document.querySelector('aside nav')", 20000);
    await p.eval(`[...document.querySelectorAll('aside button')].find(b => b.innerText.trim() === 'Sticky notes').click()`);
    await p.waitFor("!!document.querySelector('[data-testid=\"stickies-view\"]')", 15000);
    await p.eval(`[...document.querySelectorAll('[role="radio"]')].find(b => b.innerText.includes('Lienzo libre')).click()`);
    await p.waitFor("!!document.querySelector('button[aria-label=\"Expandir grupo\"]')", 10000);

    // Borrar el grupo.
    await p.eval(`document.querySelector('button[aria-label="Quitar grupo"]').click()`);
    await p.waitFor(`document.querySelectorAll('[data-testid^="sticky-group-count-"]').length === ${before}`, 10000);
  }, 120000);
});
