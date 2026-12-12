// Worker del corrector: carga los diccionarios y responde a las revisiones sin bloquear la interfaz.
import { createNspellEngine, serveSpellEngine, webDictionaryLoader } from "@vnote/platform-web";

serveSpellEngine(createNspellEngine(webDictionaryLoader()), self as never);
