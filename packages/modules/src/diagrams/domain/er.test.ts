import { describe, expect, it } from "vitest";
import { entityHeight, parseEntity } from "./er";

describe("entidades ER (Spec 017, T-007)", () => {
  it("parsea nombre de tabla, llaves PK/FK/UK y tipos", () => {
    const e = parseEntity("usuarios\nPK id: uuid\nFK rol_id: int\nUK email: text\nactivo");
    expect(e).toEqual({
      name: "usuarios",
      fields: [
        { key: "PK", name: "id", type: "uuid" },
        { key: "FK", name: "rol_id", type: "int" },
        { key: "UK", name: "email", type: "text" },
        { name: "activo" },
      ],
    });
    expect(entityHeight("usuarios\nPK id: uuid\nemail: text")).toBeGreaterThan(entityHeight("usuarios"));
  });

  it("tolera texto vacío", () => {
    expect(parseEntity("   ")).toEqual({ name: "", fields: [] });
  });
});
