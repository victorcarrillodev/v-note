// Utilidad de PRUEBA: renderiza la UI del módulo con sus textos más los extra que aporte la prueba.
import type { ReactElement } from "react";
import { renderWithDictionaries, type TestDictionaries } from "@vnote/shared/testing";
import { importEsMX } from "../../i18n/es-MX";
import { importEn } from "../../i18n/en";

export const renderWithI18n = (ui: ReactElement, lng?: string, extra?: Partial<TestDictionaries>): ReturnType<typeof renderWithDictionaries> =>
  renderWithDictionaries(ui, { "es-MX": { ...importEsMX, ...extra?.["es-MX"] }, en: { ...importEn, ...extra?.en } }, lng);
