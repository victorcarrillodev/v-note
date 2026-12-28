// Spec 006 (T-085) + Spec 007 (T-021, D-5):
// - El respaldo de un espacio individual (`serializeWorkspace`) no incluye tema ni preferencias de dispositivo.
// - Las preferencias portables de cuenta/respaldo unificado (`extractPortablePreferences`) sí incluyen `theme` y preferencias visuales, nunca secretos ni `backup_unified`.
import { describe, it, expect, beforeEach } from "vitest";
import { FakeClock } from "@vnote/shared";
import { MemoryAssetStore, migrate, migrations, PageService } from "@vnote/modules/content";
import { serializeWorkspace, restoreFromFiles } from "@vnote/modules/backup";
import { createNodeSqliteStore } from "@vnote/modules/content/testing/nodeSqliteStore";
import { para, updateFor } from "@vnote/modules/content/testing/builders";
import { PALETTE_IDS } from "@vnote/shared/design";
import { applyTheme } from "@vnote/modules/settings/ui";
import { LocalStoragePreferences } from "@vnote/modules/settings/ui";
import { extractPortablePreferences, PORTABLE_PREFERENCE_KEYS } from "../domain/portablePrefs";

const fresh = async () => { const store = await createNodeSqliteStore(":memory:"); await migrate(store, migrations); return { store, assets: new MemoryAssetStore() }; };
beforeEach(() => { localStorage.clear(); document.documentElement.removeAttribute("data-palette"); });

describe("el tema no viaja en el respaldo", () => {
  it("el respaldo no contiene la preferencia ni los nombres de los temas, y restaurar no cambia el tema del dispositivo", async () => {
    const prefs = new LocalStoragePreferences();
    prefs.set("theme", "ambar");
    applyTheme(document.documentElement, prefs.get("theme"), false);

    const source = await fresh();
    const svc = new PageService(source.store, new FakeClock(1_000));
    const created = await svc.create({ title: "Proyectos" });
    if (!created.ok) throw new Error("x");
    await svc.saveUpdate(created.value.id, updateFor([para("plan general")]));
    const out = await serializeWorkspace(source, { id: "w", name: "Personal" });
    const all = [...out.files.values()].map((b) => new TextDecoder().decode(b)).join("\n");
    expect(all).not.toMatch(/vnote:theme|data-palette/);
    for (const id of PALETTE_IDS) expect(all, id).not.toContain(`"${id}"`);
    for (const key of PORTABLE_PREFERENCE_KEYS) expect(all, key).not.toContain(`"${key}"`);

    const target = await fresh();
    const r = await restoreFromFiles(out.files, target);
    expect(r.ok).toBe(true);
    expect(prefs.get("theme")).toBe("ambar");
    expect(document.documentElement.getAttribute("data-palette")).toBe("ambar");
  });

  it("D-5: extractPortablePreferences sí incluye theme y preferencias portables, y nunca secretos, tokens ni backup_unified", () => {
    const payload = extractPortablePreferences(
      {
        theme: "bosque",
        accent: "sage",
        lang: "es",
        font: "serif",
        density: "compact",
        editorPrefs: { spellcheck: true },
        unsplashEnabled: true,
        spellAutoCorrectSkip: ["tambien"],
        savedAccents: [{ value: "#2255aa", name: "Estudio" }],
        backup_unified: { kind: "github", repo: "user/vault" },
        token: "ghp_secreto_123",
        accessToken: "ya29.secreto",
        refreshToken: "1//secreto",
        credentials: { apiKey: "secret" },
        localPath: "/home/vic/notas",
      },
      1_700_000_000_000,
      "device-1",
    );

    expect(payload.entries.theme).toEqual({
      value: "bosque",
      updatedAt: 1_700_000_000_000,
      deviceId: "device-1",
    });
    expect(Object.keys(payload.entries).sort()).toEqual([...PORTABLE_PREFERENCE_KEYS].sort());

    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain("backup_unified");
    expect(serialized).not.toContain("ghp_secreto_123");
    expect(serialized).not.toContain("ya29.secreto");
    expect(serialized).not.toContain("refreshToken");
    expect(serialized).not.toContain("credentials");
    expect(serialized).not.toContain("localPath");
  });
});
