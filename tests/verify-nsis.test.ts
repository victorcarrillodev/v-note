import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateRawSync } from "node:zlib";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error script .mjs sin tipos
import { detectStubMaxStrlen, inspectMakensisHdrInfo, verifyNsisExe } from "../scripts/verify-nsis.mjs";

const tmpRoot = mkdtempSync(join(tmpdir(), "vnote-verify-nsis-"));
afterAll(() => rmSync(tmpRoot, { recursive: true, force: true }));

function buildMinimalPeStub({ sectionSizeConst = 2072, extraPayload = Buffer.alloc(0) } = {}) {
  const peOff = 0x80;
  const textRawPtr = 0x400;
  const textRawSize = 0x200;
  const totalStubSize = Math.max(0x600, textRawPtr + textRawSize + extraPayload.length);
  const stub = Buffer.alloc(totalStubSize);
  stub.write("MZ", 0, "ascii");
  stub.writeUInt32LE(peOff, 0x3c);
  stub.write("PE\0\0", peOff, "ascii");
  stub.writeUInt16LE(1, peOff + 6); // NumberOfSections = 1
  stub.writeUInt16LE(0xe0, peOff + 20); // SizeOfOptionalHeader
  const secOff = peOff + 24 + 0xe0;
  stub.write(".text", secOff, "ascii");
  stub.writeUInt32LE(textRawSize, secOff + 16);
  stub.writeUInt32LE(textRawPtr, secOff + 20);
  if (sectionSizeConst) stub.writeUInt32LE(sectionSizeConst, textRawPtr + 16);
  if (extraPayload.length) extraPayload.copy(stub, textRawPtr + textRawSize);
  return stub;
}

function buildSyntheticNsisExe({ stubMaxStrlen = 1024, headerMaxStrlen = 1024, corruptCrc = false, withIcon = true, extraStrings = [] as string[] } = {}) {
  const iconPath = fileURLToPath(new URL("../apps/desktop/src-tauri/icons/icon.ico", import.meta.url));
  const ico = readFileSync(iconPath);
  const iconBitmap = withIcon ? ico.subarray(ico.readUInt32LE(18), ico.readUInt32LE(18) + ico.readUInt32LE(14)) : Buffer.alloc(0);

  const stubConst = stubMaxStrlen === 8192 ? 16408 : 2072;
  const stub = buildMinimalPeStub({ sectionSizeConst: stubConst, extraPayload: iconBitmap });

  // Construye header NSIS Unicode mínimo con 1 sección "Install" y tabla de cadenas UTF-16LE.
  const secStride = headerMaxStrlen * 2 + 24;
  const secOff = 68; // 4 bytes flags + 8 * 8 bytes blocks
  const entOff = secOff + secStride;
  const strOff = entOff + 28;

  const strEntries = ["", "Install", "vnote-desktop.exe", "uninstall.exe", ...extraStrings];
  const strChunks = strEntries.map((s) => Buffer.from(`${s}\0`, "utf16le"));
  const installNamePos = strChunks[0].length / 2; // en unidades UTF-16
  const strBuf = Buffer.concat(strChunks);

  const hdr = Buffer.alloc(strOff + strBuf.length);
  hdr.writeUInt32LE(0, 0); // flags
  hdr.writeUInt32LE(secOff, 4 + 1 * 8); // block[1] SECTIONS offset
  hdr.writeUInt32LE(1, 4 + 1 * 8 + 4); // block[1] num = 1
  hdr.writeUInt32LE(entOff, 4 + 2 * 8); // block[2] ENTRIES offset
  hdr.writeUInt32LE(1, 4 + 2 * 8 + 4);
  hdr.writeUInt32LE(strOff, 4 + 3 * 8); // block[3] STRINGS offset
  hdr.writeUInt32LE(0, 4 + 3 * 8 + 4);

  // Sección 0: Install (selected=1, code_size=10, size_kb=512)
  hdr.writeInt32LE(installNamePos, secOff + 0);
  hdr.writeInt32LE(0, secOff + 4);
  hdr.writeInt32LE(1, secOff + 8); // SF_SELECTED
  hdr.writeInt32LE(0, secOff + 12);
  hdr.writeInt32LE(10, secOff + 16); // code_size
  hdr.writeInt32LE(512, secOff + 20); // size_kb
  strBuf.copy(hdr, strOff);

  const compHdr = deflateRawSync(hdr);
  const blkLenBuf = Buffer.alloc(4);
  blkLenBuf.writeUInt32LE((compHdr.length | 0x80000000) >>> 0, 0);

  const firstHeader = Buffer.alloc(28);
  firstHeader.writeUInt32LE(0, 0); // flags (CRC habilitado)
  firstHeader.writeUInt32LE(0xdeadbeef, 4);
  firstHeader.write("NullsoftInst", 8, "ascii");
  firstHeader.writeUInt32LE(hdr.length, 20);
  const archiveSize = firstHeader.length + blkLenBuf.length + compHdr.length + 4;
  firstHeader.writeUInt32LE(archiveSize, 24);

  const body = Buffer.concat([stub, firstHeader, blkLenBuf, compHdr]);
  const crcVal = (crc32(body.subarray(512)) ^ (corruptCrc ? 0xff : 0)) >>> 0;
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32LE(crcVal, 0);
  return Buffer.concat([body, crcBuf]);
}

describe("verify-nsis.mjs (casos unitarios)", () => {
  it("detectStubMaxStrlen distingue 1024, 8192 y null en stubs PE", () => {
    expect(detectStubMaxStrlen(buildMinimalPeStub({ sectionSizeConst: 2072 }))).toBe(1024);
    expect(detectStubMaxStrlen(buildMinimalPeStub({ sectionSizeConst: 16408 }))).toBe(8192);
    expect(detectStubMaxStrlen(buildMinimalPeStub({ sectionSizeConst: 0 }))).toBeNull();
    expect(detectStubMaxStrlen(Buffer.from("not a pe"))).toBeNull();
  });

  it("inspectMakensisHdrInfo falla si falta NSIS_MAX_STRLEN (p. ej. error de stub)", () => {
    const res = inspectMakensisHdrInfo("Error: reading stub \"zlib-amd64-unicode\"");
    expect(res.ok).toBe(false);
    expect(res.errors.join("\n")).toMatch(/NSIS_MAX_STRLEN/i);
  });

  it("detecta punteros Git LFS y archivos inexistentes", async () => {
    const lfsPath = join(tmpRoot, "lfs-pointer.exe");
    writeFileSync(lfsPath, "version https://git-lfs.github.com/spec/v1\noid sha256:0000\nsize 29000000\n", "utf8");
    const lfsReport = await verifyNsisExe(lfsPath);
    expect(lfsReport.ok).toBe(false);
    expect(lfsReport.errors.join("\n")).toMatch(/Git LFS/i);

    const missingReport = await verifyNsisExe(join(tmpRoot, "no-existe.exe"));
    expect(missingReport.ok).toBe(false);
  });

  it("acepta un instalador NSIS sintético válido y rechaza CRC32 corrupto o desajuste 8192 vs 1024", async () => {
    const validPath = join(tmpRoot, "valid-setup.exe");
    writeFileSync(validPath, buildSyntheticNsisExe());
    const okReport = await verifyNsisExe(validPath);
    expect(okReport.errors).toEqual([]);
    expect(okReport.ok).toBe(true);
    expect(okReport.details.stubMaxStrlen).toBe(1024);
    expect(okReport.details.headerMaxStrlen).toBe(1024);

    const badCrcPath = join(tmpRoot, "bad-crc-setup.exe");
    writeFileSync(badCrcPath, buildSyntheticNsisExe({ corruptCrc: true }));
    const crcReport = await verifyNsisExe(badCrcPath);
    expect(crcReport.ok).toBe(false);
    expect(crcReport.errors.join("\n")).toMatch(/CRC32/i);

    const mismatchPath = join(tmpRoot, "mismatch-setup.exe");
    writeFileSync(mismatchPath, buildSyntheticNsisExe({ stubMaxStrlen: 1024, headerMaxStrlen: 8192 }));
    const mismatchReport = await verifyNsisExe(mismatchPath);
    expect(mismatchReport.ok).toBe(false);
    expect(mismatchReport.errors.join("\n")).toMatch(/8192.*1024|0 KB/i);

    const nsisdlPath = join(tmpRoot, "nsisdl-https-setup.exe");
    writeFileSync(nsisdlPath, buildSyntheticNsisExe({ withIcon: false, extraStrings: ["NSISdl", "https://go.microsoft.com/fwlink/p/?LinkId=2124703"] }));
    const nsisdlReport = await verifyNsisExe(nsisdlPath);
    expect(nsisdlReport.ok).toBe(false);
    expect(nsisdlReport.errors.join("\n")).toMatch(/NSISdl|https:\/\//i);
    expect(nsisdlReport.errors.join("\n")).toMatch(/ícono/i);
  });

  it("sin Python 3 falla si requireDeepCheck es true y advierte sin fallar si es false", async () => {
    const validPath = join(tmpRoot, "valid-no-python.exe");
    writeFileSync(validPath, buildSyntheticNsisExe());

    const strictReport = await verifyNsisExe(validPath, { pythonCmd: "", requireDeepCheck: true });
    expect(strictReport.ok).toBe(false);
    expect(strictReport.details.pythonSkipped).toBe(true);
    expect(strictReport.errors.join("\n")).toMatch(/Python 3/i);

    const relaxedReport = await verifyNsisExe(validPath, { pythonCmd: "", requireDeepCheck: false });
    expect(relaxedReport.ok).toBe(true);
    expect(relaxedReport.details.pythonSkipped).toBe(true);
    expect(relaxedReport.warnings.length).toBeGreaterThan(0);
    expect(relaxedReport.warnings.join("\n")).toMatch(/Python 3/i);
  });
});
