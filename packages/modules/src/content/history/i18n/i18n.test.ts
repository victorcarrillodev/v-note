// T-048 (spec 015): los textos del historial existen en es y en, con las mismas claves, y el shell los incluye.
import { describe, expect, it } from "vitest";
import { findMissingKeys } from "../../../shell/i18n/keys";
import { resources } from "../../../shell/i18n";
import { historyEsMX } from "./es-MX";
import { historyEn } from "./en";

describe("i18n del historial de versiones", () => {
  it("español e inglés tienen exactamente las mismas claves", () => {
    expect(findMissingKeys(historyEsMX, historyEn)).toEqual({ missingInB: [], missingInA: [] });
  });
  it("ningún texto está vacío", () => {
    expect([...Object.values(historyEsMX.versions), ...Object.values(historyEn.versions)].filter((v) => v.trim() === "")).toEqual([]);
  });
  it("el shell incluye los textos en ambos idiomas", () => {
    expect(resources["es-MX"].translation).toMatchObject(historyEsMX);
    expect(resources.en.translation).toMatchObject(historyEn);
  });
  it("incluye las claves de origen de equipo y carga (RF-103)", () => {
    for (const key of ["fromDevice", "fromDeviceAt", "originMerge", "originConflict", "loading"] as const) {
      expect(historyEsMX.versions[key]).toBeTruthy();
      expect(historyEn.versions[key]).toBeTruthy();
    }
  });
});
