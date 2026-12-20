// Worker del corrector: carga los diccionarios y Harper (WASM) sin bloquear la interfaz.
import { createHarperGrammarEngine, createNspellEngine, serveSpellEngine, webDictionaryLoader } from "@vnote/platform-web";

serveSpellEngine(createNspellEngine(webDictionaryLoader()), self as never, createHarperGrammarEngine());
