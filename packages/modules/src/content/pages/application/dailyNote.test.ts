// T-066 (spec 015, RF-20): la nota diaria se busca por la fecha local y se crea una sola vez.
import { describe, expect, it } from "vitest";
import { FakeClock, appError, err, ok } from "@vnote/shared";
import { dailyNoteTitle, openDailyNote, type DailyNotePages } from "./dailyNote";

function memoryPages(): DailyNotePages & { titles: string[] } {
  const titles: string[] = [];
  return {
    titles,
    async findByTitle(title) { const i = titles.indexOf(title); return i < 0 ? null : { id: `p${i}` }; },
    async create(title) { titles.push(title); return ok({ id: `p${titles.length - 1}` }); },
  };
}

describe("openDailyNote", () => {
  const day = new Date(2026, 11, 20, 23, 30).getTime(); // 20 dic, hora local

  it("el título es la fecha local AAAA-MM-DD", () => {
    expect(dailyNoteTitle(day)).toBe("2026-12-20");
  });

  it("crea la página del día la primera vez y la reutiliza después", async () => {
    const pages = memoryPages();
    const clock = new FakeClock(day);
    const first = await openDailyNote(clock, pages);
    const again = await openDailyNote(clock, pages);
    expect(first).toEqual(ok({ id: "p0", created: true }));
    expect(again).toEqual(ok({ id: "p0", created: false }));
    expect(pages.titles).toEqual(["2026-12-20"]);
  });

  it("otro día crea otra página", async () => {
    const pages = memoryPages();
    const clock = new FakeClock(day);
    await openDailyNote(clock, pages);
    clock.advance(60 * 60 * 1000); // pasa la medianoche local
    const next = await openDailyNote(clock, pages);
    expect(next.ok && next.value.created).toBe(true);
    expect(pages.titles).toEqual(["2026-12-20", "2026-12-21"]);
  });

  it("si no se puede crear, devuelve el error", async () => {
    const pages = { findByTitle: async () => null, create: async () => err(appError("LOCKED", "x")) };
    const r = await openDailyNote(new FakeClock(day), pages);
    expect(r.ok).toBe(false);
  });
});
