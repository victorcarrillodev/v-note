import { describe, it, expect } from "vitest";
import { decrypt, encrypt, isEncrypted, isPasswordLongEnough } from "./crypto";

const plain = new TextEncoder().encode("# Apuntes\nÁrbol B+ y hashing 🔐");

describe("cifrado del respaldo (RF-16, RF-18)", () => {
  it("ida y vuelta; sal e IV nuevos en cada cifrado", async () => {
    const a = await encrypt(plain, "correcta");
    const b = await encrypt(plain, "correcta");
    expect(isEncrypted(a)).toBe(true);
    expect(new TextDecoder().decode(a.slice(0, 6))).toBe("VNENC1");
    expect(a.slice(6, 34)).not.toEqual(b.slice(6, 34)); // sal + IV
    expect(await decrypt(a, "correcta")).toEqual(plain);
  });

  it("si la contraseña es incorrecta, falla sin devolver datos parciales", async () => {
    const c = await encrypt(plain, "correcta");
    await expect(decrypt(c, "otra")).rejects.toThrow(/Contraseña incorrecta/);
  });

  it("rechaza datos manipulados y cabeceras inválidas", async () => {
    const c = await encrypt(plain, "correcta");
    const tampered = c.slice();
    tampered[tampered.length - 1] = tampered.at(-1)! ^ 1;
    await expect(decrypt(tampered, "correcta")).rejects.toThrow();
    await expect(decrypt(plain, "correcta")).rejects.toThrow(/no es un respaldo cifrado/);
    await expect(decrypt(c.slice(0, 20), "correcta")).rejects.toThrow(/no es un respaldo cifrado/);
  });

  it("exige el mínimo de NIST SP 800-63B (15 caracteres, contando emoji como uno)", () => {
    expect(isPasswordLongEnough("a".repeat(14))).toBe(false);
    expect(isPasswordLongEnough("a".repeat(15))).toBe(true);
    expect(isPasswordLongEnough("🔑".repeat(14))).toBe(false);
  });
});
