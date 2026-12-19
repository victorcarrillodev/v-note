import { describe, expect, it } from "vitest";
import { engineFromUserAgent, WebSystemInfo } from "./webSystemInfo";

const CHROME = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";

describe("WebSystemInfo (RF-10)", () => {
  it("reconoce el motor por el user agent", () => {
    expect(engineFromUserAgent(CHROME)).toBe("Chrome");
    expect(engineFromUserAgent(`${CHROME} Edg/130.0`)).toBe("Edge");
    expect(engineFromUserAgent("Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0")).toBe("Firefox");
    expect(engineFromUserAgent("Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15")).toBe("Safari");
  });

  it("devuelve versión, user agent y ninguna sesión gráfica", async () => {
    const info = await new WebSystemInfo("app", "1.0.0", CHROME).read();
    expect(info).toMatchObject({ app: "app", version: "1.0.0", os: CHROME, engine: "Chrome", session: null, flags: {} });
  });
});
