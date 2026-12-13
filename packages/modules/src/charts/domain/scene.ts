import type { Dataset, Warning } from "./dataset";
import type { Formatter } from "./format";
import type { ChartStyle } from "./spec";

/** Colores semánticos que el renderizador resuelve con los tokens del tema (RF-6.6). */
export type Token = "ink" | "muted" | "grid" | "bg";
export type Datum = { s: string; c: string; v: string };
type Base = { datum?: Datum };
export type Shape =
  | ({ k: "rect"; x: number; y: number; w: number; h: number; fill: string; stroke?: string; opacity?: number; rx?: number } & Base)
  | ({ k: "path"; d: string; fill: string; stroke: string; sw?: number; opacity?: number; dash?: string; at?: [number, number] } & Base)
  | ({ k: "circle"; cx: number; cy: number; r: number; fill: string; stroke?: string; opacity?: number } & Base)
  | { k: "line"; x1: number; y1: number; x2: number; y2: number; stroke: Token; dash?: string }
  | { k: "text"; x: number; y: number; text: string; anchor?: "start" | "middle" | "end"; role: "ink" | "muted" | "title" | "subtitle" | "label"; rotate?: number; fill?: string }
  | { k: "legend"; x: number; y: number; index: number; name: string; color: string; hidden: boolean };

export type Box = { x: number; y: number; w: number; h: number };
export type Scene = { w: number; h: number; shapes: Shape[]; warnings: Warning[]; needs: string | null };

/** Lo que recibe cada layout: datos visibles (sin series ocultas), caja interior y formato. */
export type LayoutCtx = { ds: Dataset; series: Dataset["series"]; style: ChartStyle; box: Box; fmt: Formatter; hidden: ReadonlySet<number>; type: import("./spec").ChartType };
export type Layout = (ctx: LayoutCtx) => Shape[];

export const TOKEN_VARS: Record<Token, string> = { ink: "var(--c-text, #37352F)", muted: "var(--c-text-muted, #65635F)", grid: "var(--c-border, #E9E8E4)", bg: "var(--c-card, #FFFFFF)" };
export const isToken = (c: string): c is Token => c === "ink" || c === "muted" || c === "grid" || c === "bg";
