// Utilidad de PRUEBA: renderiza la UI del módulo con sus textos más los extra que aporte la prueba.
import type { ReactElement } from "react";
import { renderWithDictionaries, type TestDictionaries } from "@vnote/shared/testing";
import { planningEsMX } from "../../i18n/es-MX";
import { planningEn } from "../../i18n/en";

export const renderWithI18n = (ui: ReactElement, lng?: string, extra?: Partial<TestDictionaries>): ReturnType<typeof renderWithDictionaries> =>
  renderWithDictionaries(ui, { "es-MX": { ...planningEsMX, ...extra?.["es-MX"] }, en: { ...planningEn, ...extra?.en } }, lng);
