import type { Language } from "@vnote/modules/spellcheck";
export type DictionaryLoader = (lang: Language) => Promise<{
    aff: string;
    dic: string;
}>;
