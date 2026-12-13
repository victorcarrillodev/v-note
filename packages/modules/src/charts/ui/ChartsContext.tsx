import { createContext, useContext, type ReactNode } from "react";
import type { ComputeDataset } from "../application/chartWorker";
import type { ChartDataSource, FileSaver } from "../ports/chartDataSource";

export type ChartsServices = {
  /** Bases de datos del espacio; sin él, el enlace a BD no aparece y funcionan los datos propios (D-10). */
  source?: ChartDataSource;
  /** Cálculo en worker para tablas grandes (RF-9.4); sin él se calcula en el hilo actual. */
  compute?: ComputeDataset;
  /** Guardado de archivos; sin él se usa una descarga del navegador. */
  saver?: FileSaver;
};
const Ctx = createContext<ChartsServices>({});
export const ChartsProvider = ({ value, children }: { value: ChartsServices; children: ReactNode }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>;
export const useCharts = (): ChartsServices => useContext(Ctx);
