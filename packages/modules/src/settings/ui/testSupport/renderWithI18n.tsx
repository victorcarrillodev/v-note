// Utilidad de PRUEBA: renderiza la UI de ajustes con sus textos más los extra que aporte la prueba.
import type { ReactElement } from "react";
import { renderWithDictionaries, type TestDictionaries } from "@vnote/shared/testing";
import { settingsEsMX } from "../../i18n/es-MX";
import { settingsEn } from "../../i18n/en";

export const renderWithI18n = (ui: ReactElement, lng?: string, extra?: Partial<TestDictionaries>): ReturnType<typeof renderWithDictionaries> =>
  renderWithDictionaries(ui, { "es-MX": { ...settingsEsMX, ...extra?.["es-MX"] }, en: { ...settingsEn, ...extra?.en } }, lng);
