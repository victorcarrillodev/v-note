import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { BrandLogo } from "./BrandLogo";

describe("BrandLogo", () => {
  it("Google Drive y Dropbox llevan sus colores de marca", () => {
    const drive = render(<BrandLogo brand="google-drive" />).container.innerHTML;
    expect(drive).toContain("#0066da");
    expect(drive).toContain("#ffba00");
    expect(render(<BrandLogo brand="dropbox" />).container.innerHTML).toContain("#0061ff");
  });

  it("GitHub usa el color del texto para verse bien en claro y oscuro", () => {
    expect(render(<BrandLogo brand="github" />).container.innerHTML).toContain("currentColor");
  });

  it("es decorativo salvo que se le dé título", () => {
    expect(render(<BrandLogo brand="dropbox" />).container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    const titled = render(<BrandLogo brand="dropbox" title="Dropbox" />).container.querySelector("svg");
    expect(titled?.getAttribute("role")).toBe("img");
    expect(titled?.getAttribute("aria-label")).toBe("Dropbox");
  });
});
