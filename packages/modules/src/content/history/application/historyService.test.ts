// T-045, T-046 (spec 015, RF-12, RF-13, RF-15): cuándo se guarda una instantánea y cómo se restaura una versión.
import { describe, expect, it, vi } from "vitest";
import * as Y from "yjs";
import { FakeClock } from "@vnote/shared";
import { createNodeSqliteStore } from "../../db/application/testSupport/nodeSqliteStore";
import { migrate } from "../../db/domain/migrate";
import { migrations } from "../../db/domain/migrations";
import { SqliteSnapshotRepo } from "../domain/sqliteSnapshotRepo";
import type { SnapshotRepo } from "../ports/snapshotRepo";
import { HistoryService } from "./historyService";
import { toYjs } from "../../blocks/domain/toYjs";
import { fromYjs } from "../../blocks/domain/fromYjs";
import { blocksToPlainText } from "../../search/domain/plainText";
import { para } from "../../db/application/testSupport/builders";
import { PageService } from "../../pages/domain/pageService";

const MIN = 60_000;

async function setup() {
  const db = await createNodeSqliteStore(":memory:");
  await migrate(db, migrations);
  await db.exec("INSERT INTO pages(id, position, created_at, updated_at) VALUES ('p', 'a0', 0, 0)");
  const clock = new FakeClock(0);
  const repo = new SqliteSnapshotRepo(db, clock);
  return { clock, repo, history: new HistoryService(repo, clock) };
}

/** Documento real del editor (estructura BlockNote en el fragmento "doc") con un párrafo. */
const docWith = (text: string) => {
  const doc = new Y.Doc();
  toYjs([para(text)], doc.getXmlFragment("doc"));
  return doc;
};
const textOf = (doc: Y.Doc) => blocksToPlainText(fromYjs(doc.getXmlFragment("doc")));
const bytes = (doc: Y.Doc) => () => Y.encodeStateAsUpdate(doc);

describe("onPageSaved (T-045)", () => {
  it("el primer guardado crea una instantánea; antes de 10 minutos no se crea otra", async () => {
    const { clock, repo, history } = await setup();
    await history.onPageSaved("p", bytes(docWith("uno")));
    clock.advance(9 * MIN);
    await history.onPageSaved("p", bytes(docWith("dos")));
    expect(await repo.list("p")).toHaveLength(1);
  });

  it("a los 10 minutos con contenido distinto crea otra", async () => {
    const { clock, repo, history } = await setup();
    await history.onPageSaved("p", bytes(docWith("uno")));
    clock.advance(10 * MIN);
    await history.onPageSaved("p", bytes(docWith("dos")));
    expect(await repo.list("p")).toHaveLength(2);
  });

  it("no guarda si el contenido es idéntico al de la última instantánea", async () => {
    const { clock, repo, history } = await setup();
    const doc = docWith("igual");
    await history.onPageSaved("p", bytes(doc));
    clock.advance(30 * MIN);
    await history.onPageSaved("p", bytes(doc));
    expect(await repo.list("p")).toHaveLength(1);
  });

  it("no codifica el documento si no toca instantánea", async () => {
    const { history } = await setup();
    await history.onPageSaved("p", bytes(docWith("uno")));
    const read = vi.fn(() => new Uint8Array([1]));
    await history.onPageSaved("p", read);
    expect(read).not.toHaveBeenCalled();
  });

  it("poda a 50 instantáneas, descartando las más antiguas", async () => {
    const { clock, repo, history } = await setup();
    for (let i = 0; i < 52; i++) { await history.onPageSaved("p", bytes(docWith(`v${i}`))); clock.advance(10 * MIN); }
    const list = await repo.list("p");
    expect(list).toHaveLength(50);
    expect(list.at(-1)!.createdAt).toBe(2 * 10 * MIN);
  });

  it("un fallo del repositorio no se propaga: se informa y el guardado sigue", async () => {
    const broken: SnapshotRepo = { list: async () => { throw new Error("disco"); }, add: vi.fn(), get: vi.fn(), deleteOld: vi.fn() };
    const onError = vi.fn();
    await expect(new HistoryService(broken, new FakeClock(0), onError).onPageSaved("p", () => new Uint8Array())).resolves.toBeUndefined();
    expect(onError).toHaveBeenCalledTimes(1);
  });
});

describe("restore (T-046)", () => {
  it("guarda antes el estado actual y luego reemplaza el contenido por el de la versión", async () => {
    const { clock, repo, history } = await setup();
    await history.onPageSaved("p", bytes(docWith("viejo")));
    const [old] = await repo.list("p");
    clock.advance(MIN);
    const current = docWith("actual");
    const before = Y.encodeStateAsUpdate(current);
    const r = await history.restore("p", old!.id, current);
    expect(r.ok).toBe(true);
    expect(textOf(current)).toBe("viejo");
    // El estado previo quedó guardado como la instantánea más reciente.
    const list = await repo.list("p");
    expect(list).toHaveLength(2);
    const saved = new Y.Doc();
    Y.applyUpdate(saved, (await repo.get(list[0]!.id))!.content);
    expect(textOf(saved)).toBe("actual");
    // La actualización devuelta, aplicada al estado guardado de antes, da el mismo resultado (así se persiste).
    const replica = new Y.Doc();
    Y.applyUpdate(replica, before);
    Y.applyUpdate(replica, r.ok ? r.value : new Uint8Array());
    expect(textOf(replica)).toBe(textOf(current));
  });

  it("si no puede guardar el estado actual, no toca el documento", async () => {
    const { repo, history } = await setup();
    await history.onPageSaved("p", bytes(docWith("viejo")));
    const [old] = await repo.list("p");
    const failing: SnapshotRepo = { list: (id) => repo.list(id), get: (id) => repo.get(id), deleteOld: (id, n) => repo.deleteOld(id, n), add: async () => { throw new Error("disco lleno"); } };
    const current = docWith("actual");
    const r = await new HistoryService(failing, new FakeClock(0)).restore("p", old!.id, current);
    expect(r.ok === false && r.error.code).toBe("STORAGE");
    expect(textOf(current)).toBe("actual");
  });

  it("una versión inexistente o de otra página devuelve NOT_FOUND sin guardar nada", async () => {
    const { repo, history } = await setup();
    const r = await history.restore("p", "no-existe", docWith("actual"));
    expect(r.ok === false && r.error.code).toBe("NOT_FOUND");
    expect(await repo.list("p")).toEqual([]);
  });
});

describe("list y previewText (RF-14)", () => {
  it("lista de la más nueva a la más vieja y la vista previa es el texto de la versión", async () => {
    const { clock, history } = await setup();
    await history.onPageSaved("p", bytes(docWith("primera")));
    clock.advance(10 * MIN);
    await history.onPageSaved("p", bytes(docWith("segunda")));
    const list = await history.list("p");
    expect(list.map((s) => s.createdAt)).toEqual([10 * MIN, 0]);
    expect(await history.previewText("no-existe")).toBeNull();
    expect(await history.previewText(list[0]!.id)).toBe("segunda");
  });
});

describe("conexión con el guardado de páginas (T-047)", () => {
  const editUpdate = (text: string) => Y.encodeStateAsUpdate(docWith(text));

  it("PageService.saveUpdate deja una instantánea de la página", async () => {
    const db = await createNodeSqliteStore(":memory:");
    await migrate(db, migrations);
    const clock = new FakeClock(0);
    const svc = new PageService(db, clock);
    const page = await svc.create({ title: "Notas" });
    if (!page.ok) throw new Error("no se creó la página");
    expect((await svc.saveUpdate(page.value.id, editUpdate("hola"))).ok).toBe(true);
    const repo = new SqliteSnapshotRepo(db, clock);
    const [snap] = await repo.list(page.value.id);
    expect(await new HistoryService(repo, clock).previewText(snap!.id)).toBe("hola");
  });

  it("si el historial falla (sin la tabla), la página se guarda igual", async () => {
    const db = await createNodeSqliteStore(":memory:");
    await migrate(db, migrations.slice(0, 16));
    const svc = new PageService(db, new FakeClock(0));
    const page = await svc.create({ title: "Notas" });
    if (!page.ok) throw new Error("no se creó la página");
    expect((await svc.saveUpdate(page.value.id, editUpdate("hola"))).ok).toBe(true);
  });
});

describe("recordConflictVersion (T-112, RF-103)", () => {
  it("guarda inmediatamente sin esperar 10 minutos y persiste origen y fecha", async () => {
    const { clock, repo, history } = await setup();
    await history.onPageSaved("p", bytes(docWith("local")));
    clock.advance(5_000); // solo 5 s (< 10 min)

    const displaced = Y.encodeStateAsUpdate(docWith("versión de otro equipo"));
    const res = await history.recordConflictVersion("p", displaced, {
      sourceDeviceName: "Laptop Windows",
      sourceKind: "sync_merge",
      createdAt: 4_500,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.error.message);
    expect(res.value).toMatchObject({
      pageId: "p",
      createdAt: 4_500,
      sourceDeviceName: "Laptop Windows",
      sourceKind: "sync_merge",
    });

    const list = await repo.list("p");
    expect(list).toHaveLength(2);
    expect(await history.previewText(res.value!.id)).toBe("versión de otro equipo");
  });

  it("usa el reloj si no se pasa createdAt y evita duplicar solo si coinciden bytes y origen con la más reciente", async () => {
    const { clock, repo, history } = await setup();
    clock.set(10_000);
    const sameDoc = Y.encodeStateAsUpdate(docWith("texto"));

    const r1 = await history.recordConflictVersion("p", sameDoc, {
      sourceDeviceName: "PC Linux",
      sourceKind: "conflict_resolution",
    });
    expect(r1.ok && r1.value?.createdAt).toBe(10_000);

    // Mismos bytes y mismo origen -> omite duplicado
    clock.set(11_000);
    const dup = await history.recordConflictVersion("p", sameDoc, {
      sourceDeviceName: "PC Linux",
      sourceKind: "conflict_resolution",
    });
    expect(dup).toEqual({ ok: true, value: null });
    expect(await repo.list("p")).toHaveLength(1);

    // Mismos bytes pero distinto equipo -> sí guarda
    clock.set(12_000);
    const otherDevice = await history.recordConflictVersion("p", sameDoc, {
      sourceDeviceName: "Windows",
      sourceKind: "conflict_resolution",
    });
    expect(otherDevice.ok && otherDevice.value?.sourceDeviceName).toBe("Windows");
    expect(await repo.list("p")).toHaveLength(2);
  });

  it("una versión de conflicto puede restaurarse con restore()", async () => {
    const { clock, history } = await setup();
    clock.set(1_000);
    const lost = Y.encodeStateAsUpdate(docWith("contenido desplazado"));
    const saved = await history.recordConflictVersion("p", lost, {
      sourceDeviceName: "Windows Oficina",
      sourceKind: "sync_merge",
      createdAt: 900,
    });
    expect(saved.ok && saved.value).toBeTruthy();
    if (!saved.ok || !saved.value) throw new Error("sin snapshot");

    const current = docWith("contenido ganador");
    const restored = await history.restore("p", saved.value.id, current);
    expect(restored.ok).toBe(true);
    expect(textOf(current)).toBe("contenido desplazado");
  });
});
