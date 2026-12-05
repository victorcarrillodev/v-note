// Utilidad de PRUEBA: renderiza con i18n a partir de los diccionarios que aporta quien la llama (cada módulo prueba su UI con sus propios textos).
import type { ReactElement } from "react";
import { render, type RenderResult } from "@testing-library/react";
import i18next, { type i18n as I18n } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { appEn } from "../i18n/app/en";
import { appEsMX } from "../i18n/app/es-MX";

export interface TestDictionaries { readonly "es-MX": object; readonly en?: object }

export async function renderWithDictionaries(ui: ReactElement, dictionaries: TestDictionaries, lng = "es-MX"): Promise<RenderResult & { i18n: I18n }> {
  const i18n = i18next.createInstance();
  await i18n.use(initReactI18next).init({
    resources: structuredClone({ "es-MX": { translation: { ...appEsMX, ...dictionaries["es-MX"] } }, en: { translation: { ...appEn, ...(dictionaries.en ?? dictionaries["es-MX"]) } } }),
    lng, fallbackLng: "es-MX", interpolation: { escapeValue: false }, returnNull: false,
  });
  return { i18n, ...render(<I18nextProvider i18n={i18n}>{ui}</I18nextProvider>) };
}
