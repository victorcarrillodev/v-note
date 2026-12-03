import { runPreview, PREVIEW_LANGUAGES, type PreviewLanguage } from "./previewRunner";
import type { RunCallOptions } from "./codeRunner";
import type { RunnerApi } from "./RunnerContext";
import type { RunResult, RunnableLanguage } from "./types";

const isPreview = (lang: string): lang is PreviewLanguage => (PREVIEW_LANGUAGES as readonly string[]).includes(lang);

/** Ejecutor único del bloque: los programas (JavaScript, TypeScript, Python, SQL) van al Worker aislado; los lenguajes de datos y marcado se validan y muestran aquí. */
export class ComposedRunner implements RunnerApi {
  constructor(private worker: RunnerApi & { dispose?: () => void }) {}
  supports(lang: string): boolean { return isPreview(lang) || (this.worker.supports?.(lang) ?? false); }
  run(lang: RunnableLanguage, code: string, opts?: RunCallOptions): Promise<RunResult> {
    return isPreview(lang) ? runPreview(lang, code) : this.worker.run(lang, code, opts);
  }
  dispose(): void { this.worker.dispose?.(); }
}
