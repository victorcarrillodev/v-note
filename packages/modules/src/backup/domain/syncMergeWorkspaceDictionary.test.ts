// spec 018, RF-16: el diccionario de un espacio viaja en su carpeta y se une entre equipos, sin perder palabras.
import { describe, it, expect } from "vitest";
import { sha256Hex, type RemoteManifest } from "./destination";
import { computeThreeWayMerge } from "./syncMerge";

const enc = new TextEncoder();
const dec = new TextDecoder();
const PATH = "workspaces/w1/dictionary.txt";
const WS = "workspaces/w1/workspace.json";
type Files = Record<string, string>;
const bytes = (f: Files) => new Map(Object.entries(f).map(([p, t]) => [p, enc.encode(t)]));
async function manifest(f: Files): Promise<RemoteManifest> {
  const files: RemoteManifest["files"] = {};
  for (const [p, b] of bytes(f)) files[p] = { sha256: await sha256Hex(b), size: b.byteLength };
  return { version: 4, maxFormatVersion: 2, updatedAt: 1000, deviceId: "dev-b", deviceName: "Otro", files };
}
const merge = async (local: Files, remote: Files, base?: Files) => {
  const res = await computeThreeWayMerge({
    base: base ? await manifest(base) : null, localFiles: bytes(local), localTombstones: [],
    remoteManifest: await manifest(remote), remoteFiles: bytes(remote),
    device: { deviceId: "dev-a", deviceName: "Este" }, nowMs: 2000,
  });
  if (!res.ok) throw new Error("merge");
  return res.value;
};
const text = (m: ReadonlyMap<string, Uint8Array>) => (m.has(PATH) ? dec.decode(m.get(PATH)) : undefined);
const ws = { [WS]: "{}" };

describe("fusión del diccionario de un espacio", () => {
  it("si cambiaron los dos equipos, se unen las palabras", async () => {
    const plan = await merge({ ...ws, [PATH]: "alfa\nbeta\n" }, { ...ws, [PATH]: "beta\ngamma\ten\n" }, { ...ws, [PATH]: "beta\n" });
    expect(text(plan.toApplyLocally)).toBe("alfa\nbeta\ngamma\ten\n");
    expect(text(plan.toUpload)).toBe("alfa\nbeta\ngamma\ten\n");
  });
  it("si solo cambió el remoto se aplica tal cual, con sus bajas", async () => {
    const plan = await merge({ ...ws, [PATH]: "alfa\nbeta\n" }, { ...ws, [PATH]: "beta\n" }, { ...ws, [PATH]: "alfa\nbeta\n" });
    expect(text(plan.toApplyLocally)).toBe("beta\n");
  });
  it("una versión antigua que quita el archivo no borra las palabras: se vuelve a subir", async () => {
    const plan = await merge({ ...ws, [PATH]: "alfa\n" }, ws, { ...ws, [PATH]: "alfa\n" });
    expect(plan.toDeleteLocally).toEqual([]);
    expect(text(plan.toUpload)).toBe("alfa\n");
  });
  it("quitar la última palabra se sube como archivo vacío y se aplica en el otro equipo", async () => {
    const base = { ...ws, [PATH]: "alfa\n" }, emptied = { ...ws, [PATH]: "" };
    const here = await merge(emptied, base, base);
    expect(text(here.toUpload)).toBe("");
    expect(here.toApplyLocally.has(PATH)).toBe(false);
    const there = await merge(base, emptied, base);
    expect(text(there.toApplyLocally)).toBe("");
    expect(there.toUpload.has(PATH)).toBe(false);
  });
  it("vaciado en un equipo y con palabras nuevas en el otro: no se pierde ninguna", async () => {
    const plan = await merge({ ...ws, [PATH]: "" }, { ...ws, [PATH]: "alfa\nbeta\n" }, { ...ws, [PATH]: "alfa\n" });
    expect(text(plan.toApplyLocally)).toBe("alfa\nbeta\n");
    expect(plan.toUpload.has(PATH)).toBe(false);
  });
  it("vacío y ausente no son lo mismo: el vacío se sube o se adopta, y ninguno vuelve a cambiar después", async () => {
    expect(text((await merge({ ...ws, [PATH]: "" }, ws)).toUpload)).toBe("");
    expect(text((await merge({ ...ws, [PATH]: "" }, ws, { ...ws, [PATH]: "" })).toUpload)).toBe("");
    expect(text((await merge(ws, { ...ws, [PATH]: "" })).toApplyLocally)).toBe("");
    const same = await merge({ ...ws, [PATH]: "" }, { ...ws, [PATH]: "" }, { ...ws, [PATH]: "alfa\n" });
    expect([same.toUpload.size, same.toApplyLocally.size]).toEqual([0, 0]);
  });
  it("si se quitó el espacio entero, su diccionario no lo resucita", async () => {
    const other = { "workspaces/w2/workspace.json": "{}" };
    const plan = await merge({ ...ws, ...other, [PATH]: "alfa\n" }, other, { ...ws, ...other, [PATH]: "alfa\n" });
    expect(plan.toUpload.size).toBe(0);
  });
  it("el plan lleva la copia local de la que partió", async () => {
    expect(text((await merge({ [PATH]: "alfa\n" }, {})).localFiles!)).toBe("alfa\n");
  });
});
