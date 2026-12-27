import { describe, it, expect } from "vitest";
import {
  PORTABLE_PREFERENCE_KEYS,
  extractPortablePreferences,
  parsePortablePreferences,
  mergePortablePreferences,
  toFlatPortablePreferences,
  type PortablePreferencesPayload,
} from "./portablePrefs";

describe("portablePrefs (T-012, T-013)", () => {
  it("expone exactamente las claves portables permitidas", () => {
    expect(PORTABLE_PREFERENCE_KEYS).toEqual([
      "theme",
      "accent",
      "lang",
      "font",
      "density",
      "editorPrefs",
      "unsplashEnabled",
      "spellAutoCorrectSkip",
      "savedAccents",
    ]);
  });

  it("extractPortablePreferences filtra estrictamente por la lista blanca y excluye secretos, rutas y backup_unified", () => {
    const raw: Record<string, unknown> = {
      theme: "bosque",
      accent: "emerald",
      lang: "es",
      font: "serif",
      density: "compact",
      editorPrefs: { lineNumbers: true },
      unsplashEnabled: false,
      spellAutoCorrectSkip: ["tambien"],
      savedAccents: [{ value: "#112233", name: "Azul" }],
      undefinedKey: undefined,
      // Elementos prohibidos que nunca deben viajar en el respaldo:
      backup_unified: { kind: "github", repo: "user/notes" },
      token: "ghp_secret_123",
      github_token: "gho_abc",
      accessToken: "ya29.secret",
      credentials: { secret: "xyz" },
      localPath: "/home/user/vault",
      windowState: { width: 1280, height: 800, maximized: true },
    };

    const payload = extractPortablePreferences(raw, 1_700_000_000_000, "dev-a");

    expect(payload).toEqual({
      version: 2,
      entries: {
        theme: { value: "bosque", updatedAt: 1_700_000_000_000, deviceId: "dev-a" },
        accent: { value: "emerald", updatedAt: 1_700_000_000_000, deviceId: "dev-a" },
        lang: { value: "es", updatedAt: 1_700_000_000_000, deviceId: "dev-a" },
        font: { value: "serif", updatedAt: 1_700_000_000_000, deviceId: "dev-a" },
        density: { value: "compact", updatedAt: 1_700_000_000_000, deviceId: "dev-a" },
        editorPrefs: { value: { lineNumbers: true }, updatedAt: 1_700_000_000_000, deviceId: "dev-a" },
        unsplashEnabled: { value: false, updatedAt: 1_700_000_000_000, deviceId: "dev-a" },
        spellAutoCorrectSkip: { value: ["tambien"], updatedAt: 1_700_000_000_000, deviceId: "dev-a" },
        savedAccents: { value: [{ value: "#112233", name: "Azul" }], updatedAt: 1_700_000_000_000, deviceId: "dev-a" },
      },
    });
    expect(Object.keys(payload.entries).sort()).toEqual([...PORTABLE_PREFERENCE_KEYS].sort());
  });

  it("extractPortablePreferences omite claves cuyo valor es undefined", () => {
    const payload = extractPortablePreferences({ theme: "ambar", font: undefined }, 500, "dev-1");
    expect(payload.entries).toEqual({
      theme: { value: "ambar", updatedAt: 500, deviceId: "dev-1" },
    });
    expect("font" in payload.entries).toBe(false);
  });

  it("parsePortablePreferences soporta formato v2 filtrando claves no permitidas", () => {
    const raw = {
      version: 2,
      entries: {
        theme: { value: "noche", updatedAt: 200, deviceId: "dev-2" },
        density: { value: "comfortable", updatedAt: 300, deviceId: "dev-1" },
        backup_unified: { value: { kind: "dropbox" }, updatedAt: 999, deviceId: "dev-1" },
        token: { value: "secret", updatedAt: 999, deviceId: "dev-1" },
      },
    };

    const parsed = parsePortablePreferences(raw, 100, "fallback-dev");
    expect(parsed).toEqual({
      version: 2,
      entries: {
        theme: { value: "noche", updatedAt: 200, deviceId: "dev-2" },
        density: { value: "comfortable", updatedAt: 300, deviceId: "dev-1" },
      },
    });
  });

  it("parsePortablePreferences soporta formato plano legado y aplica fallbackUpdatedAt y fallbackDeviceId", () => {
    const legacy = {
      theme: "bosque",
      lang: "en",
      backup_unified: { kind: "local-folder" },
      oauthToken: "secret",
    };

    const parsed = parsePortablePreferences(legacy, 42, "legacy-device");
    expect(parsed).toEqual({
      version: 2,
      entries: {
        theme: { value: "bosque", updatedAt: 42, deviceId: "legacy-device" },
        lang: { value: "en", updatedAt: 42, deviceId: "legacy-device" },
      },
    });
  });

  it("parsePortablePreferences devuelve entries vacías para entradas nulas o inválidas", () => {
    expect(parsePortablePreferences(null)).toEqual({ version: 2, entries: {} });
    expect(parsePortablePreferences(undefined)).toEqual({ version: 2, entries: {} });
    expect(parsePortablePreferences("invalido")).toEqual({ version: 2, entries: {} });
    expect(parsePortablePreferences(["theme"])).toEqual({ version: 2, entries: {} });
    expect(parsePortablePreferences({ version: 2, entries: null })).toEqual({ version: 2, entries: {} });
  });

  it("mergePortablePreferences resuelve LWW por updatedAt y desempata deterministamente por mayor deviceId", () => {
    const local: PortablePreferencesPayload = {
      version: 2,
      entries: {
        theme: { value: "ambar", updatedAt: 1000, deviceId: "dev-a" },
        font: { value: "mono", updatedAt: 2000, deviceId: "dev-a" },
        density: { value: "compact", updatedAt: 1500, deviceId: "dev-z" },
        lang: { value: "es", updatedAt: 1500, deviceId: "dev-a" },
      },
    };
    const remote: PortablePreferencesPayload = {
      version: 2,
      entries: {
        theme: { value: "bosque", updatedAt: 1200, deviceId: "dev-b" }, // gana remote (1200 > 1000)
        font: { value: "serif", updatedAt: 1800, deviceId: "dev-z" }, // gana local (2000 > 1800)
        density: { value: "comfortable", updatedAt: 1500, deviceId: "dev-b" }, // empate: gana dev-z > dev-b
        lang: { value: "en", updatedAt: 1500, deviceId: "dev-m" }, // empate: gana dev-m > dev-a
        unsplashEnabled: { value: true, updatedAt: 500, deviceId: "dev-b" }, // solo en remote
      },
    };

    const mergedLR = mergePortablePreferences(local, remote);
    const mergedRL = mergePortablePreferences(remote, local);

    expect(mergedLR).toEqual({
      version: 2,
      entries: {
        theme: { value: "bosque", updatedAt: 1200, deviceId: "dev-b" },
        font: { value: "mono", updatedAt: 2000, deviceId: "dev-a" },
        density: { value: "compact", updatedAt: 1500, deviceId: "dev-z" },
        lang: { value: "en", updatedAt: 1500, deviceId: "dev-m" },
        unsplashEnabled: { value: true, updatedAt: 500, deviceId: "dev-b" },
      },
    });
    // Conmutatividad en el merge:
    expect(mergedRL).toEqual(mergedLR);
  });

  it("toFlatPortablePreferences aplana solo las entradas presentes", () => {
    const payload = extractPortablePreferences(
      { theme: "bosque", density: "compact", unsplashEnabled: false, token: "nope" },
      100,
      "d1",
    );
    expect(toFlatPortablePreferences(payload)).toEqual({
      theme: "bosque",
      density: "compact",
      unsplashEnabled: false,
    });
  });
});
