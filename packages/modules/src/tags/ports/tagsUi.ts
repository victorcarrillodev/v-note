import type { Result } from "@vnote/shared";
import type { Tag, TagWithUses } from "../domain/tag";

/** Catálogo de etiquetas y su asignación a páginas, tal como lo necesita la UI. */
export interface TagsClient {
  list(): Promise<TagWithUses[]>;
  create(input: { name: string; color: string }): Promise<Result<Tag>>;
  rename(id: string, name: string): Promise<Result<Tag>>;
  recolor(id: string, color: string): Promise<Result<Tag>>;
  remove(id: string): Promise<Result<void>>;
  assign(pageId: string, tagId: string): Promise<Result<void>>;
  unassign(pageId: string, tagId: string): Promise<Result<void>>;
  forPage(pageId: string): Promise<Tag[]>;
  pagesWith(tagId: string): Promise<string[]>;
}

/** Lo que la UI de etiquetas necesita del espacio de trabajo; lo provee quien la monta (el controlador del espacio la cumple). */
export type TagsUiPort = {
  readonly tags: TagsClient;
  /** Título de una página para listar los usos de una etiqueta. */
  getPage(id: string): Promise<{ title: string } | null>;
};
