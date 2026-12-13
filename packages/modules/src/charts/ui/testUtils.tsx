import type { ReactElement } from "react";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { chartsEsMX } from "../i18n/es-MX";
import { chartsEn } from "../i18n/en";
import { ChartsProvider, type ChartsServices } from "./ChartsContext";

/** Utilidad de PRUEBA: renderiza con los textos de gráficas y servicios opcionales. */
export const renderCharts = (ui: ReactElement, services: ChartsServices = {}, lng?: string): ReturnType<typeof renderWithDictionaries> =>
  renderWithDictionaries(<ChartsProvider value={services}>{ui}</ChartsProvider>, { "es-MX": chartsEsMX, en: chartsEn }, lng);
