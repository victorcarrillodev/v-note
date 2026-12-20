import { appError, err, ok, type Result } from "@vnote/shared";
import { newId } from "@vnote/shared";
import { stableJson } from "@vnote/shared";
import { isColor } from "./style";
import { normalizeDiagramMeta, sanitizeDiagramMeta, type DiagramMeta } from "@vnote/modules/diagrams";
import { isValidDateString } from "../../databases/domain/values";

/** Hito: `date` solo se exige en modo calendario; en modo libre se usa `when` («Siglo V a.C.», «t = 0 ms», «Fase 1»). */
export type TEvent = { id: string; date: string; title: string; when?: string; description?: string; color?: string; page?: string };
export type TimelineMode = "calendar" | "free";
export type TimelineOrientation = "horizontal" | "vertical";
export type Timeline = { events: TEvent[]; mode?: TimelineMode; orientation?: TimelineOrientation; meta?: DiagramMeta };
export const isTimelineMode = (v: unknown): v is TimelineMode => v === "calendar" || v === "free";
export const isOrientation = (v: unknown): v is TimelineOrientation => v === "horizontal" || v === "vertical";
export const EVENT_W = 140, EVENT_H = 36, DAY_W = 6, LANE_GAP = 8;

export const emptyTimeline = (): Timeline => ({ events: [] });
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && isValidDateString(s);
const badDate = () => err(appError("INVALID", "La fecha del evento no es válida (usa AAAA-MM-DD)", { reason: "DATE" }));

export function addEvent(t: Timeline, e: { date: string; title: string; id?: string }): Result<{ timeline: Timeline; event: TEvent }> {
  if (!isDay(e.date)) return badDate();
  const event: TEvent = { id: e.id ?? newId(), date: e.date, title: e.title };
  return ok({ timeline: { ...t, events: [...t.events, event] }, event });
}
export const renameEvent = (t: Timeline, id: string, title: string): Timeline => ({ ...t, events: t.events.map((e) => (e.id === id ? { ...e, title } : e)) });
export const deleteEvent = (t: Timeline, id: string): Timeline => ({ ...t, events: t.events.filter((e) => e.id !== id) });
export function moveEvent(t: Timeline, id: string, date: string): Result<Timeline> {
  if (!isDay(date)) return badDate();
  if (!t.events.some((e) => e.id === id)) return err(appError("NOT_FOUND", "El evento no existe", { id }));
  return ok({ ...t, events: t.events.map((e) => (e.id === id ? { ...e, date } : e)) });
}

/** Añade un hito libre (sin fecha de calendario) con su etiqueta `when`. */
export function addFreeEvent(t: Timeline, e: { when: string; title: string; id?: string }): { timeline: Timeline; event: TEvent } {
  const event: TEvent = { id: e.id ?? newId(), date: "", title: e.title, when: e.when };
  return { timeline: { ...t, mode: "free", events: [...t.events, event] }, event };
}
const patchEvent = (t: Timeline, id: string, f: (e: TEvent) => TEvent): Timeline => ({ ...t, events: t.events.map((e) => (e.id === id ? f(e) : e)) });
/** Cambia descripción, etiqueta libre, color o enlace de un hito; un valor vacío o `null` lo quita. */
export function setEventDetails(t: Timeline, id: string, patch: { when?: string; description?: string; color?: string | null; page?: string | null }): Timeline {
  return patchEvent(t, id, (e) => {
    const next: TEvent = { ...e };
    for (const k of ["when", "description", "color", "page"] as const) {
      if (!(k in patch)) continue;
      const v = patch[k];
      if (typeof v === "string" && v.trim() !== "" && (k !== "color" || isColor(v))) next[k] = v; else delete next[k];
    }
    return next;
  });
}
export const setTimelineMode = (t: Timeline, mode: TimelineMode): Timeline => ({ ...t, mode });
export const setTimelineOrientation = (t: Timeline, orientation: TimelineOrientation): Timeline => ({ ...t, orientation });
export const setTimelineMeta = (t: Timeline, patch: Partial<DiagramMeta>): Timeline => { const { meta: _o, ...rest } = t; const meta = normalizeDiagramMeta({ ...t.meta, ...patch }); return meta ? { ...rest, meta } : rest; };

/** Cronológico; los empates conservan el orden en que se agregaron (estable). */
export const sortedEvents = (t: Timeline): TEvent[] => t.mode === "free" ? [...t.events] : t.events.map((e, i) => ({ e, i })).sort((a, b) => (a.e.date < b.e.date ? -1 : a.e.date > b.e.date ? 1 : a.i - b.i)).map((x) => x.e);

const dayNumber = (d: string) => Math.round(Date.parse(`${d}T00:00:00Z`) / 86_400_000);
/** Posición de cada evento: x según la fecha y el carril más bajo donde no choque con otro (CL-10: nunca se superponen). */
export function placeEvents(t: Timeline): { id: string; x: number; lane: number; y: number }[] {
  const sorted = sortedEvents(t);
  if (sorted.length === 0) return [];
  const vertical = t.orientation === "vertical";
  // Modo libre: los hitos van en orden, uno tras otro; en vertical, uno debajo de otro.
  if (t.mode === "free") return sorted.map((e, i) => (vertical ? { id: e.id, x: 0, lane: 0, y: i * (EVENT_H + LANE_GAP) } : { id: e.id, x: i * (EVENT_W + LANE_GAP), lane: 0, y: 0 }));
  const origin = dayNumber(sorted[0]!.date);
  const laneEnd: number[] = [];
  return sorted.map((e) => {
    const along = (dayNumber(e.date) - origin) * DAY_W;
    let lane = laneEnd.findIndex((end) => end <= along);
    if (lane === -1) { lane = laneEnd.length; laneEnd.push(0); }
    laneEnd[lane] = along + (vertical ? EVENT_H : EVENT_W) + 4;
    // Vertical: el tiempo corre hacia abajo y los carriles se reparten a lo ancho.
    return vertical ? { id: e.id, x: lane * (EVENT_W + LANE_GAP), lane, y: along } : { id: e.id, x: along, lane, y: lane * (EVENT_H + LANE_GAP) };
  });
}

const cleanEvent = (e: TEvent): TEvent => { const { when, description, color, page, ...core } = e; return { ...core, ...(when ? { when } : {}), ...(description ? { description } : {}), ...(color && isColor(color) ? { color } : {}), ...(page ? { page } : {}) }; };
export const serializeTimeline = (t: Timeline): string => { const meta = normalizeDiagramMeta(t.meta); return stableJson({ events: t.events.map(cleanEvent), ...(t.mode === "free" ? { mode: "free" } : {}), ...(t.orientation === "vertical" ? { orientation: "vertical" } : {}), ...(meta ? { meta } : {}) }); };
export function parseTimeline(text: string): Result<Timeline> {
  if (text.trim() === "") return ok(emptyTimeline());
  const bad = (m: string) => err(appError("INVALID", m, { reason: "TIMELINE" }));
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return bad("La línea de tiempo está dañada"); }
  const events = (raw as { events?: unknown } | null)?.events;
  if (!Array.isArray(events)) return bad("La línea de tiempo no tiene el formato esperado");
  const r = raw as { mode?: unknown; orientation?: unknown; meta?: unknown };
  const free = r.mode === "free";
  const ids = new Set<string>();
  for (const e of events as Partial<TEvent>[]) {
    if (!e || typeof e.id !== "string" || typeof e.title !== "string" || typeof e.date !== "string" || (!free && !isDay(e.date)) || ids.has(e.id)) return bad("Un evento de la línea de tiempo es inválido");
    ids.add(e.id);
  }
  const meta = normalizeDiagramMeta(sanitizeDiagramMeta(r.meta));
  return ok({ events: (events as TEvent[]).map(cleanEvent), ...(free ? { mode: "free" as const } : {}), ...(r.orientation === "vertical" ? { orientation: "vertical" as const } : {}), ...(meta ? { meta } : {}) });
}
export const timelineText = (t: Timeline): string => [t.meta?.title ?? "", t.meta?.caption ?? "", ...sortedEvents(t).map((e) => [e.title, e.when ?? e.date, e.description ?? ""].filter((x) => x.trim() !== "").join(" "))].filter((x) => x !== "").join("\n");
