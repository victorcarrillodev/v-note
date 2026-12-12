import type { Language } from "@vnote/modules/spellcheck";
import type { DictionaryLoader } from "./dictionaryLoader";
export declare const DICTIONARY_URLS: Record<Language, {
    aff: string;
    dic: string;
}>;
export declare function webDictionaryLoader(fetchFn?: typeof fetch): DictionaryLoader;
