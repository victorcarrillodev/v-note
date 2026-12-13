import { chartDataSourceContract } from "../ports/chartDataSource.contract";
import { fakeChartSource, fakeRows } from "./testSupport/fakes";

chartDataSourceContract(async () => {
  const f = fakeChartSource();
  return { source: f.source, databaseId: "d1", mutate: async () => { f.state.rows = [...fakeRows()]; f.notify(); } };
});
