import { describe, it, expect } from "vitest";
import { reviewPages } from "./reviewWorkspace";

describe("reviewPages", () => {
  it("cuenta por tipo, omite páginas limpias y el inglés permitido, y ordena por total", async () => {
    const analyze = async (t: string) => [...t.matchAll(/zz\w*/g)].map((m) => ({ text: m[0], start: m.index!, end: m.index! + m[0].length, kind: m[0] === "zzq" ? ("question" as const) : undefined }))
      .concat(t.includes("ok-en") ? [{ text: "ok-en", start: 0, end: 5, kind: "english" as never, isError: false } as never] : []);
    const r = await reviewPages([
      { pageId: "a", title: "A", text: "limpio\nok-en" },
      { pageId: "b", title: "B", text: "zz1\nzzq" },
      { pageId: "c", title: "zzTitulo", text: "zz1 zz2\nzz3" },
    ], analyze);
    expect(r.map((x) => [x.pageId, x.total])).toEqual([["c", 4], ["b", 2]]);
    expect(r[1]!.byKind).toEqual({ spelling: 1, question: 1 });
  });
});
