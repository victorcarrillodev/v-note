import type { PageKind, RecentPage, SearchHit } from "@vnote/modules/content";
import type { TagsUiPort } from "@vnote/modules/tags";

/** Lo que la paleta de comandos necesita del espacio de trabajo; el controlador del espacio la cumple. */
export type PaletteUiPort = TagsUiPort & {
  recent(limit?: number): Promise<RecentPage[]>;
  search(o: { query: string; kind?: PageKind; withinDays?: number; includeTrashed?: boolean; tagIds?: string[] }): Promise<SearchHit[]>;
  ancestorsOf(pageId: string): Promise<{ title: string }[]>;
};
