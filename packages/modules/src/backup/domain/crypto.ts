// Cifrado opcional del respaldo (RF-16): AES-GCM con clave PBKDF2-SHA256 derivada de la contraseña. Solo WebCrypto (como gitHash/destination).
// Formato: «VNENC1» (6 B) + sal (16 B) + IV (12 B) + texto cifrado con etiqueta GCM. Sal e IV nuevos en cada cifrado: nunca se repite IV con la misma clave.
const MAGIC = new TextEncoder().encode("VNENC1");
const SALT_LEN = 16;
const IV_LEN = 12;
const HEADER_LEN = MAGIC.length + SALT_LEN + IV_LEN;
export const PBKDF2_ITERATIONS = 600_000;
/** NIST SP 800-63B-4: contraseña como único factor ⇒ mínimo 15 caracteres, sin reglas de composición. */
export const MIN_PASSWORD_LENGTH = 15;
// shortcut: no se compara con listas de contraseñas filtradas (NIST lo recomienda); añadir si se integra una lista local.
export const isPasswordLongEnough = (password: string): boolean => [...password].length >= MIN_PASSWORD_LENGTH;

const subtle = () => globalThis.crypto.subtle;

export async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await subtle().importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return subtle().deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: PBKDF2_ITERATIONS },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** ¿Empieza con la cabecera de cifrado? (permite leer respaldos anteriores sin cifrar). */
export function isEncrypted(bytes: Uint8Array): boolean {
  return bytes.length >= MAGIC.length && MAGIC.every((b, i) => bytes[i] === b);
}

export async function encrypt(plain: Uint8Array, password: string): Promise<Uint8Array> {
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(SALT_LEN));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(IV_LEN));
  const key = await deriveKey(password, salt);
  const body = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv }, key, plain as BufferSource));
  const out = new Uint8Array(HEADER_LEN + body.length);
  out.set(MAGIC, 0);
  out.set(salt, MAGIC.length);
  out.set(iv, MAGIC.length + SALT_LEN);
  out.set(body, HEADER_LEN);
  return out;
}

/** Descifra todo o nada: con contraseña incorrecta, datos alterados o cabecera inválida lanza y no devuelve datos parciales (RF-18). */
export async function decrypt(data: Uint8Array, password: string): Promise<Uint8Array> {
  if (!isEncrypted(data) || data.length < HEADER_LEN) throw new Error("El archivo no es un respaldo cifrado válido");
  const salt = data.slice(MAGIC.length, MAGIC.length + SALT_LEN);
  const iv = data.slice(MAGIC.length + SALT_LEN, HEADER_LEN);
  const key = await deriveKey(password, salt);
  try {
    return new Uint8Array(await subtle().decrypt({ name: "AES-GCM", iv }, key, data.slice(HEADER_LEN)));
  } catch {
    throw new Error("Contraseña incorrecta o respaldo dañado");
  }
}
