// Utilidad de PRUEBA: renderiza la UI de etiquetas con los textos del propio módulo.
import type { ReactElement } from "react";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { tagsEsMX } from "../../i18n/es-MX";
import { tagsEn } from "../../i18n/en";
import { pagesEn, pagesEsMX } from "@vnote/modules/content";

export const renderWithI18n = (ui: ReactElement, lng?: string): ReturnType<typeof renderWithDictionaries> => renderWithDictionaries(ui, { "es-MX": { ...tagsEsMX, ...pagesEsMX }, en: { ...tagsEn, ...pagesEn } }, lng);
