import { CodeRunner } from "./codeRunner";
import { ComposedRunner } from "./composedRunner";

/** Ejecutor de código de la aplicación: un Worker del intérprete, creado a demanda. `null` si el entorno no admite Workers. */
export function createBrowserRunner(): ComposedRunner | null {
  if (typeof Worker === "undefined") return null;
  return new ComposedRunner(new CodeRunner(() => new Worker(new URL("./runner.worker.ts", import.meta.url), { type: "module" }) as never));
}
