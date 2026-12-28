// E2E de Spec 018 §6 (navegador real): grupos de sticky notes (soltar, mover, redimensionar, sacar, colapsar, agrupar selección, cuadrícula) y colores (paletas, estilo Lleno/Con panel, Míos y filtro).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { ensureSpace, startWeb, type Web } from "./webHarness";
import type { Page } from "./cdp";

let web: Web;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
beforeAll(async () => { web = await startWeb(4365, 9565); }, 180000);
afterAll(() => web?.stop());

type Box = { left: number; top: number; right: number; bottom: number; width: number; height: number };

async function openStickies(p: Page) {
  await p.waitFor("!!document.querySelector('aside nav')", 20000);
  await p.eval(`[...document.querySelectorAll('aside button')].find(b => b.innerText.trim() === 'Sticky notes').click()`);
  await p.waitFor("!!document.querySelector('[data-testid=\"stickies-view\"]')", 15000);
}

async function createNote(p: Page, title: string, body: string) {
  const before = await p.eval<number>(`document.querySelectorAll('[data-testid^="sticky-card-"]').length`);
  await p.eval(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('Escribe una sticky note')).click()`);
  await p.waitFor("!!document.querySelector('input[aria-label^=\"Título\"]')", 10000);
  await p.click('input[aria-label^="Título"]');
  await p.typeText(title);
  await p.click('textarea[aria-label^="Escribe una sticky note"]');
  await p.typeText(body);
  await p.eval(`[...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Guardar').click()`);
  await p.waitFor(`document.querySelectorAll('[data-testid^="sticky-card-"]').length === ${before + 1}`, 10000);
  await sleep(200);
}

async function switchView(p: Page, mode: "Lienzo libre" | "Cuadrícula") {
  await p.eval(`[...document.querySelectorAll('[role="radio"]')].find(b => b.innerText.includes(${JSON.stringify(mode)})).click()`);
  if (mode === "Lienzo libre") {
    await p.waitFor("!!document.querySelector('[data-testid=\"sticky-canvas\"]')", 10000);
  } else {
    await p.waitFor("!document.querySelector('[data-testid=\"sticky-canvas\"]')", 10000);
  }
  await sleep(250);
}

async function findNoteIdByTitle(p: Page, title: string): Promise<string> {
  const id = await p.eval<string | null>(`(() => {
    const card = [...document.querySelectorAll('[data-testid^="sticky-card-"]')].find(el => el.innerText.includes(${JSON.stringify(title)}));
    return card ? card.getAttribute('data-testid').replace('sticky-card-', '') : null;
  })()`);
  if (!id) throw new Error(`No se encontró nota con título "${title}"`);
  return id;
}

async function boxOf(p: Page, selector: string): Promise<Box> {
  return p.eval<Box>(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) throw new Error('Selector no encontrado: ' + ${JSON.stringify(selector)});
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  })()`);
}

async function dragStepByStep(
  p: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
  onMidDrag?: () => Promise<void>,
) {
  await p.mouse("mouseMoved", from.x, from.y);
  await p.mouse("mousePressed", from.x, from.y);
  for (let i = 1; i <= 14; i++) {
    await p.mouse("mouseMoved", from.x + ((to.x - from.x) * i) / 14, from.y + ((to.y - from.y) * i) / 14);
    await sleep(25);
  }
  if (onMidDrag) await onMidDrag();
  await p.mouse("mouseReleased", to.x, to.y);
  await sleep(450);
}

describe("Spec 018 §6 — Sticky notes: grupos y colores (navegador real)", () => {
  it("cubre grupos completos (RF-72..RF-83) y colores con paletas, estilos y filtro (RF-85..RF-91)", async () => {
    const p = await web.open();
    await ensureSpace(p);
    await openStickies(p);

    // 1. Cambiar a Lienzo libre, crear un grupo vacío, renombrarlo a "Algoritmos" y colocarlo a la derecha.
    await switchView(p, "Lienzo libre");
    await p.eval(`[...document.querySelectorAll('[data-canvas-toolbar] button')].find(b => b.innerText.includes('Nuevo grupo')).click()`);
    await p.waitFor("document.querySelectorAll('section[data-testid^=\"sticky-group-\"]').length === 1", 10000);
    await sleep(250);

    const groupId = await p.eval<string>(`
      document.querySelector('section[data-testid^="sticky-group-"]').getAttribute('data-testid').replace('sticky-group-', '')
    `);

    await p.eval(`(() => {
      const i = document.querySelector('section[data-testid="sticky-group-${groupId}"] input[aria-label="Grupo"]');
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(i, 'Algoritmos');
      i.dispatchEvent(new Event('input', { bubbles: true }));
    })()`);
    await sleep(300);

    const grpHandle0 = await p.center(`section[data-testid="sticky-group-${groupId}"] header .vn-grab`);
    await dragStepByStep(p, grpHandle0, { x: grpHandle0.x + 416, y: grpHandle0.y + 16 });

    // 2. Crear 4 notas en la esquina izquierda para cubrir arrastre a grupo, agrupación por selección y «Sin grupo».
    await createNote(p, "Nota Alfa", "Contenido alfa");
    await createNote(p, "Nota Beta", "Contenido beta");
    await createNote(p, "Nota Gamma", "Contenido gamma");
    await createNote(p, "Nota Libre", "Queda sin grupo");

    const alfaId = await findNoteIdByTitle(p, "Nota Alfa");
    const betaId = await findNoteIdByTitle(p, "Nota Beta");
    const gammaId = await findNoteIdByTitle(p, "Nota Gamma");

    // RF-72 + RF-76: Arrastrar "Nota Alfa" dentro del grupo "Algoritmos", verificando el indicador de soltar.
    const alfaHandle0 = await p.center(`[data-testid="sticky-card-${alfaId}"] .vn-grab`);
    const grpBoxBeforeDrop = await boxOf(p, `section[data-testid="sticky-group-${groupId}"]`);
    let sawDropHint = false;
    await dragStepByStep(
      p,
      alfaHandle0,
      { x: grpBoxBeforeDrop.left + 80, y: grpBoxBeforeDrop.top + 80 },
      async () => {
        sawDropHint = await p.eval<boolean>(`document.body.innerText.includes('Soltar para agregar a Algoritmos')`);
      },
    );
    expect(sawDropHint).toBe(true);

    // Confirmar contador = 1 y posición contenida en el grupo (RF-72, RF-74).
    await p.waitFor(`document.querySelector('[data-testid="sticky-group-count-${groupId}"]')?.innerText.trim() === '1'`, 10000);
    const grpAfterDrop = await boxOf(p, `section[data-testid="sticky-group-${groupId}"]`);
    const alfaAfterDrop = await boxOf(p, `[data-testid="canvas-note-${alfaId}"]`);
    expect(alfaAfterDrop.left).toBeGreaterThanOrEqual(grpAfterDrop.left - 1);
    expect(alfaAfterDrop.top).toBeGreaterThanOrEqual(grpAfterDrop.top + 36);
    expect(alfaAfterDrop.right).toBeLessThanOrEqual(grpAfterDrop.right + 2);
    expect(alfaAfterDrop.bottom).toBeLessThanOrEqual(grpAfterDrop.bottom + 2);

    // RF-73: Mover el grupo (+96, +64) y verificar que "Nota Alfa" se mueve con él conservando su offset relativo.
    const grpHandle1 = await p.center(`section[data-testid="sticky-group-${groupId}"] header .vn-grab`);
    await dragStepByStep(p, grpHandle1, { x: grpHandle1.x + 96, y: grpHandle1.y + 64 });
    const grpAfterMove = await boxOf(p, `section[data-testid="sticky-group-${groupId}"]`);
    const alfaAfterMove = await boxOf(p, `[data-testid="canvas-note-${alfaId}"]`);
    const groupDx = grpAfterMove.left - grpAfterDrop.left;
    const groupDy = grpAfterMove.top - grpAfterDrop.top;
    const noteDx = alfaAfterMove.left - alfaAfterDrop.left;
    const noteDy = alfaAfterMove.top - alfaAfterDrop.top;
    expect(groupDx).toBeGreaterThan(60);
    expect(groupDy).toBeGreaterThan(30);
    expect(Math.abs(noteDx - groupDx)).toBeLessThanOrEqual(4);
    expect(Math.abs(noteDy - groupDy)).toBeLessThanOrEqual(4);

    // RF-74: Redimensionar el grupo con el tirador inferior derecho (+96, +80).
    const resizeCenter = await p.center(`[data-testid="sticky-group-resize-${groupId}"]`);
    await dragStepByStep(p, resizeCenter, { x: resizeCenter.x + 96, y: resizeCenter.y + 80 });
    const grpAfterResize = await boxOf(p, `section[data-testid="sticky-group-${groupId}"]`);
    expect(grpAfterResize.width).toBeGreaterThan(grpAfterMove.width + 60);
    expect(grpAfterResize.height).toBeGreaterThan(grpAfterMove.height + 50);

    // RF-75: Sacar "Nota Alfa" arrastrándola fuera del grupo (hacia la izquierda del lienzo, fuera del rectángulo del grupo).
    const canvasBox = await boxOf(p, `[data-testid="sticky-canvas"]`);
    const alfaHandleOut = await p.center(`[data-testid="sticky-card-${alfaId}"] .vn-grab`);
    await dragStepByStep(p, alfaHandleOut, { x: canvasBox.left + 40, y: canvasBox.top + 320 });
    await p.waitFor(`document.querySelector('[data-testid="sticky-group-count-${groupId}"]')?.innerText.trim() === '0'`, 10000);

    // RF-75 + RF-84: Agregar "Nota Alfa" al grupo y quitarla usando el menú accesible de la tarjeta, luego volver a agregarla.
    await p.click(`[data-testid="sticky-card-${alfaId}"] button[aria-label="Acciones de sticky note"]`);
    await p.waitFor("[...document.querySelectorAll('[role=\"menuitem\"]')].some(m => m.innerText.includes('Algoritmos'))", 10000);
    await p.eval(`[...document.querySelectorAll('[role="menuitem"]')].find(m => m.innerText.includes('Algoritmos')).click()`);
    await p.waitFor(`document.querySelector('[data-testid="sticky-group-count-${groupId}"]')?.innerText.trim() === '1'`, 10000);
    await sleep(350); // espera la transición suave (--motion-base) de entrada al grupo

    await p.click(`[data-testid="sticky-card-${alfaId}"] button[aria-label="Acciones de sticky note"]`);
    await p.waitFor("[...document.querySelectorAll('[role=\"menuitem\"]')].some(m => m.innerText.includes('Quitar del grupo'))", 10000);
    await p.eval(`[...document.querySelectorAll('[role="menuitem"]')].find(m => m.innerText.includes('Quitar del grupo')).click()`);
    await p.waitFor(`document.querySelector('[data-testid="sticky-group-count-${groupId}"]')?.innerText.trim() === '0'`, 10000);
    await sleep(350);

    // Reagregar "Nota Alfa" al grupo "Algoritmos" para probar colapso y vista cuadrícula.
    await p.click(`[data-testid="sticky-card-${alfaId}"] button[aria-label="Acciones de sticky note"]`);
    await p.waitFor("[...document.querySelectorAll('[role=\"menuitem\"]')].some(m => m.innerText.includes('Algoritmos'))", 10000);
    await p.eval(`[...document.querySelectorAll('[role="menuitem"]')].find(m => m.innerText.includes('Algoritmos')).click()`);
    await p.waitFor(`document.querySelector('[data-testid="sticky-group-count-${groupId}"]')?.innerText.trim() === '1'`, 10000);
    await sleep(350);

    // RF-77: Colapsar el grupo, comprobar que oculta sus notas y tirador, y recargar para confirmar persistencia de collapsed.
    await p.eval(`document.querySelector('section[data-testid="sticky-group-${groupId}"] button[aria-label="Colapsar grupo"]').click()`);
    await p.waitFor(`document.querySelector('section[data-testid="sticky-group-${groupId}"]')?.getAttribute('data-collapsed') === 'true'`, 10000);
    expect(await p.eval<boolean>(`!document.querySelector('[data-testid="canvas-note-${alfaId}"]')`)).toBe(true);
    expect(await p.eval<boolean>(`!document.querySelector('[data-testid="sticky-group-resize-${groupId}"]')`)).toBe(true);

    await sleep(400);
    await p.reload();
    await ensureSpace(p);
    await openStickies(p);
    await p.waitFor(`!!document.querySelector('section[data-testid="sticky-group-${groupId}"]')`, 15000);
    expect(await p.eval<string>(`document.querySelector('section[data-testid="sticky-group-${groupId}"]')?.getAttribute('data-collapsed')`)).toBe("true");
    expect(await p.eval<string>(`document.querySelector('[data-testid="sticky-group-count-${groupId}"]')?.innerText.trim()`)).toBe("1");
    expect(await p.eval<boolean>(`!document.querySelector('[data-testid="canvas-note-${alfaId}"]')`)).toBe(true);

    // Expandir el grupo nuevamente.
    await p.eval(`document.querySelector('section[data-testid="sticky-group-${groupId}"] button[aria-label="Expandir grupo"]').click()`);
    await p.waitFor(`document.querySelector('section[data-testid="sticky-group-${groupId}"]')?.getAttribute('data-collapsed') === 'false'`, 10000);
    await p.waitFor(`!!document.querySelector('[data-testid="canvas-note-${alfaId}"]')`, 10000);

    // RF-80: Seleccionar "Nota Beta" y "Nota Gamma" y pulsar «Agrupar selección (2)».
    await p.eval(`document.querySelector('[data-testid="sticky-card-${betaId}"] button[aria-label="Seleccionar sticky note"]').click()`);
    await p.eval(`document.querySelector('[data-testid="sticky-card-${gammaId}"] button[aria-label="Seleccionar sticky note"]').click()`);
    await p.waitFor(`[...document.querySelectorAll('[data-canvas-toolbar] button')].some(b => b.innerText.includes('Agrupar selección (2)'))`, 10000);
    await p.eval(`[...document.querySelectorAll('[data-canvas-toolbar] button')].find(b => b.innerText.includes('Agrupar selección (2)')).click()`);
    await p.waitFor("document.querySelectorAll('section[data-testid^=\"sticky-group-\"]').length === 2", 10000);
    await sleep(300);

    const selectionGroupId = await p.eval<string>(`(() => {
      const el = [...document.querySelectorAll('section[data-testid^="sticky-group-"]')].find(s => s.getAttribute('data-testid') !== 'sticky-group-${groupId}');
      return el.getAttribute('data-testid').replace('sticky-group-', '');
    })()`);
    expect(await p.eval<string>(`document.querySelector('[data-testid="sticky-group-count-${selectionGroupId}"]')?.innerText.trim()`)).toBe("2");

    // RF-83: Cambiar a vista Cuadrícula y verificar secciones por grupo y «Sin grupo».
    await switchView(p, "Cuadrícula");
    await p.waitFor(`!!document.querySelector('[data-testid="grid-group-${groupId}"]')`, 10000);
    await p.waitFor(`!!document.querySelector('[data-testid="grid-group-${selectionGroupId}"]')`, 10000);
    await p.waitFor(`!!document.querySelector('section[aria-label="Sin grupo"]')`, 10000);

    expect(await p.eval<string>(`document.querySelector('[data-testid="grid-group-${groupId}"]').innerText`)).toContain("Algoritmos");
    expect(await p.eval<string>(`document.querySelector('[data-testid="grid-group-${groupId}"]').innerText`)).toContain("Nota Alfa");
    expect(await p.eval<string>(`document.querySelector('[data-testid="grid-group-${selectionGroupId}"]').innerText`)).toContain("Nota Beta");
    expect(await p.eval<string>(`document.querySelector('[data-testid="grid-group-${selectionGroupId}"]').innerText`)).toContain("Nota Gamma");
    expect(await p.eval<string>(`document.querySelector('section[aria-label="Sin grupo"]').innerText`)).toContain("Nota Libre");

    // RF-85..RF-91: Abrir el selector de color de "Nota Alfa", comprobar pestañas e interruptor «Lleno / Con panel», aplicar color y estilo, y comprobar filtro por colores en uso.
    await p.click(`[data-testid="sticky-card-${alfaId}"] button[aria-label="Color"]`);
    await p.waitFor("!!document.querySelector('[data-accent-tab=\"vivid\"]')", 10000);

    const tabsPresent = await p.eval<boolean>(`
      !!document.querySelector('[data-accent-tab="vivid"]') &&
      !!document.querySelector('[data-accent-tab="pastel"]') &&
      !!document.querySelector('[data-accent-tab="gradient"]') &&
      !!document.querySelector('[data-accent-tab="mine"]')
    `);
    expect(tabsPresent).toBe(true);

    const styleSwitchPresent = await p.eval<boolean>(`(() => {
      const rg = document.querySelector('[role="radiogroup"][aria-label="Estilo de color"]');
      return !!rg && rg.innerText.includes('Lleno') && rg.innerText.includes('Con panel');
    })()`);
    expect(styleSwitchPresent).toBe(true);

    // Cambiar a estilo «Con panel» y elegir un color de la pestaña «Degradados».
    await p.eval(`[...document.querySelectorAll('[role="radiogroup"][aria-label="Estilo de color"] [role="radio"]')].find(r => r.innerText.includes('Con panel')).click()`);
    await sleep(200);
    await p.eval(`document.querySelector('[data-accent-tab="gradient"]').click()`);
    await p.waitFor("document.querySelectorAll('[role=\"radiogroup\"][aria-label=\"Degradados\"] [role=\"radio\"]').length === 66", 10000);
    const chosenGradient = await p.eval<string>(`(() => {
      const first = document.querySelector('[role="radiogroup"][aria-label="Degradados"] [role="radio"]');
      const val = first.getAttribute('data-accent');
      first.click();
      return val;
    })()`);
    await p.key("Escape", "Escape", 27);
    await sleep(300);

    // Confirmar que "Nota Alfa" conserva el color degradado y estilo "panel".
    expect(await p.eval<string>(`document.querySelector('[data-testid="sticky-card-${alfaId}"]')?.getAttribute('data-sticky-color')`)).toBe(chosenGradient);
    expect(await p.eval<string>(`document.querySelector('[data-testid="sticky-card-${alfaId}"]')?.getAttribute('data-sticky-style')`)).toBe("panel");

    // RF-87 (navegador real en tema oscuro): botones/íconos sobre nota amarilla «Lleno», nota «Con panel» y botón «Cerrar» de StickyComposer mantienen texto oscuro legible y no heredan --c-text/--c-text-muted claros del tema oscuro.
    const darkContrast = await p.eval<{
      prevTheme: string | null;
      yellowEditColor: string;
      panelEditColor: string;
      composerCloseColor: string;
    }>(`(() => {
      const root = document.documentElement;
      const prevTheme = root.getAttribute('data-theme');
      root.setAttribute('data-theme', 'dark');
      const yellowEdit = document.querySelector('[data-testid="sticky-card-${betaId}"] button[aria-label="Editar"]');
      const panelEdit = document.querySelector('[data-testid="sticky-card-${alfaId}"] button[aria-label="Editar"]');
      const yellowEditColor = getComputedStyle(yellowEdit).color;
      const panelEditColor = getComputedStyle(panelEdit).color;
      return { prevTheme, yellowEditColor, panelEditColor, composerCloseColor: '' };
    })()`);
    // Desplegar StickyComposer en tema oscuro para comprobar el botón fantasma «Cerrar»
    await p.eval(`[...document.querySelectorAll('button')].find(b => b.innerText.includes('Escribe una sticky note')).click()`);
    await p.waitFor("[...document.querySelectorAll('button')].some(b => b.innerText.trim() === 'Cerrar')", 10000);
    const composerCloseColor = await p.eval<string>(`(() => {
      const btn = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Cerrar');
      const c = getComputedStyle(btn).color;
      btn.click();
      return c;
    })()`);
    // Restaurar tema original
    await p.eval(`(() => {
      const prev = ${JSON.stringify(darkContrast.prevTheme)};
      if (prev === null) document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', prev);
    })()`);
    const luminanceOfRgb = (rgb: string) => {
      const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (!m) return 1;
      const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])].map((v) => {
        const n = v / 255;
        return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    // Sobre amarillo claro y panel claro (#faf9f7), el texto/ícono en tema oscuro debe ser oscuro (luminancia < 0.12), nunca el gris/blanco claro del tema oscuro (> 0.35).
    expect(luminanceOfRgb(darkContrast.yellowEditColor)).toBeLessThan(0.12);
    expect(luminanceOfRgb(darkContrast.panelEditColor)).toBeLessThan(0.12);
    expect(luminanceOfRgb(composerCloseColor)).toBeLessThan(0.12);

    // RF-91: El filtro por color de la vista debe ofrecer «Todos los colores» + exactamente los 2 colores en uso (el degradado y el amarillo inicial).
    const filterButtonsCount = await p.eval<number>(`document.querySelectorAll('[role="group"][aria-label="Color"] button').length`);
    expect(filterButtonsCount).toBe(3); // «Todos los colores» + 2 colores en uso

    // Filtrar por el degradado aplicado: solo debe quedar visible "Nota Alfa".
    await p.eval(`[...document.querySelectorAll('[role="group"][aria-label="Color"] button')].find(b => b.getAttribute('aria-label')?.startsWith('Degradado')).click()`);
    await p.waitFor("document.querySelectorAll('[data-testid^=\"sticky-card-\"]').length === 1", 10000);
    expect(await p.eval<boolean>(`!!document.querySelector('[data-testid="sticky-card-${alfaId}"]')`)).toBe(true);

    // Volver a «Todos los colores»: vuelven las 4 notas.
    await p.eval(`document.querySelector('[role="group"][aria-label="Color"] button[aria-label="Todos los colores"]').click()`);
    await p.waitFor("document.querySelectorAll('[data-testid^=\"sticky-card-\"]').length === 4", 10000);

    // RF-79: Volver a Lienzo libre y borrar el grupo de la selección comprobando que sus 2 notas quedan liberadas en el lienzo.
    await switchView(p, "Lienzo libre");
    await p.eval(`document.querySelector('section[data-testid="sticky-group-${selectionGroupId}"] button[aria-label="Quitar grupo"]').click()`);
    await p.waitFor("document.querySelectorAll('section[data-testid^=\"sticky-group-\"]').length === 1", 10000);
    expect(await p.eval<boolean>(`!!document.querySelector('[data-testid="sticky-card-${betaId}"]')`)).toBe(true);
    expect(await p.eval<boolean>(`!!document.querySelector('[data-testid="sticky-card-${gammaId}"]')`)).toBe(true);

    expect(p.errors).toEqual([]);
  }, 180000);
});
