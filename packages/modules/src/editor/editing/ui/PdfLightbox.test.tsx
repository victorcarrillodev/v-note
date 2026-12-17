import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TooltipProvider } from "@vnote/shared/design";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { isPdfFile } from "./PdfViewButton";
import { PdfLightbox } from "./PdfLightbox";

const { destroy, renderPage, getPage } = vi.hoisted(() => {
  const destroy = vi.fn().mockResolvedValue(undefined);
  const renderPage = vi.fn(() => ({ cancel: vi.fn(), promise: Promise.resolve() }));
  const getPage = vi.fn().mockResolvedValue({
    getViewport: () => ({ width: 200, height: 300 }),
    render: renderPage,
  });
  return { destroy, renderPage, getPage };
});

vi.mock("@vnote/modules/content/ui", async (orig) => {
  const actual = await orig<typeof import("@vnote/modules/content/ui")>();
  return {
    ...actual,
    openPdf: vi.fn().mockResolvedValue({ numPages: 2, getPage, loadingTask: { destroy } }),
  };
});

describe("isPdfFile", () => {
  it("detecta PDFs por nombre o URL", () => {
    expect(isPdfFile("apuntes.PDF", "asset:abc")).toBe(true);
    expect(isPdfFile("", "https://ejemplo.test/guia.pdf?v=1")).toBe(true);
    expect(isPdfFile("foto.png", "asset:abc")).toBe(false);
  });
});

describe("PdfLightbox", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("carga el PDF, navega entre páginas y se cierra con Escape", async () => {
    const onClose = vi.fn();
    const assets = {
      get: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3])),
      put: vi.fn(),
      has: vi.fn(),
      delete: vi.fn(),
      list: vi.fn(),
    } as never;

    const hash = "a".repeat(64);
    await renderWithI18n(
      <TooltipProvider>
        <PdfLightbox target={{ url: `asset:${hash}`, name: "manual.pdf", caption: "Manual" }} assets={assets} onClose={onClose} />
      </TooltipProvider>,
    );

    expect(await screen.findByText("1 / 2")).toBeTruthy();
    expect(screen.getByText("Manual")).toBeTruthy();
    await waitFor(() => expect(getPage).toHaveBeenCalledWith(1));

    await userEvent.keyboard("{ArrowRight}");
    expect(await screen.findByText("2 / 2")).toBeTruthy();
    await waitFor(() => expect(getPage).toHaveBeenCalledWith(2));

    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
