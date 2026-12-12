import type { Language } from "@vnote/modules/spellcheck";

// Entrega el texto (UTF-8) de un diccionario Hunspell. Cada entorno aporta el suyo.
export type DictionaryLoader = (lang: Language) => Promise<{ aff: string; dic: string }>;
