import { createContext, useContext } from "react";
import type { RunCallOptions } from "./codeRunner";
import type { RunResult, RunnableLanguage } from "./types";

/** Lo que el bloque de código necesita para ejecutar. Cada ejecución se detiene con la señal que entrega (`opts.signal`). */
export type RunnerApi = {
  run(lang: RunnableLanguage, code: string, opts?: RunCallOptions): Promise<RunResult>;
  /** ¿Puede ejecutar este lenguaje? Sin este método solo se admiten JavaScript y Python. */
  supports?(lang: string): boolean;
};
const Ctx = createContext<RunnerApi | null>(null);
export const RunnerProvider = Ctx.Provider;
/** Sin proveedor (p. ej. fuera de la aplicación) no hay ejecución y el bloque funciona solo como editor. */
export const useRunner = (): RunnerApi | null => useContext(Ctx);

/** Lenguaje del bloque → lenguaje ejecutable (o `null` si el ejecutor no lo admite). Sin ejecutor solo cuentan JavaScript y Python. */
export function runnableLanguage(language: string, runner?: RunnerApi | null): RunnableLanguage | null {
  if (runner?.supports) return runner.supports(language) ? (language as RunnableLanguage) : null;
  return language === "javascript" ? "javascript" : language === "python" ? "python" : null;
}
