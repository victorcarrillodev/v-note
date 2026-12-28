import { describe, it, expect } from "vitest";
import { MemoryConfigStore, MemoryWorkspaceStorage } from "@vnote/modules/workspaces/testing";
import { FakeClock } from "@vnote/shared";
import { MemoryAssetStore, PageService, PagesRepo } from "@vnote/modules/content";
import type { AssetStore } from "@vnote/modules/content";
import { WorkspaceManager } from "@vnote/modules/workspaces";
import { AppBackupService } from "./appBackupService";
import { restoreAllFromBackup, splitUnifiedBackup } from "./restoreAll";

const enc = new TextEncoder();

describe("splitUnifiedBackup", () => {
  it("separa app/ y cada workspaces/<id>/ quitando el prefijo", () => {
    const files = new Map<string, Uint8Array>([
      ["app/workspaces.json", enc.encode(JSON.stringify({ version: 3, workspaces: [{ id: "a", name: "A", isCaptureDefault: true }] }))],
      ["app/preferences.json", enc.encode("{}")],
      ["workspaces/a/workspace.json", enc.encode("{}")],
      ["workspaces/a/pages/x.md", enc.encode("x")],
      ["backup-manifest.json", enc.encode("{}")],
    ]);
    const r = splitUnifiedBackup(files);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.workspaces.map((w) => w.meta.id)).toEqual(["a"]);
    expect([...r.value.workspaces[0]!.files.keys()].sort()).toEqual(["pages/x.md", "workspace.json"]);
    expect(r.value.preferences).toEqual({});
  });

  it("rechaza un respaldo sin app/workspaces.json", () => {
    const r = splitUnifiedBackup(new Map([["workspaces/a/workspace.json", enc.encode("{}")]]));
    expect(r.ok).toBe(false);
  });
});

const newEnv = () => {
  const clock = new FakeClock(Date.UTC(2026, 10, 27));
  const mgr = new WorkspaceManager(new MemoryConfigStore(), new MemoryWorkspaceStorage(), clock);
  const assets = new Map<string, AssetStore>();
  const assetsFor = (l: string): AssetStore => { if (!assets.has(l)) assets.set(l, new MemoryAssetStore()); return assets.get(l)!; };
  return { clock, mgr, assetsFor };
};

describe("splitUnifiedBackup con datos dañados", () => {
  it("rechaza un app/workspaces.json corrupto o sin lista, y tolera preferencias corruptas", () => {
    expect(splitUnifiedBackup(new Map([["app/workspaces.json", enc.encode("{no json")]])).ok).toBe(false);
    expect(splitUnifiedBackup(new Map([["app/workspaces.json", enc.encode("{\"version\":3}")]])).ok).toBe(false);
    const r = splitUnifiedBackup(new Map([
      ["app/workspaces.json", enc.encode(JSON.stringify({ version: 3, workspaces: [] }))],
      ["app/preferences.json", enc.encode("{roto")],
    ]));
    expect(r.ok && r.value.preferences).toEqual({});
  });
});

describe("restoreAllFromBackup", () => {
  it("restaura los espacios en otra PC con su id, nombre exacto (sin «(restaurado)»), color y páginas/subpáginas", async () => {
    const src = newEnv();
    const a = await src.mgr.create({ name: "Personal" });
    const b = await src.mgr.create({ name: "Estudio" });
    if (!a.ok || !b.ok) throw new Error("create");
    await src.mgr.setColor(b.value.id, "#ff5500");
    await src.mgr.setCaptureDefault(b.value.id);
    const openB = await src.mgr.open(b.value.id);
    if (!openB.ok) throw new Error("open");
    const svc = new PageService(openB.value.store, src.clock);
    const parent = await svc.create({ title: "Sistemas Operativos" });
    if (!parent.ok) throw new Error("page");
    await svc.create({ title: "Procesos e hilos", parentId: parent.value.id });

    const snap = await new AppBackupService({ workspaces: src.mgr, assetsFor: src.assetsFor, clock: src.clock }).buildSnapshot();

    const dst = newEnv();
    const r = await restoreAllFromBackup(dst.mgr, dst.assetsFor, snap.files);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.failed).toEqual([]);
    expect(r.value.restored.map((w) => w.name).sort()).toEqual(["Estudio", "Personal"]);
    const list = await dst.mgr.list();
    if (!list.ok) throw new Error("list");
    expect(list.value.map((w) => ({ id: w.id, name: w.name, color: w.color, isCaptureDefault: w.isCaptureDefault })).sort((x, y) => x.name.localeCompare(y.name))).toEqual([
      { id: b.value.id, name: "Estudio", color: "#ff5500", isCaptureDefault: true },
      { id: a.value.id, name: "Personal", color: undefined, isCaptureDefault: false },
    ]);
    const dstOpenB = await dst.mgr.open(b.value.id);
    if (!dstOpenB.ok) throw new Error("open dst");
    const tree = await new PagesRepo(dstOpenB.value.store, dst.clock).tree();
    expect(tree.map((n) => n.page.title)).toEqual(["Sistemas Operativos"]);
    expect(tree[0]!.children.map((n) => n.page.title)).toEqual(["Procesos e hilos"]);
  });

  it("es idempotente: restaurar varias veces sobre el mismo equipo actualiza in-place sin duplicar espacios ni emitir eco de escritura", async () => {
    const src = newEnv();
    const a = await src.mgr.create({ name: "Personal" });
    const b = await src.mgr.create({ name: "Estudio" });
    if (!a.ok || !b.ok) throw new Error("create");
    const openA = await src.mgr.open(a.value.id);
    if (!openA.ok) throw new Error("open");
    const svcSrc = new PageService(openA.value.store, src.clock);
    const p1 = await svcSrc.create({ title: "Versión 1" });
    if (!p1.ok) throw new Error("page");

    const backupSvc = new AppBackupService({ workspaces: src.mgr, assetsFor: src.assetsFor, clock: src.clock });
    const snap1 = await backupSvc.buildSnapshot();

    const dst = newEnv();
    const writes: string[] = [];
    dst.mgr.onWrite((id) => writes.push(id));
    await restoreAllFromBackup(dst.mgr, dst.assetsFor, snap1.files);

    // Modificamos en origen y volvemos a restaurar 2 veces más sobre dst
    await svcSrc.rename(p1.value.id, "Versión 2");
    await svcSrc.create({ title: "Subpágina nueva", parentId: p1.value.id });
    await src.mgr.rename(a.value.id, "Personal Actualizado");
    backupSvc.invalidateWorkspace();
    const snap2 = await backupSvc.buildSnapshot();

    writes.length = 0;
    const r2 = await restoreAllFromBackup(dst.mgr, dst.assetsFor, snap2.files);
    const r3 = await restoreAllFromBackup(dst.mgr, dst.assetsFor, snap2.files);
    expect(r2.ok && r3.ok).toBe(true);
    expect(writes).toEqual([]); // restaurar no dispara onWrite

    const list = await dst.mgr.list();
    if (!list.ok) throw new Error("list");
    expect(list.value).toHaveLength(2);
    expect(list.value.map((w) => w.name).sort()).toEqual(["Estudio", "Personal Actualizado"]);
    const dstOpenA = await dst.mgr.open(a.value.id);
    if (!dstOpenA.ok) throw new Error("open dst");
    const tree = await new PagesRepo(dstOpenA.value.store, dst.clock).tree();
    expect(tree.map((n) => n.page.title)).toEqual(["Versión 2"]);
    expect(tree[0]!.children.map((n) => n.page.title)).toEqual(["Subpágina nueva"]);
  });

  it("absorbe un espacio local vacío con el mismo nombre, pero conserva un espacio local distinto que sí tenga páginas propias", async () => {
    const src = newEnv();
    const a = await src.mgr.create({ name: "Personal" });
    const b = await src.mgr.create({ name: "Estudio" });
    if (!a.ok || !b.ok) throw new Error("create");
    const openSrcA = await src.mgr.open(a.value.id);
    const openSrcB = await src.mgr.open(b.value.id);
    if (!openSrcA.ok || !openSrcB.ok) throw new Error("open");
    await new PageService(openSrcA.value.store, src.clock).create({ title: "Nota remota Personal" });
    await new PageService(openSrcB.value.store, src.clock).create({ title: "Nota remota Estudio" });
    const snap = await new AppBackupService({ workspaces: src.mgr, assetsFor: src.assetsFor, clock: src.clock }).buildSnapshot();

    const dst = newEnv();
    // "Personal" local está vacío (como espacio recién creado antes de vincular Drive): debe ser absorbido por el de Drive
    await dst.mgr.create({ name: "Personal" });
    // "Estudio" local tiene distinto id y SÍ tiene una página local: no debe borrarse (Art. 5 Constitución)
    const localB = await dst.mgr.create({ name: "Estudio" });
    if (!localB.ok) throw new Error("localB");
    const openLocalB = await dst.mgr.open(localB.value.id);
    if (!openLocalB.ok) throw new Error("openLocalB");
    await new PageService(openLocalB.value.store, dst.clock).create({ title: "Apunte local previo" });

    const r = await restoreAllFromBackup(dst.mgr, dst.assetsFor, snap.files);
    expect(r.ok).toBe(true);
    const list = await dst.mgr.list();
    if (!list.ok) throw new Error("list");
    // Solo 1 "Personal" (con el id remoto), y los 2 "Estudio" sin "(restaurado)"
    expect(list.value.filter((w) => w.name === "Personal").map((w) => w.id)).toEqual([a.value.id]);
    expect(list.value.filter((w) => w.name === "Estudio")).toHaveLength(2);
    expect(list.value.some((w) => w.name.includes("(restaurado)"))).toBe(false);
  });

  it("si un espacio falla, los demás se restauran sin leyenda «(restaurado)» y el fallo se informa sin dejar un espacio a medias", async () => {
    const src = newEnv();
    const a = await src.mgr.create({ name: "Bueno" });
    const b = await src.mgr.create({ name: "Dañado" });
    if (!a.ok || !b.ok) throw new Error("create");
    const snap = await new AppBackupService({ workspaces: src.mgr, assetsFor: src.assetsFor, clock: src.clock }).buildSnapshot();
    snap.files.set(`workspaces/${b.value.id}/workspace.json`, enc.encode("{roto"));

    const dst = newEnv();
    const r = await restoreAllFromBackup(dst.mgr, dst.assetsFor, snap.files);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.restored.map((w) => w.name)).toEqual(["Bueno"]);
    expect(r.value.failed.map((f) => f.name)).toEqual(["Dañado"]);
    const list = await dst.mgr.list();
    expect(list.ok && list.value.map((w) => w.name)).toEqual(["Bueno"]);
  });
});
