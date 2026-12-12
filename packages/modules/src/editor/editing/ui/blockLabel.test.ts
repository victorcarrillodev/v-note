import { describe, expect, it } from "vitest";
import { editorEsMX as es } from "../i18n/es-MX";
import { blockNameKey } from "./blockLabel";

describe("blockNameKey", () => {
  it("distingue el nivel del título", () => expect(blockNameKey({ type: "heading", props: { level: 2 } })).toBe("editor.blockNames.heading2"));
  it("usa el tipo para el resto", () => expect(blockNameKey({ type: "callout" })).toBe("editor.blockNames.callout"));
  it("todo tipo del esquema tiene nombre en español", () => {
    const names = (es as any).editor?.blockNames ?? (es as any).blockNames;
    for (const k of ["image", "columnList", "databaseView", "heading3", "table"]) expect(names[k]).toBeTruthy();
  });
});
