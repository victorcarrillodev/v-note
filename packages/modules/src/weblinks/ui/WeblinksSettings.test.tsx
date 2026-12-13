// T-006 (spec 010): el interruptor arranca apagado y guarda el ajuste.
import { describe, it, expect } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { weblinksEsMX } from "../i18n/es-MX";
import { weblinksEn } from "../i18n/en";
import { loadLinkSettings } from "../application/linkPrefs";
import { WeblinksSettings } from "./WeblinksSettings";

describe("WeblinksSettings", () => {
  it("apagado por defecto; al encenderlo se guarda", async () => {
    const m = new Map<string, string>();
    const prefs = { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) };
    renderWithDictionaries(<WeblinksSettings preferences={prefs} />, { "es-MX": weblinksEsMX, en: weblinksEn });
    const sw = await screen.findByRole("switch", { name: "Obtener vista previa de ligas" });
    expect(sw).not.toBeChecked();
    expect(sw).toHaveAccessibleDescription(/no se hace ninguna petición/);
    await userEvent.click(sw);
    expect(sw).toBeChecked();
    expect(loadLinkSettings(prefs).fetchPreview).toBe(true);
  });
});
