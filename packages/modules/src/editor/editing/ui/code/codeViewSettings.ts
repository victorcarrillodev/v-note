import { useSyncExternalStore } from "react";
import type { Indent } from "./lineEdits";

export const CODE_FONT_SIZES = [12, 13, 14, 16, 18, 20] as const;
export const CODE_INDENT_SIZES = [2, 4, 8] as const;

/** Ajustes de la vista de archivo completo, por persona y en este equipo (RF-54). El tema es aparte: afecta a todos los bloques (`codeTheme.ts`). */
export interface CodeViewSettings {
  fontSize: (typeof CODE_FONT_SIZES)[number];
  wrap: boolean;
  indent: Indent;
  boundaries: boolean;
}

const KEY = "vnote:codeEditor";
const DEFAULTS: CodeViewSettings = { fontSize: 13, wrap: false, indent: { kind: "space", size: 2 }, boundaries: true };
const listeners = new Set<() => void>();

const record = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {});
const oneOf = <T,>(options: readonly T[], v: unknown, fallback: T): T => options.find((o) => o === v) ?? fallback;

/** Cada campo inválido vuelve a su valor por defecto; los demás se conservan. */
export function parseCodeViewSettings(raw: string | null): CodeViewSettings {
  let v: Record<string, unknown> = {};
  try { v = record(JSON.parse(raw ?? "{}")); } catch { /* JSON dañado */ }
  const indent = record(v.indent);
  return {
    fontSize: oneOf(CODE_FONT_SIZES, v.fontSize, DEFAULTS.fontSize),
    wrap: oneOf([true, false], v.wrap, DEFAULTS.wrap),
    indent: { kind: oneOf(["space", "tab"], indent.kind, DEFAULTS.indent.kind), size: oneOf(CODE_INDENT_SIZES, indent.size, DEFAULTS.indent.size) },
    boundaries: oneOf([true, false], v.boundaries, DEFAULTS.boundaries),
  };
}

function load(): CodeViewSettings {
  try { return parseCodeViewSettings(localStorage.getItem(KEY)); } catch { return DEFAULTS; /* sin persistencia */ }
}
let current = load();

function setCodeViewSettings(patch: Partial<CodeViewSettings>): void {
  current = { ...current, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(current)); } catch { /* sin persistencia */ }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const getSettings = (): CodeViewSettings => current;

export function useCodeViewSettings(): [CodeViewSettings, (patch: Partial<CodeViewSettings>) => void] {
  return [useSyncExternalStore(subscribe, getSettings, getSettings), setCodeViewSettings];
}
