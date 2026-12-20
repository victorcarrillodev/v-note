import { describe, expect, it } from "vitest";
import { stableJson } from "@vnote/shared";
import { addFreeEvent, parseTimeline, placeEvents, serializeTimeline, setEventDetails, setTimelineMeta, setTimelineOrientation, sortedEvents, timelineText, type Timeline } from "./timeline";
const stableJsonOf = stableJson;

describe("línea de tiempo dual (spec 017, T-033)", () => {
  const free = () => { let t: Timeline = { events: [] }; t = addFreeEvent(t, { when: "Siglo V a.C.", title: "Atenas", id: "a" }).timeline; return addFreeEvent(t, { when: "t = 0 ms", title: "Inicio", id: "b" }).timeline; };
  it("el modo libre acepta etiquetas sin fecha, conserva el orden y se coloca en fila u columna", () => {
    const t = free();
    expect(sortedEvents(t).map((e) => e.id)).toEqual(["a", "b"]);
    const h = placeEvents(t), v = placeEvents(setTimelineOrientation(t, "vertical"));
    expect(h[1]!.x).toBeGreaterThan(h[0]!.x);
    expect(v[1]!.y).toBeGreaterThan(v[0]!.y);
    expect(v[1]!.x).toBe(v[0]!.x);
  });
  it("descripción, color y página por hito y los metadatos viajan en la serialización", () => {
    let t = setEventDetails(free(), "a", { description: "Democracia", color: "palette:red", page: "pg" });
    t = setTimelineMeta(setTimelineOrientation(t, "vertical"), { title: "Historia" });
    const back = parseTimeline(serializeTimeline(t));
    expect(back.ok && back.value.events[0]).toMatchObject({ when: "Siglo V a.C.", description: "Democracia", color: "palette:red", page: "pg" });
    expect(back.ok && [back.value.mode, back.value.orientation, back.value.meta?.title]).toEqual(["free", "vertical", "Historia"]);
    expect(timelineText(t)).toBe("Historia\nAtenas Siglo V a.C. Democracia\nInicio t = 0 ms");
    expect(setEventDetails(t, "a", { description: "", color: "basura" }).events[0]).not.toHaveProperty("color");
  });
  it("el modo calendario sigue exigiendo fecha válida y un calendario sin extras no cambia", () => {
    expect(parseTimeline('{"events":[{"id":"x","title":"t","date":"nunca"}]}').ok).toBe(false);
    expect(serializeTimeline({ events: [{ id: "x", date: "2026-01-02", title: "t" }] })).toBe(stableJsonOf({ events: [{ date: "2026-01-02", id: "x", title: "t" }] }));
  });
});
