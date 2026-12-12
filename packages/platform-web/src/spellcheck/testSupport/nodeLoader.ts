import { readFile } from "node:fs/promises";
import type { DictionaryLoader } from "../dictionaryLoader";

// Solo para pruebas en Node: lee los mismos archivos que empaqueta la app.
export const nodeDictionaryLoader: DictionaryLoader = async (lang) => {
  const read = (ext: string) => readFile(new URL(`../dictionaries/${lang}.${ext}`, import.meta.url), "utf8");
  return { aff: await read("aff"), dic: await read("dic") };
};
