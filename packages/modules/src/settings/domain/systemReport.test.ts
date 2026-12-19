import { describe, expect, it } from "vitest";
import { formatReport } from "./systemReport";

describe("formatReport (RF-10, RF-11)", () => {
  it("una línea por dato y las banderas ordenadas", () => {
    expect(formatReport({ app: "app", version: "1.2.3", os: "linux", engine: "WebKitGTK", session: "wayland", flags: { Z: "1", A: "0" } })).toBe(
      "App: app 1.2.3\nOS: linux\nEngine: WebKitGTK\nSession: wayland\nFlags: A=0, Z=1",
    );
  });

  it("sin sesión ni banderas usa un guion", () => {
    const text = formatReport({ app: "app", version: "1", os: "web", engine: "Firefox", session: null, flags: {} });
    expect(text).toContain("Session: -");
    expect(text).toContain("Flags: -");
  });
});
