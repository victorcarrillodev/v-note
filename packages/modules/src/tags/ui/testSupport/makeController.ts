// Utilidad de PRUEBA: puerto de la UI de etiquetas sobre una base en memoria, con lo mínimo para crear páginas.
import { FakeClock } from "@vnote/shared";
import { migrate, migrations, PageService, PagesRepo } from "@vnote/modules/content";
import { createNodeSqliteStore } from "@vnote/modules/content/testing/nodeSqliteStore";
import { TagService } from "../../application/tagService";
import type { TagsUiPort } from "../../ports/tagsUi";

export async function makeController() {
  const db = await createNodeSqliteStore(":memory:");
  await migrate(db, migrations);
  const clock = new FakeClock(1_000);
  const svc = new PageService(db, clock);
  const pages = new PagesRepo(db, clock);
  const controller = {
    tags: new TagService(db, clock),
    async getPage(id: string) { const r = await pages.get(id); return r.ok ? r.value : null; },
    createPage: (parentId: string | null, title: string) => svc.create({ parentId, title }),
  } satisfies TagsUiPort & { createPage: unknown };
  return { controller, db, clock };
}
