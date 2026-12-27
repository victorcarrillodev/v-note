// Contrato del puerto PersonalDictionaryStore. `make` devuelve una forma de (re)abrir el mismo medio.
import { describe, it, expect } from "vitest";
import type { PersonalDictionaryStore } from "./personalDictionaryStore";

export function personalDictionaryStoreContract(name: string, make: () => { open: () => PersonalDictionaryStore }): void {
  describe(`PersonalDictionaryStore · ${name}`, () => {
    it("si nunca se escribió devuelve null, que no es lo mismo que una lista vacía", async () => {
      expect(await make().open().read()).toBeNull();
    });
    it("lo escrito se lee igual, también desde una instancia nueva", async () => {
      const m = make();
      await m.open().write(["tauri", "vite"]);
      expect(await m.open().read()).toEqual(["tauri", "vite"]);
    });
    it("escribir reemplaza la lista completa (incluida la vacía)", async () => {
      const m = make(); const s = m.open();
      await s.write(["a", "b"]); await s.write(["c"]);
      expect(await m.open().read()).toEqual(["c"]);
      await s.write([]);
      expect(await m.open().read()).toEqual([]);
    });
    it("conserva tildes y eñes", async () => {
      const m = make();
      await m.open().write(["canción", "ñandú"]);
      expect(await m.open().read()).toEqual(["canción", "ñandú"]);
    });
  });
}
