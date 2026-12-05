// Utilidad de PRUEBA: controlador real del núcleo sobre una base en memoria.
import { FakeClock } from "@vnote/shared";
import { migrate, migrations } from "@vnote/modules/content";
import { createNodeSqliteStore } from "@vnote/modules/content/testing/nodeSqliteStore";
import { WorkspaceController } from "../src/workspace/controller";

export async function makeController() {
  const db = await createNodeSqliteStore(":memory:");
  await migrate(db, migrations);
  const clock = new FakeClock(1_000);
  const controller = new WorkspaceController(db, clock);
  await controller.refresh();
  return { controller, db, clock };
}
