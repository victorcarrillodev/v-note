// Utilidad de PRUEBA: renderiza la UI de espacios de trabajo con sus textos más los extra que aporte la prueba (de los módulos que la UI usa).
import type { ReactElement } from "react";
import { renderWithDictionaries, type TestDictionaries } from "@vnote/shared/testing";
import { workspacesEsMX } from "../../i18n/es-MX";
import { workspacesEn } from "../../i18n/en";

export const renderWithI18n = (ui: ReactElement, lng?: string, extra?: Partial<TestDictionaries>): ReturnType<typeof renderWithDictionaries> =>
  renderWithDictionaries(ui, { "es-MX": { ...workspacesEsMX, ...extra?.["es-MX"] }, en: { ...workspacesEn, ...extra?.en } }, lng);
