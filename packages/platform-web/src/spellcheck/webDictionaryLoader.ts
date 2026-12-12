import type { Language } from "@vnote/modules/spellcheck";
import type { DictionaryLoader } from "./dictionaryLoader";
import enGBaff from "./dictionaries/en-GB.aff?url";
import enGBdic from "./dictionaries/en-GB.dic?url";
import enUSaff from "./dictionaries/en-US.aff?url";
import enUSdic from "./dictionaries/en-US.dic?url";
import esESaff from "./dictionaries/es-ES.aff?url";
import esESdic from "./dictionaries/es-ES.dic?url";
import esMXaff from "./dictionaries/es-MX.aff?url";
import esMXdic from "./dictionaries/es-MX.dic?url";

export const DICTIONARY_URLS: Record<Language, { aff: string; dic: string }> = {
  "en-GB": { aff: enGBaff, dic: enGBdic },
  "en-US": { aff: enUSaff, dic: enUSdic },
  "es-ES": { aff: esESaff, dic: esESdic },
  "es-MX": { aff: esMXaff, dic: esMXdic },
};

// Los diccionarios son assets de la app (S5): se bajan del propio origen, nunca de un servicio externo.
export function webDictionaryLoader(fetchFn: typeof fetch = fetch): DictionaryLoader {
  const text = async (lang: Language, url: string) => {
    const res = await fetchFn(url);
    if (!res.ok) throw new Error(`No se pudo cargar el diccionario ${lang} (${res.status})`);
    return res.text();
  };
  return async (lang) => {
    const { aff, dic } = DICTIONARY_URLS[lang];
    const [a, d] = await Promise.all([text(lang, aff), text(lang, dic)]);
    return { aff: a, dic: d };
  };
}
