import type { ChartDataSource } from "@vnote/modules/charts";
import { onDatabaseChanged } from "../../databases/ui/databaseChanges";
import type { WorkspaceController } from "../../session/ui/controller";

/** Adaptador del puerto de datos de las gráficas sobre las bases del espacio (D-9). */
export const createChartSource = (c: Pick<WorkspaceController, "listDatabases" | "chartData">): ChartDataSource => ({
  list: () => c.listDatabases(),
  load: (id) => c.chartData(id),
  subscribe: onDatabaseChanged,
});
