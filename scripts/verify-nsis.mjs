// Verifica compatibilidad ABI de makensis y validez binaria de instaladores NSIS (.exe).
// Uso CLI: node scripts/verify-nsis.mjs <instalador1.exe> [instalador2.exe ...]
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as zlib from "node:zlib";

const NSIS_MAGIC = Buffer.from([0xef, 0xbe, 0xad, 0xde, ...Buffer.from("NullsoftInst", "ascii")]);
const DEFAULT_ICON_PATH = fileURLToPath(new URL("../apps/desktop/src-tauri/icons/icon.ico", import.meta.url));
const PAT_1024 = Buffer.from([0x18, 0x08, 0x00, 0x00]); // sizeof(section) = 2072 (NSIS_MAX_STRLEN=1024, Unicode)
const PAT_8192 = Buffer.from([0x18, 0x40, 0x00, 0x00]); // sizeof(section) = 16408 (NSIS_MAX_STRLEN=8192, Unicode)

let crcTable = null;
function computeCrc32(buf) {
  if (typeof zlib.crc32 === "function") return zlib.crc32(buf) >>> 0;
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[i] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function countPattern(buf, pat) {
  let count = 0;
  let pos = 0;
  while ((pos = buf.indexOf(pat, pos)) !== -1) {
    count++;
    pos += 1;
  }
  return count;
}

export function inspectMakensisHdrInfo(output) {
  const text = String(output ?? "");
  const errors = [];
  const strlenMatch = text.match(/NSIS_MAX_STRLEN=(\d+)/);
  const maxStrlen = strlenMatch ? Number.parseInt(strlenMatch[1], 10) : null;
  const hasConfigLog = /(?:^|[\s,])NSIS_CONFIG_LOG(?:=|\b)/.test(text);
  const secSizeMatch = text.match(/Size of each section is (\d+) bytes/i);
  const sectionSize = secSizeMatch ? Number.parseInt(secSizeMatch[1], 10) : null;

  if (maxStrlen === null) {
    errors.push("No se encontró NSIS_MAX_STRLEN en la salida de `makensis -HDRINFO` (posible error de stubs o instalación rota).");
  } else if (maxStrlen !== 1024) {
    errors.push(
      `makensis usa NSIS_MAX_STRLEN=${maxStrlen} en lugar de 1024; esto provoca incompatibilidad ABI con stubs estándar de 1024 y el error de 0 KB en Windows.`
    );
  }
  if (hasConfigLog) {
    errors.push("makensis fue compilado con NSIS_CONFIG_LOG, lo cual rompe la compatibilidad de opcodes/formato con los stubs estándar de NSIS.");
  }

  return { ok: errors.length === 0, errors, details: { maxStrlen, hasConfigLog, sectionSize } };
}

export function detectStubMaxStrlen(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 0x40 || buf[0] !== 0x4d || buf[1] !== 0x5a) return null;
  const peOff = buf.readUInt32LE(0x3c);
  if (peOff + 24 > buf.length || buf.subarray(peOff, peOff + 4).toString("ascii") !== "PE\0\0") return null;

  const numSections = buf.readUInt16LE(peOff + 6);
  const optHeaderSize = buf.readUInt16LE(peOff + 20);
  const secTable = peOff + 24 + optHeaderSize;
  if (secTable + numSections * 40 > buf.length) return null;

  for (let i = 0; i < numSections; i++) {
    const s = secTable + i * 40;
    const name = buf.subarray(s, s + 8).toString("ascii").replace(/\0+$/, "");
    if (name !== ".text") continue;
    const rawSize = buf.readUInt32LE(s + 16);
    const rawPtr = buf.readUInt32LE(s + 20);
    if (rawPtr + rawSize > buf.length) return null;
    const textSec = buf.subarray(rawPtr, rawPtr + rawSize);
    const c1024 = countPattern(textSec, PAT_1024);
    const c8192 = countPattern(textSec, PAT_8192);
    if (c1024 > 0 && c1024 > c8192) return 1024;
    if (c8192 > 0 && c8192 > c1024) return 8192;
    return null;
  }
  return null;
}

const PY_INSPECT_HEADER = `
import json, lzma, struct, sys, zlib

exe_path, hdr_start, hdr_len = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
with open(exe_path, "rb") as f:
    f.seek(hdr_start)
    # Leemos suficiente para el header comprimido (o sin comprimir + margen)
    data = f.read(max(hdr_len * 2, 512 * 1024))

def try_lzma_raw(raw, out_len):
    if len(raw) < 6:
        return None
    p0 = raw[0]
    if p0 >= 225:
        return None
    pb = p0 // 45
    lp = (p0 % 45) // 9
    lc = (p0 % 45) % 9
    dict_size = struct.unpack_from("<I", raw, 1)[0]
    if dict_size == 0 or dict_size > 256 * 1024 * 1024:
        return None
    try:
        dec = lzma.LZMADecompressor(
            format=lzma.FORMAT_RAW,
            filters=[{"id": lzma.FILTER_LZMA1, "lc": lc, "lp": lp, "pb": pb, "dict_size": dict_size}],
        )
        return dec.decompress(raw[5:], max_length=out_len)
    except Exception:
        return None

def extract_header(raw, hlen):
    # 1. LZMA sólido: los primeros 4 bytes descomprimidos son el tamaño del header
    chunk = try_lzma_raw(raw, hlen + 16)
    if chunk and len(chunk) >= 4 + hlen and struct.unpack_from("<I", chunk, 0)[0] == hlen:
        return chunk[4:4 + hlen]

    # 2. Bloque no sólido: prefijo uint32 (bit 31 = comprimido)
    if len(raw) >= 4:
        first_word = struct.unpack_from("<I", raw, 0)[0]
        is_comp = bool(first_word & 0x80000000)
        blk_len = first_word & 0x7FFFFFFF
        if not is_comp and blk_len == hlen and len(raw) >= 4 + hlen:
            return raw[4:4 + hlen]
        if is_comp and 0 < blk_len <= len(raw) - 4:
            payload = raw[4:4 + blk_len]
            out = try_lzma_raw(payload, hlen + 16)
            if out and len(out) >= hlen:
                return out[:hlen]
            try:
                out = zlib.decompress(payload, -15)
                if len(out) >= hlen:
                    return out[:hlen]
            except Exception:
                pass

    # 3. zlib sólido (raw deflate)
    try:
        dec = zlib.decompressobj(-15)
        chunk = dec.decompress(raw, hlen + 16)
        if len(chunk) >= 4 + hlen and struct.unpack_from("<I", chunk, 0)[0] == hlen:
            return chunk[4:4 + hlen]
    except Exception:
        pass
    return None

hdr = extract_header(data, hdr_len)
if hdr is None:
    print(json.dumps({"error": "No se pudo descomprimir el header NSIS"}))
    sys.exit(0)

blocks = [struct.unpack_from("<II", hdr, 4 + i * 8) for i in range(8)]
sec_off, sec_num = blocks[1]
ent_off, ent_num = blocks[2]
str_off, str_num = blocks[3]

sec_stride = (ent_off - sec_off) // sec_num if sec_num > 0 and ent_off > sec_off else None
header_max_strlen = (sec_stride - 24) // 2 if sec_stride and sec_stride > 24 and (sec_stride - 24) % 2 == 0 else None

def read_str(pos):
    if pos <= 0:
        return ""
    start = str_off + pos * 2
    if start < len(hdr):
        end = start
        while end + 1 < len(hdr) and hdr[end:end + 2] != b"\\x00\\x00":
            end += 2
        s = hdr[start:end].decode("utf-16le", errors="ignore")
        if s:
            return s
    start = str_off + pos
    if start < len(hdr):
        end = hdr.find(b"\\x00", start)
        if end != -1:
            return hdr[start:end].decode("latin1", errors="ignore")
    return ""

sections = []
if sec_stride and sec_num > 0:
    for i in range(sec_num):
        so = sec_off + i * sec_stride
        if so + 24 > len(hdr):
            break
        name_ptr, install_types, sflags, code, code_size, size_kb = struct.unpack_from("<iiiiii", hdr, so)
        sections.append({
            "index": i,
            "name": read_str(name_ptr),
            "flags": sflags,
            "code_size": code_size,
            "size_kb": size_kb,
        })

strings_blob = hdr[str_off:]
text_u16 = strings_blob.decode("utf-16le", errors="ignore")
text_ascii = strings_blob.decode("latin1", errors="ignore")
combined = text_u16 + "\\n" + text_ascii

print(json.dumps({
    "secStride": sec_stride,
    "headerMaxStrlen": header_max_strlen,
    "sections": sections,
    "hasNsisdl": "NSISdl" in combined,
    "hasHttps": "https://" in combined,
    "hasVnoteDesktop": "vnote-desktop" in combined,
    "hasUninstallExe": "uninstall.exe" in combined,
}))
`;

function findPython3() {
  for (const cmd of ["python3", "python"]) {
    const r = spawnSync(cmd, ["-c", "import lzma, sys; sys.exit(0 if sys.version_info[0] >= 3 else 1)"], { stdio: "ignore" });
    if (r.status === 0) return cmd;
  }
  return null;
}

export async function verifyNsisExe(exePath, opts = {}) {
  const errors = [];
  const warnings = [];
  const details = { path: exePath };

  if (!existsSync(exePath)) {
    errors.push(`No existe el archivo: ${exePath}`);
    return { ok: false, errors, warnings, details };
  }

  const buf = readFileSync(exePath);
  details.size = buf.length;

  if (buf.subarray(0, 40).toString("utf8").startsWith("version https://git-lfs.github.com")) {
    errors.push("El archivo es un puntero Git LFS sin descargar (ejecuta `git lfs pull`), no un instalador real.");
    return { ok: false, errors, warnings, details };
  }
  if (buf.length <= 1024) {
    errors.push(`Tamaño inválido (${buf.length} bytes): el archivo es demasiado pequeño para ser un instalador NSIS.`);
    return { ok: false, errors, warnings, details };
  }
  if (buf[0] !== 0x4d || buf[1] !== 0x5a) {
    errors.push("Cabecera PE inválida: el archivo no comienza con 'MZ'.");
    return { ok: false, errors, warnings, details };
  }

  const magicOff = buf.indexOf(NSIS_MAGIC);
  if (magicOff < 4) {
    errors.push("No se encontró la firma NSIS (\\xef\\xbe\\xad\\xdeNullsoftInst) en el ejecutable.");
    return { ok: false, errors, warnings, details };
  }

  const firstHeaderOff = magicOff - 4;
  const fhFlags = buf.readUInt32LE(firstHeaderOff);
  const hdrLen = buf.readUInt32LE(firstHeaderOff + 20);
  const archiveSize = buf.readUInt32LE(firstHeaderOff + 24);
  details.firstHeaderOff = firstHeaderOff;
  details.hdrLen = hdrLen;
  details.archiveSize = archiveSize;

  if (firstHeaderOff + archiveSize !== buf.length) {
    errors.push(
      `Tamaño del archivo NSIS inconsistente: archive_size (${archiveSize}) + offset (${firstHeaderOff}) = ${firstHeaderOff + archiveSize}, pero el archivo mide ${buf.length} bytes.`
    );
  }

  if ((fhFlags & 4) === 0) {
    const storedCrc = buf.readUInt32LE(buf.length - 4);
    const actualCrc = computeCrc32(buf.subarray(512, buf.length - 4));
    details.storedCrc = storedCrc;
    details.actualCrc = actualCrc;
    if (actualCrc !== storedCrc) {
      errors.push(`CRC32 inválido: esperado 0x${storedCrc.toString(16)}, calculado 0x${actualCrc.toString(16)}.`);
    }
  }

  if (opts.checkIcon !== false) {
    const iconPath = opts.iconPath ?? DEFAULT_ICON_PATH;
    if (existsSync(iconPath)) {
      const ico = readFileSync(iconPath);
      if (ico.length >= 22 && ico.readUInt16LE(4) >= 1) {
        const firstSize = ico.readUInt32LE(14);
        const firstOff = ico.readUInt32LE(18);
        if (firstSize > 0 && firstOff + firstSize <= ico.length) {
          const firstBitmap = ico.subarray(firstOff, firstOff + firstSize);
          if (!buf.subarray(0, firstHeaderOff).includes(firstBitmap)) {
            errors.push(`El instalador no contiene el ícono esperado (${iconPath}) embebido en los recursos PE.`);
          }
        }
      }
    }
  }

  const stubMaxStrlen = detectStubMaxStrlen(buf);
  details.stubMaxStrlen = stubMaxStrlen;

  const pyCmd = opts.pythonCmd !== undefined ? opts.pythonCmd : findPython3();
  if (!pyCmd) {
    const msg = "Python 3 con módulo lzma no está disponible; no se pudo ejecutar la inspección profunda del header NSIS.";
    details.pythonSkipped = true;
    if (opts.requireDeepCheck ?? Boolean(process.env.CI)) {
      errors.push(msg);
      return { ok: false, errors, warnings, details };
    }
    warnings.push(msg);
    return { ok: errors.length === 0, errors, warnings, details };
  }

  const pyRes = spawnSync(pyCmd, ["-c", PY_INSPECT_HEADER, exePath, String(firstHeaderOff + 28), String(hdrLen)], {
    encoding: "utf8",
    maxBuffer: 4 * 1024 * 1024,
  });

  if (pyRes.status !== 0 || !pyRes.stdout?.trim()) {
    errors.push(`Error al inspeccionar el header NSIS con ${pyCmd}: ${(pyRes.stderr || "sin salida").trim()}`);
    return { ok: false, errors, warnings, details };
  }

  const parsed = JSON.parse(pyRes.stdout);
  if (parsed.error) {
    errors.push(parsed.error);
    return { ok: false, errors, warnings, details };
  }

  details.headerMaxStrlen = parsed.headerMaxStrlen;
  details.secStride = parsed.secStride;
  details.sections = parsed.sections;

  if (stubMaxStrlen !== null && parsed.headerMaxStrlen !== null && parsed.headerMaxStrlen !== stubMaxStrlen) {
    errors.push(
      `Desajuste ABI de NSIS_MAX_STRLEN: el header usa ${parsed.headerMaxStrlen} pero el stub usa ${stubMaxStrlen} (en Windows provoca el error de 0 KB y no extrae archivos).`
    );
  } else if (parsed.headerMaxStrlen !== null && parsed.headerMaxStrlen !== 1024) {
    errors.push(`El header NSIS usa NSIS_MAX_STRLEN=${parsed.headerMaxStrlen} en lugar del valor estándar 1024.`);
  }

  const installSec = (parsed.sections ?? []).find((s) => String(s.name).toLowerCase() === "install");
  if (!installSec) {
    errors.push("No se encontró la sección 'Install' en el header NSIS.");
  } else {
    if ((installSec.flags & 1) !== 1) {
      errors.push(`La sección 'Install' no está seleccionada por defecto (flags=0x${(installSec.flags >>> 0).toString(16)}).`);
    }
    if (!(installSec.code_size > 0)) {
      errors.push(`La sección 'Install' tiene code_size=${installSec.code_size} (sin instrucciones de instalación).`);
    }
    if (!(installSec.size_kb > 0)) {
      errors.push(`La sección 'Install' reporta 0 KB (size_kb=${installSec.size_kb}).`);
    }
  }

  if (parsed.hasNsisdl && parsed.hasHttps) {
    errors.push("El header NSIS usa NSISdl con una URL https:// (NSISdl no soporta HTTPS y falla al descargar WebView2; usa embedBootstrapper).");
  }
  if (!parsed.hasVnoteDesktop) {
    errors.push("El header NSIS no contiene referencias a 'vnote-desktop'.");
  }
  if (!parsed.hasUninstallExe) {
    errors.push("El header NSIS no contiene referencias a 'uninstall.exe'.");
  }

  return { ok: errors.length === 0, errors, warnings, details };
}

function isCliEntrypoint(metaUrl) {
  if (!process.argv[1]) return false;
  const argPath = resolve(process.argv[1]);
  const selfPath = resolve(fileURLToPath(metaUrl));
  return process.platform === "win32" ? argPath.toLowerCase() === selfPath.toLowerCase() : argPath === selfPath;
}

if (isCliEntrypoint(import.meta.url)) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error("Uso: node scripts/verify-nsis.mjs <ruta1.exe> [ruta2.exe ...]");
    process.exit(1);
  }
  let allOk = true;
  for (const file of files) {
    const report = await verifyNsisExe(file);
    if (report.ok) {
      console.log(
        `OK: ${file} (${(report.details.size / (1024 * 1024)).toFixed(2)} MB, stub=${report.details.stubMaxStrlen ?? "?"}, header=${report.details.headerMaxStrlen ?? "?"})`
      );
    } else {
      allOk = false;
      console.error(`ERROR: ${file}`);
      for (const err of report.errors) console.error(`  - ${err}`);
    }
    for (const warn of report.warnings) console.warn(`  AVISO: ${warn}`);
  }
  process.exit(allOk ? 0 : 1);
}
