// T-21/T-22 (S7): el diccionario personal viaja como app/personal-dictionary.txt y se fusiona por unión.
import { describe, it, expect } from "vitest";
import { sha256Hex, type RemoteManifest } from "./destination";
import { computeThreeWayMerge, type SyncDeviceInfo } from "./syncMerge";

const enc = new TextEncoder();
const dec = new TextDecoder();
const PATH = "app/personal-dictionary.txt";
const DEVICE: SyncDeviceInfo = { deviceId: "dev-a", deviceName: "Laptop" };

async function manifest(files: Map<string, Uint8Array>): Promise<RemoteManifest> {
  const entries: RemoteManifest["files"] = {};
  for (const [p, b] of files) entries[p] = { sha256: await sha256Hex(b), size: b.byteLength };
  return { version: 4, maxFormatVersion: 2, updatedAt: 1000, deviceId: "dev-b", deviceName: "Desktop", files: entries };
}
const merge = async (local?: string, remote?: string, base?: string) => {
  const files = (t?: string) => new Map(t === undefined ? [] : [[PATH, enc.encode(t)] as [string, Uint8Array]]);
  const res = await computeThreeWayMerge({
    base: base === undefined ? null : await manifest(files(base)),
    localFiles: files(local), localTombstones: [],
    remoteManifest: await manifest(files(remote)), remoteFiles: files(remote),
    device: DEVICE, nowMs: 2000,
  });
  if (!res.ok) throw new Error("merge");
  return res.value;
};
const text = (m: Map<string, Uint8Array>) => (m.has(PATH) ? dec.decode(m.get(PATH)!) : undefined);

describe("fusión del diccionario personal", () => {
  it("palabras distintas en cada lado: unión sin duplicados, aplicada y subida", async () => {
    const plan = await merge("alfa\nbeta\n", "beta\ngamma\n", "beta\n");
    expect(text(plan.toApplyLocally)).toBe("alfa\nbeta\ngamma\n");
    expect(text(plan.toUpload)).toBe("alfa\nbeta\ngamma\n");
  });
  it("solo local tiene el archivo: se sube", async () => {
    const plan = await merge("alfa\n", undefined);
    expect(text(plan.toUpload)).toBe("alfa\n");
    expect(plan.toApplyLocally.has(PATH)).toBe(false);
  });
  it("solo el remoto lo tiene: se aplica en local", async () => {
    const plan = await merge(undefined, "alfa\n");
    expect(text(plan.toApplyLocally)).toBe("alfa\n");
    expect(plan.toUpload.has(PATH)).toBe(false);
  });
  it("T-22: contenido igual en ambos lados no sube ni aplica nada", async () => {
    const plan = await merge("alfa\nbeta\n", "alfa\nbeta\n", "alfa\n");
    expect(plan.toApplyLocally.has(PATH)).toBe(false);
    expect(plan.toUpload.has(PATH)).toBe(false);
  });
  it("T-22: si el remoto ya contiene todo lo local, solo se aplica lo nuevo (no se vuelve a subir)", async () => {
    const plan = await merge("alfa\n", "alfa\nbeta\n", "alfa\n");
    expect(text(plan.toApplyLocally)).toBe("alfa\nbeta\n");
    expect(plan.toUpload.has(PATH)).toBe(false);
  });
  it("ignora mayúsculas, CRLF y comentarios al comparar", async () => {
    const plan = await merge("Alfa\r\n", "alfa\n# nota\n");
    expect(plan.toApplyLocally.has(PATH)).toBe(false);
    expect(plan.toUpload.has(PATH)).toBe(false);
  });
});
