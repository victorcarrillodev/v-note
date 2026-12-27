// T-129: el HTML pegado se sanea antes de llegar al documento; sin HTML se usa el comportamiento normal.
import { describe, it, expect, vi } from "vitest";
import { handlePaste } from "./pasteHandler";

const paste = (data: Record<string, string>, files: { name: string }[] = []) => {
  const event = { clipboardData: { getData: (t: string) => data[t] ?? "", files }, preventDefault: vi.fn() } as unknown as ClipboardEvent;
  const spies = { pasteHTML: vi.fn(), pasteText: vi.fn(), defaultPasteHandler: vi.fn().mockReturnValue(true), failed: vi.fn() };
  const result = handlePaste({ event, editor: spies, defaultPasteHandler: spies.defaultPasteHandler }, spies.failed);
  return { ...spies, result };
};

describe("handlePaste", () => {
  it("sanea el HTML antes de insertarlo y consume el evento", () => {
    const r = paste({ "text/html": '<p>hola</p><script>alert(1)</script><img src=x onerror=alert(1)>' });
    expect(r.result).toBe(true);
    expect(r.defaultPasteHandler).not.toHaveBeenCalled();
    expect(r.pasteHTML).toHaveBeenCalledTimes(1);
    const inserted = r.pasteHTML.mock.calls[0]![0] as string;
    expect(inserted).toContain("hola");
    expect(inserted).not.toMatch(/script|onerror/i);
  });
  it("sin HTML delega en el manejador por defecto (texto plano o archivos)", () => {
    const r = paste({ "text/plain": "solo texto" });
    expect(r.result).toBe(true);
    expect(r.defaultPasteHandler).toHaveBeenCalledTimes(1);
    expect(r.pasteHTML).not.toHaveBeenCalled();
  });
  it("si el HTML queda vacío tras sanear, pega el texto plano", () => {
    const r = paste({ "text/html": "<script>alert(1)</script>", "text/plain": "legible" });
    expect(r.result).toBe(true);
    expect(r.pasteHTML).not.toHaveBeenCalled();
    expect(r.pasteText).toHaveBeenCalledWith("legible");
    expect(r.failed).not.toHaveBeenCalled();
  });
  it("si no queda nada que pegar, avisa y consume el evento (spec 018, RF-23)", () => {
    const r = paste({ "text/html": "<script>alert(1)</script>" });
    expect(r.result).toBe(true);
    expect(r.pasteHTML).not.toHaveBeenCalled();
    expect(r.failed).toHaveBeenCalledTimes(1);
  });
  it("con archivos en el portapapeles delega (imágenes pegadas)", () => {
    expect(paste({ "text/html": "<img src=x>" }, [{ name: "a.png" }]).defaultPasteHandler).toHaveBeenCalled();
  });
  it("con el formato interno presente nunca delega, tampoco con archivos (spec 018, RF-21)", () => {
    const raw = { "blocknote/html": '<embed src="javascript:x">', "text/plain": "x" };
    for (const files of [[], [{ name: "a.png" }]]) {
      const r = paste(raw, files);
      expect(r.defaultPasteHandler).not.toHaveBeenCalled();
      expect(r.pasteText).toHaveBeenCalledWith("x");
    }
  });
});
