import { afterEach, describe, expect, it, vi } from "vitest";
import { downloadText, safeDownloadName } from "./downloadText";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("safeDownloadName y downloadText (Windows/Linux)", () => {
  it("limpia caracteres prohibidos y nombres reservados de NTFS", () => {
    expect(safeDownloadName('a<b>c:d"e/f\\g|h?i*j')).toBe("a_b_c_d_e_f_g_h_i_j");
    expect(safeDownloadName("CON")).toBe("_CON");
    expect(safeDownloadName("nul.py")).toBe("_nul.py");
    expect(safeDownloadName("   ...  ")).toBe("archivo.txt");
    expect(safeDownloadName("main.py")).toBe("main.py");
  });

  it("difiere URL.revokeObjectURL para evitar cortar la descarga en WebView2", () => {
    vi.useFakeTimers();
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    const create = vi.fn(() => "blob:fake");
    const revoke = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: create, configurable: true, writable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revoke, configurable: true, writable: true });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    try {
      downloadText("CON.py", "print(1)");

      expect(create).toHaveBeenCalledOnce();
      expect(click).toHaveBeenCalledOnce();
      expect(revoke).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1000);
      expect(revoke).toHaveBeenCalledWith("blob:fake");
    } finally {
      Object.defineProperty(URL, "createObjectURL", { value: origCreate, configurable: true, writable: true });
      Object.defineProperty(URL, "revokeObjectURL", { value: origRevoke, configurable: true, writable: true });
    }
  });
});
