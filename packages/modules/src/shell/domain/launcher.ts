// Lógica pura del lanzador minimalista (sin React, DOM ni plataforma).

export type RecentPageEntry = {
  id: string;
  title: string;
  icon: string | null;
  kind: "note" | "board" | "database";
  updatedAt: number;
};

export type LauncherPageNode = {
  page: RecentPageEntry & { deletedAt: number | null };
  children: readonly LauncherPageNode[];
};

export const LAUNCHER_SHORTCUT_IDS = [
  "palette.open",
  "search.open",
  "page.new",
  "capture.open",
] as const;

export type LauncherShortcutId = (typeof LAUNCHER_SHORTCUT_IDS)[number];

const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function selectRecentPages(
  nodes: readonly LauncherPageNode[],
  limit = 6,
): RecentPageEntry[] {
  if (limit <= 0) return [];
  const entries: RecentPageEntry[] = [];
  const visit = (list: readonly LauncherPageNode[]) => {
    for (const node of list) {
      if (node.page.deletedAt === null) {
        const { id, title, icon, kind, updatedAt } = node.page;
        entries.push({ id, title, icon, kind, updatedAt });
      }
      if (node.children.length > 0) visit(node.children);
    }
  };
  visit(nodes);
  entries.sort(
    (a, b) =>
      b.updatedAt - a.updatedAt ||
      compareText(a.title, b.title) ||
      compareText(a.id, b.id),
  );
  return entries.slice(0, limit);
}
