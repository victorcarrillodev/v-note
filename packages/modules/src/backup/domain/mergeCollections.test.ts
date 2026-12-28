import { describe, it, expect } from "vitest";
import { stableJson } from "@vnote/shared";
import { validateAssetNotes, type AssetNoteRow } from "./assetNotes";
import type { RemindersFile } from "./databases";
import {
  mergeAssetNotesJson,
  mergeRemindersJson,
  mergeStickiesJson,
  mergeTagsJson,
} from "./mergeCollections";
import { validateStickies, type StickiesBackup, type StickyBoardBackup, type StickyGroupBackup, type StickyNoteBackup } from "./stickies";
import { validateTags, type TagsFile } from "./tags";

const enc = new TextEncoder();
const dec = new TextDecoder();
const toBytes = (v: unknown) => enc.encode(stableJson(v));
const fromBytes = <T,>(b: Uint8Array) => JSON.parse(dec.decode(b)) as T;

const board = (id: string, overrides: Partial<StickyBoardBackup> = {}): StickyBoardBackup => ({
  id,
  name: `Tablero ${id}`,
  view_mode: "canvas",
  sort_order: 0,
  created_at: 1000,
  updated_at: 1000,
  ...overrides,
});

const group = (id: string, board_id: string, overrides: Partial<StickyGroupBackup> = {}): StickyGroupBackup => ({
  id,
  board_id,
  title: `Grupo ${id}`,
  color: "#5f8efc",
  x: 10,
  y: 10,
  width: 300,
  height: 240,
  collapsed: 0,
  ...overrides,
});

const note = (id: string, board_id: string, overrides: Partial<StickyNoteBackup> = {}): StickyNoteBackup => ({
  id,
  board_id,
  group_id: null,
  title: `Nota ${id}`,
  body: "Base",
  color: "#fcf75f",
  color_style: "fill",
  tags_json: "[]",
  pinned: 0,
  archived: 0,
  trashed_at: null,
  sort_order: 0,
  x: 20,
  y: 20,
  width: 220,
  height: 180,
  reminder_at: null,
  created_at: 1000,
  updated_at: 1000,
  ...overrides,
});

describe("mergeStickiesJson (T-110, RF-102, RF-111)", () => {
  it("combina boards, groups, notes y links en 3 vías, respetando edición gana a borrado y conmutatividad", () => {
    const base = {
      boards: [board("b1")],
      groups: [group("g1", "b1"), group("g-del", "b1")],
      notes: [
        note("n1", "b1", { group_id: "g1", body: "Inicial", x: 10, updated_at: 1000 }),
        note("n-del", "b1", { body: "Sin tocar", updated_at: 1000 }),
        note("n-edit-vs-del", "b1", { body: "Original", updated_at: 1000 }),
        note("n-orphan-grp", "b1", { group_id: "g-del", body: "En grupo borrado", updated_at: 1000 }),
      ],
      links: [{ noteId: "n1", pageId: "p1" }, { noteId: "n1", pageId: "p-old" }],
    };

    const a = {
      boards: [board("b1", { name: "Tablero A", updated_at: 2000 }), board("b-a", { sort_order: 1, updated_at: 2000 })],
      groups: [group("g1", "b1", { x: 80 }), group("g-a", "b1")],
      notes: [
        // A mueve n1 (x=99); borra n-del y n-edit-vs-del; añade n-a; borra grupo g-del
        note("n1", "b1", { group_id: "g1", body: "Inicial", x: 99, updated_at: 2000 }),
        note("n-orphan-grp", "b1", { group_id: null, body: "En grupo borrado", updated_at: 2000 }),
        note("n-a", "b-a", { body: "De A", updated_at: 2000 }),
      ],
      links: [{ noteId: "n1", pageId: "p1" }, { noteId: "n-a", pageId: "p2" }],
    };

    const b = {
      boards: [board("b1")],
      groups: [group("g1", "b1", { title: "Grupo B" }), group("g-del", "b1")],
      notes: [
        // B edita el cuerpo de n1 y de n-edit-vs-del; añade n-b
        note("n1", "b1", { group_id: "g1", body: "Cuerpo B", x: 10, updated_at: 2500 }),
        note("n-del", "b1", { body: "Sin tocar", updated_at: 1000 }),
        note("n-edit-vs-del", "b1", { body: "Editada en B", updated_at: 2500 }),
        note("n-orphan-grp", "b1", { group_id: "g-del", body: "En grupo borrado", updated_at: 1000 }),
        note("n-b", "b1", { body: "De B", updated_at: 2500 }),
      ],
      links: [{ noteId: "n1", pageId: "p1" }, { noteId: "n1", pageId: "p-old" }, { noteId: "n-b", pageId: "p3" }],
    };

    const ab = mergeStickiesJson(toBytes(base), toBytes(a), toBytes(b), 2000, 2500);
    const ba = mergeStickiesJson(toBytes(base), toBytes(b), toBytes(a), 2500, 2000);
    expect(dec.decode(ab)).toBe(dec.decode(ba));

    const merged = fromBytes<StickiesBackup & { links: { noteId: string; pageId: string }[] }>(ab);
    expect(validateStickies(merged).ok).toBe(true);
    expect(merged.boards.map((x) => x.id)).toEqual(["b1", "b-a"]);
    expect(merged.boards.find((x) => x.id === "b1")?.name).toBe("Tablero A");
    expect(merged.groups.map((x) => x.id)).toEqual(["g-a", "g1"]);
    // g1 combinó x=80 de A y title="Grupo B" de B
    expect(merged.groups.find((x) => x.id === "g1")).toMatchObject({ x: 80, title: "Grupo B" });
    // n1 combinó x=99 de A y body="Cuerpo B" de B
    expect(merged.notes.find((x) => x.id === "n1")).toMatchObject({ x: 99, body: "Cuerpo B", updated_at: 2500 });
    // n-del fue borrada limpiamente; n-edit-vs-del sobrevivió (edición gana a borrado)
    expect(merged.notes.map((x) => x.id).sort()).toEqual(["n-a", "n-b", "n-edit-vs-del", "n-orphan-grp", "n1"]);
    expect(merged.notes.find((x) => x.id === "n-edit-vs-del")?.body).toBe("Editada en B");
    expect(merged.notes.find((x) => x.id === "n-orphan-grp")?.group_id).toBeNull();
    // links: p-old borrado por A, p2 y p3 añadidos por A y B
    expect(merged.links).toEqual([
      { noteId: "n-a", pageId: "p2" },
      { noteId: "n-b", pageId: "p3" },
      { noteId: "n1", pageId: "p1" },
    ]);
  });

  it("sin base conserva todas las notas de ambos lados, gana la nota más reciente y es conmutativa", () => {
    const a: StickiesBackup = {
      boards: [board("b1")],
      groups: [],
      notes: [
        note("shared", "b1", { body: "Vieja A", updated_at: 1500 }),
        note("only-a", "b1", { body: "A", updated_at: 1500 }),
      ],
    };
    const b: StickiesBackup = {
      boards: [board("b1")],
      groups: [],
      notes: [
        note("shared", "b1", { body: "Nueva B", updated_at: 3000 }),
        note("only-b", "b1", { body: "B", updated_at: 3000 }),
      ],
    };

    const ab = mergeStickiesJson(undefined, toBytes(a), toBytes(b), 1500, 3000);
    const ba = mergeStickiesJson(undefined, toBytes(b), toBytes(a), 3000, 1500);
    expect(dec.decode(ab)).toBe(dec.decode(ba));

    const merged = fromBytes<StickiesBackup>(ab);
    expect("links" in merged).toBe(false);
    expect(validateStickies(merged).ok).toBe(true);
    expect(merged.notes.map((n) => n.id)).toEqual(["only-a", "only-b", "shared"]);
    expect(merged.notes.find((n) => n.id === "shared")?.body).toBe("Nueva B");
  });

  it("empate exacto de updated_at en una misma nota desempata deterministamente (A+B === B+A)", () => {
    const a: StickiesBackup = {
      boards: [board("b1")],
      groups: [],
      notes: [note("n1", "b1", { body: "Alfa", updated_at: 2000 })],
    };
    const b: StickiesBackup = {
      boards: [board("b1")],
      groups: [],
      notes: [note("n1", "b1", { body: "Zeta", updated_at: 2000 })],
    };

    const ab = mergeStickiesJson(undefined, toBytes(a), toBytes(b), 2000, 2000);
    const ba = mergeStickiesJson(undefined, toBytes(b), toBytes(a), 2000, 2000);
    expect(dec.decode(ab)).toBe(dec.decode(ba));
  });
});

describe("mergeTagsJson (T-110, RF-102, RF-111)", () => {
  it("fusiona tags y asignaciones a 3 vías, deduplica nombres repetidos creados en ambos lados y es conmutativa", () => {
    const base: TagsFile = {
      tags: [
        { id: "t1", name: "Redes", color: "blue", createdAt: 1000 },
        { id: "t-del", name: "Vieja", color: "gray", createdAt: 1000 },
      ],
      assignments: [
        { pageId: "p1", tagId: "t1" },
        { pageId: "p1", tagId: "t-del" },
      ],
    };
    const a: TagsFile = {
      tags: [
        { id: "t1", name: "Redes", color: "green", createdAt: 1000 },
        { id: "t-dup-a", name: "Urgente", color: "red", createdAt: 2000 },
      ],
      assignments: [
        { pageId: "p1", tagId: "t1" },
        { pageId: "p2", tagId: "t-dup-a" },
      ],
    };
    const b: TagsFile = {
      tags: [
        { id: "t1", name: "Redes", color: "blue", createdAt: 1000 },
        { id: "t-del", name: "Vieja", color: "gray", createdAt: 1000 },
        { id: "t-dup-b", name: "urgente", color: "orange", createdAt: 2500 },
      ],
      assignments: [
        { pageId: "p1", tagId: "t1" },
        { pageId: "p1", tagId: "t-del" },
        { pageId: "p3", tagId: "t-dup-b" },
      ],
    };

    const ab = mergeTagsJson(toBytes(base), toBytes(a), toBytes(b));
    const ba = mergeTagsJson(toBytes(base), toBytes(b), toBytes(a));
    expect(dec.decode(ab)).toBe(dec.decode(ba));

    const merged = fromBytes<TagsFile>(ab);
    expect(validateTags(merged, new Set(["p1", "p2", "p3"])).ok).toBe(true);
    expect(merged.tags.map((t) => t.id)).toEqual(["t1", "t-dup-a"]);
    expect(merged.tags.find((t) => t.id === "t1")?.color).toBe("green");
    // p3 se remapeó del duplicado t-dup-b al ganador t-dup-a; t-del fue borrada limpiamente
    expect(merged.assignments).toEqual([
      { pageId: "p1", tagId: "t1" },
      { pageId: "p2", tagId: "t-dup-a" },
      { pageId: "p3", tagId: "t-dup-a" },
    ]);
  });

  it("sin base hace unión de tags y asignaciones de forma conmutativa", () => {
    const a: TagsFile = {
      tags: [{ id: "t1", name: "Uno", color: "blue", createdAt: 100 }],
      assignments: [{ pageId: "p1", tagId: "t1" }],
    };
    const b: TagsFile = {
      tags: [{ id: "t2", name: "Dos", color: "green", createdAt: 200 }],
      assignments: [{ pageId: "p2", tagId: "t2" }],
    };

    const ab = mergeTagsJson(undefined, toBytes(a), toBytes(b));
    const ba = mergeTagsJson(undefined, toBytes(b), toBytes(a));
    expect(dec.decode(ab)).toBe(dec.decode(ba));

    const merged = fromBytes<TagsFile>(ab);
    expect(merged.tags.map((t) => t.id).sort()).toEqual(["t1", "t2"]);
    expect(merged.assignments).toHaveLength(2);
  });
});

describe("mergeRemindersJson (T-110, RF-102, RF-111)", () => {
  it("fusiona tasks y states por id a 3 vías, edición gana a borrado y es conmutativa", () => {
    const base: RemindersFile = {
      tasks: [
        { id: "tk1", source: "checkbox", pageId: "p1", blockId: "b1", databaseId: null, title: "Leer", due: "2026-04-01", remindAt: null, recurrence: null, done: false },
        { id: "tk-del", source: "checkbox", pageId: "p1", blockId: "b2", databaseId: null, title: "Borrar", due: null, remindAt: null, recurrence: null, done: false },
        { id: "tk-edit-del", source: "checkbox", pageId: "p1", blockId: "b3", databaseId: null, title: "Base", due: null, remindAt: null, recurrence: null, done: false },
      ],
      states: [{ taskId: "tk1", occurrence: "2026-04-01T09:00", state: "fired", snoozedUntil: null }],
    };
    const a: RemindersFile = {
      tasks: [
        { id: "tk1", source: "checkbox", pageId: "p1", blockId: "b1", databaseId: null, title: "Leer cap 3", due: "2026-04-01", remindAt: null, recurrence: null, done: false },
        { id: "tk-a", source: "checkbox", pageId: "p1", blockId: "b4", databaseId: null, title: "Nueva A", due: null, remindAt: null, recurrence: null, done: false },
      ],
      states: [{ taskId: "tk1", occurrence: "2026-04-01T09:00", state: "dismissed", snoozedUntil: null }],
    };
    const b: RemindersFile = {
      tasks: [
        { id: "tk1", source: "checkbox", pageId: "p1", blockId: "b1", databaseId: null, title: "Leer", due: "2026-04-01", remindAt: null, recurrence: null, done: true },
        { id: "tk-del", source: "checkbox", pageId: "p1", blockId: "b2", databaseId: null, title: "Borrar", due: null, remindAt: null, recurrence: null, done: false },
        { id: "tk-edit-del", source: "checkbox", pageId: "p1", blockId: "b3", databaseId: null, title: "Editada B", due: null, remindAt: null, recurrence: null, done: false },
      ],
      states: [{ taskId: "tk1", occurrence: "2026-04-01T09:00", state: "fired", snoozedUntil: null }],
    };

    const ab = mergeRemindersJson(toBytes(base), toBytes(a), toBytes(b));
    const ba = mergeRemindersJson(toBytes(base), toBytes(b), toBytes(a));
    expect(dec.decode(ab)).toBe(dec.decode(ba));

    const merged = fromBytes<RemindersFile>(ab);
    expect(merged.tasks.map((t) => t.id)).toEqual(["tk-a", "tk-edit-del", "tk1"]);
    expect(merged.tasks.find((t) => t.id === "tk1")).toMatchObject({ title: "Leer cap 3", done: true });
    expect(merged.tasks.find((t) => t.id === "tk-edit-del")?.title).toBe("Editada B");
    expect(merged.states[0]?.state).toBe("dismissed");
  });

  it("sin base une tareas y estados de ambos lados de forma conmutativa", () => {
    const a: RemindersFile = {
      tasks: [{ id: "tk1", source: "checkbox", pageId: "p1", blockId: "b1", databaseId: null, title: "A", due: null, remindAt: null, recurrence: null, done: false }],
      states: [],
    };
    const b: RemindersFile = {
      tasks: [{ id: "tk2", source: "checkbox", pageId: "p1", blockId: "b2", databaseId: null, title: "B", due: null, remindAt: null, recurrence: null, done: true }],
      states: [{ taskId: "tk2", occurrence: "2026-04-01", state: "fired", snoozedUntil: null }],
    };

    const ab = mergeRemindersJson(undefined, toBytes(a), toBytes(b));
    const ba = mergeRemindersJson(undefined, toBytes(b), toBytes(a));
    expect(dec.decode(ab)).toBe(dec.decode(ba));
    expect(fromBytes<RemindersFile>(ab).tasks.map((t) => t.id)).toEqual(["tk1", "tk2"]);
  });
});

describe("mergeAssetNotesJson (T-110, RF-102, RF-111)", () => {
  const HASH = "a".repeat(64);
  const noteRow = (id: string, overrides: Partial<AssetNoteRow> = {}): AssetNoteRow => ({
    id,
    hash: HASH,
    page: 1,
    x: 0.1,
    y: 0.1,
    w: 0.2,
    h: 0.2,
    text: "Base",
    createdAt: 1000,
    ...overrides,
  });

  it("fusiona notas de adjuntos a 3 vías (añadir, editar, borrar vs editar) y es conmutativa", () => {
    const base = { notes: [noteRow("n1"), noteRow("n-del"), noteRow("n-edit-del")] };
    const a = { notes: [noteRow("n1", { text: "Edit A" }), noteRow("n-a", { page: 2, text: "Nueva A" })] };
    const b = {
      notes: [
        noteRow("n1", { x: 0.5 }),
        noteRow("n-del"),
        noteRow("n-edit-del", { text: "Salvada B" }),
      ],
    };

    const ab = mergeAssetNotesJson(toBytes(base), toBytes(a), toBytes(b));
    const ba = mergeAssetNotesJson(toBytes(base), toBytes(b), toBytes(a));
    expect(dec.decode(ab)).toBe(dec.decode(ba));

    const merged = fromBytes<{ notes: AssetNoteRow[] }>(ab);
    expect(validateAssetNotes(merged).ok).toBe(true);
    expect(merged.notes.map((n) => n.id)).toEqual(["n-edit-del", "n1", "n-a"]);
    expect(merged.notes.find((n) => n.id === "n1")).toMatchObject({ text: "Edit A", x: 0.5 });
    expect(merged.notes.find((n) => n.id === "n-edit-del")?.text).toBe("Salvada B");
  });

  it("sin base conserva todas las notas y desempata deterministamente", () => {
    const a = { notes: [noteRow("n1", { text: "Alfa" }), noteRow("n-a", { text: "Solo A" })] };
    const b = { notes: [noteRow("n1", { text: "Zeta" }), noteRow("n-b", { text: "Solo B" })] };

    const ab = mergeAssetNotesJson(undefined, toBytes(a), toBytes(b));
    const ba = mergeAssetNotesJson(undefined, toBytes(b), toBytes(a));
    expect(dec.decode(ab)).toBe(dec.decode(ba));
    expect(fromBytes<{ notes: AssetNoteRow[] }>(ab).notes.map((n) => n.id)).toEqual(["n-a", "n-b", "n1"]);
  });
});
