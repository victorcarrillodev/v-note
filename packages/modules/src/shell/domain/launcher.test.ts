// Pruebas unitarias de dominio para el lanzador minimalista (RF-4, RF-5, RF-7).
import { describe, it, expect } from "vitest";
import type { Page, PageKind, PageNode } from "@vnote/modules/content";
import { selectRecentPages, LAUNCHER_SHORTCUT_IDS } from "./launcher";

function makePage(overrides: Partial<Page> & Pick<Page, "id" | "title" | "updatedAt">): Page {
  return {
    parentId: null,
    position: "a0",
    icon: null,
    cover: null,
    kind: "note",
    favorite: false,
    style: {},
    description: null,
    locked: false,
    coverCredit: null,
    createdAt: 1_000,
    deletedAt: null,
    deletedRootId: null,
    ...overrides,
  };
}

function makeNode(
  overrides: Partial<Page> & Pick<Page, "id" | "title" | "updatedAt">,
  children: PageNode[] = [],
): PageNode {
  return { page: makePage(overrides), children };
}

describe("selectRecentPages", () => {
  it("devuelve [] si el árbol está vacío", () => {
    expect(selectRecentPages([])).toEqual([]);
  });

  it("aplana árboles anidados y excluye páginas con deletedAt !== null", () => {
    const tree: PageNode[] = [
      makeNode({ id: "root-1", title: "Raíz activa", updatedAt: 100 }, [
        makeNode({ id: "child-1", title: "Hija activa", updatedAt: 300 }, [
          makeNode({ id: "grand-1", title: "Nieta activa", updatedAt: 500 }),
          makeNode({ id: "grand-del", title: "Nieta eliminada", updatedAt: 900, deletedAt: 950 }),
        ]),
        makeNode({ id: "child-del", title: "Hija eliminada", updatedAt: 800, deletedAt: 850 }),
      ]),
      makeNode({ id: "root-del", title: "Raíz eliminada", updatedAt: 1_000, deletedAt: 1_050 }),
    ];

    const recent = selectRecentPages(tree);
    expect(recent.map((p) => p.id)).toEqual(["grand-1", "child-1", "root-1"]);
  });

  it("ordena por updatedAt descendente con desempate determinista (título ascendente, luego id)", () => {
    const tree: PageNode[] = [
      makeNode({ id: "p-b", title: "Notas", updatedAt: 500 }),
      makeNode({ id: "p-a", title: "Notas", updatedAt: 500 }),
      makeNode({ id: "p-c", title: "Apuntes", updatedAt: 500 }),
      makeNode({ id: "p-old", title: "AAA Antigua", updatedAt: 100 }),
      makeNode({ id: "p-new", title: "ZZZ Reciente", updatedAt: 900 }),
    ];

    const forward = selectRecentPages(tree);
    const reversed = selectRecentPages([...tree].reverse());

    expect(forward.map((p) => p.id)).toEqual(["p-new", "p-c", "p-a", "p-b", "p-old"]);
    expect(reversed.map((p) => p.id)).toEqual(forward.map((p) => p.id));
  });

  it("limita a 6 elementos por defecto y respeta un limit personalizado", () => {
    const tree: PageNode[] = Array.from({ length: 9 }, (_, i) =>
      makeNode({ id: `p-${i + 1}`, title: `Página ${i + 1}`, updatedAt: (i + 1) * 100 }),
    );

    const defaults = selectRecentPages(tree);
    expect(defaults).toHaveLength(6);
    expect(defaults.map((p) => p.id)).toEqual(["p-9", "p-8", "p-7", "p-6", "p-5", "p-4"]);

    const custom = selectRecentPages(tree, 3);
    expect(custom).toHaveLength(3);
    expect(custom.map((p) => p.id)).toEqual(["p-9", "p-8", "p-7"]);

    expect(selectRecentPages(tree, 0)).toEqual([]);
  });

  it("preserva id, title, icon, kind y updatedAt, incluyendo rutas estilo Windows, acentos y emoji", () => {
    const kinds: Array<{ id: string; title: string; icon: string | null; kind: PageKind; updatedAt: number }> = [
      { id: "win-note", title: "C:\\Apuntes\\notas.md", icon: "📝", kind: "note", updatedAt: 300 },
      { id: "board-1", title: "Álgebra y cálculo 🚀", icon: "📋", kind: "board", updatedAt: 200 },
      { id: "db-1", title: "Materias 2026 — Semestre 1", icon: null, kind: "database", updatedAt: 100 },
    ];

    const tree: PageNode[] = kinds.map((item) => makeNode(item));
    const recent = selectRecentPages(tree);

    expect(recent).toHaveLength(3);
    expect(recent[0]).toMatchObject({
      id: "win-note",
      title: "C:\\Apuntes\\notas.md",
      icon: "📝",
      kind: "note",
      updatedAt: 300,
    });
    expect(recent[1]).toMatchObject({
      id: "board-1",
      title: "Álgebra y cálculo 🚀",
      icon: "📋",
      kind: "board",
      updatedAt: 200,
    });
    expect(recent[2]).toMatchObject({
      id: "db-1",
      title: "Materias 2026 — Semestre 1",
      icon: null,
      kind: "database",
      updatedAt: 100,
    });
  });
});

describe("LAUNCHER_SHORTCUT_IDS", () => {
  it("contiene exactamente los 4 atajos clave del lanzador", () => {
    expect(LAUNCHER_SHORTCUT_IDS).toEqual(["palette.open", "search.open", "page.new", "capture.open"]);
  });
});
