import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import { addReply, addThread, commentsOf, listThreads, removeComment, removeThread, setResolved } from "./comments";

const c = (id: string, at: number) => ({ id, text: id, at });
describe("hilos de comentarios", () => {
  it("se guardan en el documento y sobreviven a copiarlo", () => {
    const a = new Y.Doc();
    addThread(commentsOf(a), { id: "t1", quote: "hola", resolved: false, comments: [c("c1", 1)] });
    const b = new Y.Doc();
    Y.applyUpdate(b, Y.encodeStateAsUpdate(a));
    expect(listThreads(commentsOf(b)).map((t) => t.id)).toEqual(["t1"]);
  });
  it("responder, resolver y borrar", () => {
    const m = commentsOf(new Y.Doc());
    addThread(m, { id: "t1", quote: "", resolved: false, comments: [c("c1", 1)] });
    addThread(m, { id: "t0", quote: "", resolved: false, comments: [c("c0", 0)] });
    addReply(m, "t1", c("c2", 2));
    setResolved(m, "t1", true);
    expect(listThreads(m).map((t) => t.id)).toEqual(["t0", "t1"]);
    expect(m.get("t1")).toMatchObject({ resolved: true, comments: [{ id: "c1" }, { id: "c2" }] });
    removeComment(m, "t1", "c1");
    expect(m.get("t1")!.comments).toHaveLength(1);
    removeComment(m, "t1", "c2");
    expect(m.has("t1")).toBe(false);
    removeThread(m, "t0");
    expect(m.size).toBe(0);
  });
});
