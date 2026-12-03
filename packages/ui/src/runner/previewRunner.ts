import { parse as parseYaml } from "yaml";
import { marked } from "marked";
import { sanitizeHtml } from "../editor/sanitize";
import type { RunResult } from "./types";

/** Lenguajes de datos y marcado: «Ejecutar» los valida y muestra su resultado (no son programas). */
export const PREVIEW_LANGUAGES = ["json", "yaml", "xml", "html", "markdown", "css"] as const;
export type PreviewLanguage = (typeof PREVIEW_LANGUAGES)[number];

/** Marco aislado: nada de scripts ni de recursos externos; solo estilos propios e imágenes incrustadas. */
const frame = (body: string) =>
  `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><body style="font-family:system-ui,sans-serif;line-height:1.5;margin:12px">${body}</body>`;

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const done = (started: number, r: Partial<RunResult> & { ok: boolean }): RunResult => ({ stdout: "", stderr: "", ...r, ms: Date.now() - started });

function countElements(el: Element): number {
  return 1 + [...el.children].reduce((n, c) => n + countElements(c), 0);
}

/** Reglas de un CSS: con una hoja construida (no toca la página) si el navegador la tiene; si no, un análisis simple por llaves. */
function cssRules(code: string): { selector: string; props: number }[] {
  if (typeof CSSStyleSheet === "function" && "replaceSync" in CSSStyleSheet.prototype) {
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(code);
      return [...sheet.cssRules].map((r) => {
        const s = r as CSSStyleRule;
        return { selector: s.selectorText ?? r.cssText.split("{")[0]!.trim(), props: s.style?.length ?? 0 };
      });
    } catch { return []; }
  }
  const out: { selector: string; props: number }[] = [];
  for (const m of code.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const props = m[2]!.split(";").filter((d) => /^\s*[\w-]+\s*:\s*\S/.test(d)).length;
    if (props > 0) out.push({ selector: m[1]!.trim().replace(/\s+/g, " "), props });
  }
  return out;
}

export async function runPreview(lang: PreviewLanguage, code: string): Promise<RunResult> {
  const t0 = Date.now();
  try {
    switch (lang) {
      case "json":
        return done(t0, { ok: true, stdout: `${JSON.stringify(JSON.parse(code), null, 2)}\n` });
      case "yaml":
        return done(t0, { ok: true, stdout: `${JSON.stringify(parseYaml(code), null, 2) ?? "null"}\n` });
      case "xml": {
        const doc = new DOMParser().parseFromString(code, "application/xml");
        const err = doc.querySelector("parsererror");
        if (err || !doc.documentElement) return done(t0, { ok: false, error: (err?.textContent ?? "XML mal formado").trim().split("\n")[0]! });
        return done(t0, { ok: true, stdout: `XML bien formado\nRaíz: <${doc.documentElement.nodeName}>\n${countElements(doc.documentElement)} elementos\n` });
      }
      case "html":
        return done(t0, { ok: true, html: frame(sanitizeHtml(code)) });
      case "markdown":
        return done(t0, { ok: true, html: frame(sanitizeHtml(await marked.parse(code, { async: true }))) });
      case "css": {
        const rules = cssRules(code);
        if (rules.length === 0) return done(t0, { ok: false, error: "No se encontró ninguna regla CSS válida" });
        return done(t0, { ok: true, stdout: `${rules.map((r) => `${r.selector} { ${r.props} propiedades }`).join("\n")}\n${rules.length} reglas\n` });
      }
      default:
        return done(t0, { ok: false, error: `No se puede ejecutar «${String(lang)}»` });
    }
  } catch (e) {
    return done(t0, { ok: false, error: msg(e) });
  }
}
