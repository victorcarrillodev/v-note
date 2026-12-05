// Utilidad de PRUEBA: renderiza la UI de respaldo con los textos del propio módulo.
import type { ReactElement } from "react";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { backupEsMX } from "../../i18n/es-MX";
import { backupEn } from "../../i18n/en";

export const renderWithI18n = (ui: ReactElement, lng?: string): ReturnType<typeof renderWithDictionaries> => renderWithDictionaries(ui, { "es-MX": backupEsMX, en: backupEn }, lng);
