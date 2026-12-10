import { describe, it, expect } from "vitest";
import { encodeSnapshotPackage, decodeSnapshotPackage } from "./snapshotPackage";

const enc = new TextEncoder();
const dec = new TextDecoder();

describe("snapshotPackage (T-020)", () => {
  it("es determinista sin importar el orden de inserción en el Map y usa stableJson con packageVersion 1", async () => {
    const bin = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0xfe, 0x80]);
    const filesA = new Map<string, Uint8Array>([
      ["workspaces/w1/workspace.json", enc.encode('{"name":"Personal"}')],
      ["app/preferences.json", enc.encode('{"theme":"bosque"}\n')],
      ["workspaces/w1/assets/img.bin", bin],
    ]);
    const filesB = new Map<string, Uint8Array>([
      ["workspaces/w1/assets/img.bin", bin],
      ["app/preferences.json", enc.encode('{"theme":"bosque"}\n')],
      ["workspaces/w1/workspace.json", enc.encode('{"name":"Personal"}')],
    ]);

    const pkgA = await encodeSnapshotPackage(filesA, { formatVersion: 2, createdAt: 1_700_000_000_000 });
    const pkgB = await encodeSnapshotPackage(filesB, { formatVersion: 2, createdAt: 1_700_000_000_000 });

    expect(pkgA).toEqual(pkgB);

    const parsed = JSON.parse(dec.decode(pkgA)) as {
      packageVersion: number;
      formatVersion: number;
      createdAt: number;
      files: { path: string; sha256: string; encoding: string; data: string }[];
    };
    expect(parsed.packageVersion).toBe(1);
    expect(parsed.formatVersion).toBe(2);
    expect(parsed.createdAt).toBe(1_700_000_000_000);
    expect(parsed.files.map((f) => f.path)).toEqual([
      "app/preferences.json",
      "workspaces/w1/assets/img.bin",
      "workspaces/w1/workspace.json",
    ]);
    expect(parsed.files[0]!.encoding).toBe("utf8");
    expect(parsed.files[1]!.encoding).toBe("base64");
    expect(parsed.files[2]!.encoding).toBe("utf8");
  });

  it("hace round-trip exacto de archivos UTF-8 (incluidos acentos y emojis) y binarios", async () => {
    const binary = new Uint8Array([0, 1, 2, 127, 128, 254, 255, 0, 42]);
    const original = new Map<string, Uint8Array>([
      ["notas/apunte.md", enc.encode("# Álgebra y sistemas 🚀\n\nContenido exacto.")],
      ["assets/blob.bin", binary],
      ["vacio.txt", new Uint8Array()],
    ]);

    const packed = await encodeSnapshotPackage(original, { formatVersion: 2, createdAt: 123_456 });
    const unpacked = await decodeSnapshotPackage(packed, { maxSupportedFormatVersion: 2 });

    expect(unpacked.ok).toBe(true);
    if (!unpacked.ok) throw new Error(unpacked.error.message);
    expect(unpacked.value.formatVersion).toBe(2);
    expect(unpacked.value.createdAt).toBe(123_456);
    expect([...unpacked.value.files.keys()].sort()).toEqual(["assets/blob.bin", "notas/apunte.md", "vacio.txt"]);
    expect(dec.decode(unpacked.value.files.get("notas/apunte.md")!)).toBe("# Álgebra y sistemas 🚀\n\nContenido exacto.");
    expect(unpacked.value.files.get("assets/blob.bin")).toEqual(binary);
    expect(unpacked.value.files.get("vacio.txt")).toEqual(new Uint8Array());
  });

  it("rechaza JSON inválido o bytes corruptos", async () => {
    const badJson = await decodeSnapshotPackage(enc.encode("{no es json"));
    expect(badJson.ok).toBe(false);
    if (!badJson.ok) expect(badJson.error.code).toBe("INVALID");

    const badUtf8 = await decodeSnapshotPackage(new Uint8Array([0xff, 0xfe, 0x00]));
    expect(badUtf8.ok).toBe(false);
    if (!badUtf8.ok) expect(badUtf8.error.code).toBe("INVALID");
  });

  it("rechaza una versión de paquete desconocida", async () => {
    const bytes = await encodeSnapshotPackage(new Map([["a.txt", enc.encode("hola")]]), {
      formatVersion: 2,
      createdAt: 100,
    });
    const obj = JSON.parse(dec.decode(bytes)) as Record<string, unknown>;
    obj.packageVersion = 99;

    const res = await decodeSnapshotPackage(enc.encode(JSON.stringify(obj)));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("UNSUPPORTED_VERSION");
  });

  it("rechaza formatVersion mayor que maxSupportedFormatVersion", async () => {
    const bytes = await encodeSnapshotPackage(new Map([["a.txt", enc.encode("hola")]]), {
      formatVersion: 5,
      createdAt: 100,
    });

    const res = await decodeSnapshotPackage(bytes, { maxSupportedFormatVersion: 2 });
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("UNSUPPORTED_VERSION");
      expect(res.error.details).toMatchObject({ found: 5, supported: 2 });
    }
  });

  it("rechaza cualquier archivo cuyo SHA-256 no coincida con sus bytes decodificados", async () => {
    const bytes = await encodeSnapshotPackage(
      new Map([
        ["a.txt", enc.encode("original")],
        ["b.bin", new Uint8Array([0xff, 0x01, 0x02])],
      ]),
      { formatVersion: 2, createdAt: 100 },
    );
    const obj = JSON.parse(dec.decode(bytes)) as {
      packageVersion: number;
      formatVersion: number;
      createdAt: number;
      files: { path: string; sha256: string; encoding: string; data: string }[];
    };
    // Alteramos el contenido sin actualizar el sha256
    obj.files[0]!.data = "alterado";

    const res = await decodeSnapshotPackage(enc.encode(JSON.stringify(obj)));
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error.code).toBe("INVALID");
  });

  it("rechaza rutas duplicadas o entradas con base64 inválido", async () => {
    const bytes = await encodeSnapshotPackage(new Map([["b.bin", new Uint8Array([0xff, 0x01])]]), {
      formatVersion: 2,
      createdAt: 100,
    });
    const obj = JSON.parse(dec.decode(bytes)) as {
      packageVersion: number;
      formatVersion: number;
      createdAt: number;
      files: { path: string; sha256: string; encoding: string; data: string }[];
    };

    const dupObj = { ...obj, files: [obj.files[0]!, { ...obj.files[0]! }] };
    const dupRes = await decodeSnapshotPackage(enc.encode(JSON.stringify(dupObj)));
    expect(dupRes.ok).toBe(false);
    if (!dupRes.ok) expect(dupRes.error.code).toBe("INVALID");

    const badB64Obj = { ...obj, files: [{ ...obj.files[0]!, data: "%%%not-base64%%%" }] };
    const badB64Res = await decodeSnapshotPackage(enc.encode(JSON.stringify(badB64Obj)));
    expect(badB64Res.ok).toBe(false);
    if (!badB64Res.ok) expect(badB64Res.error.code).toBe("INVALID");
  });
});
