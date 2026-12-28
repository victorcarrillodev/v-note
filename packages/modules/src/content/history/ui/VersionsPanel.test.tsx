// T-049 (spec 015, RF-14, RF-15): panel de versiones con lista, vista previa de solo lectura y restaurar con confirmación.
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ok, err, appError } from "@vnote/shared";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { pagesEsMX } from "../../pages/i18n/es-MX";
import { pagesEn } from "../../pages/i18n/en";
import { historyEsMX } from "../i18n/es-MX";
import { historyEn } from "../i18n/en";
import type { VersionsUiPort } from "../ports/versionsUi";
import { VersionsPanel } from "./VersionsPanel";

const render = (versions: VersionsUiPort, onClose = vi.fn()) =>
  renderWithDictionaries(<VersionsPanel open onClose={onClose} pageId="p" versions={versions} />, { "es-MX": { ...pagesEsMX, ...historyEsMX }, en: { ...pagesEn, ...historyEn } });

const port = (over: Partial<VersionsUiPort> = {}): VersionsUiPort => ({
  listVersions: vi.fn(async () => [{ id: "s2", pageId: "p", createdAt: Date.UTC(2026, 11, 19, 12) }, { id: "s1", pageId: "p", createdAt: Date.UTC(2026, 11, 18, 12) }]),
  versionPreview: vi.fn(async (id: string) => (id === "s1" ? "texto de ayer" : "")),
  restoreVersion: vi.fn(async () => ok(undefined)),
  ...over,
});

describe("VersionsPanel", () => {
  it("sin versiones muestra el estado vacío", async () => {
    render(port({ listVersions: vi.fn(async () => []) }));
    expect(await screen.findByText(historyEsMX.versions.empty)).toBeTruthy();
  });

  it("lista las versiones y al elegir una muestra su vista previa de solo lectura", async () => {
    const v = port();
    render(v);
    const items = await screen.findAllByRole("listitem");
    expect(items).toHaveLength(2);
    await userEvent.click(items[1]!.querySelector("[data-row]")!);
    await waitFor(() => expect(document.querySelector("[data-version-preview]")?.textContent).toBe("texto de ayer"));
    expect(v.versionPreview).toHaveBeenCalledWith("s1");
  });

  it("restaurar pide confirmación y después llama al puerto y cierra", async () => {
    const v = port();
    const onClose = vi.fn();
    render(v, onClose);
    const items = await screen.findAllByRole("listitem");
    await userEvent.click(items[1]!.querySelector("[data-row]")!);
    await userEvent.click(await screen.findByRole("button", { name: historyEsMX.versions.restore }));
    expect(v.restoreVersion).not.toHaveBeenCalled();
    const dialog = await screen.findByRole("alertdialog").catch(() => screen.findByRole("dialog"));
    await userEvent.click([...dialog.querySelectorAll("button")].find((b) => b.textContent === historyEsMX.versions.restore)!);
    await waitFor(() => expect(v.restoreVersion).toHaveBeenCalledWith("p", "s1"));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("si la página está bloqueada, avisa y no cierra", async () => {
    const v = port({ restoreVersion: vi.fn(async () => err(appError("LOCKED", "bloqueada"))) });
    const onClose = vi.fn();
    render(v, onClose);
    const items = await screen.findAllByRole("listitem");
    await userEvent.click(items[0]!.querySelector("[data-row]")!);
    await userEvent.click(await screen.findByRole("button", { name: historyEsMX.versions.restore }));
    const dialog = await screen.findByRole("alertdialog").catch(() => screen.findByRole("dialog"));
    await userEvent.click([...dialog.querySelectorAll("button")].find((b) => b.textContent === historyEsMX.versions.restore)!);
    expect(await screen.findByText(historyEsMX.versions.locked)).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("muestra Skeleton mientras carga la lista y mientras carga la vista previa", async () => {
    type ListResult = Awaited<ReturnType<VersionsUiPort["listVersions"]>>;
    let resolveList!: (v: ListResult) => void;
    let resolvePreview!: (v: string | null) => void;
    const v = port({
      listVersions: vi.fn(() => new Promise<ListResult>((r) => { resolveList = r; })),
      versionPreview: vi.fn(() => new Promise<string | null>((r) => { resolvePreview = r; })),
    });
    render(v);
    expect(await screen.findByRole("status", { name: historyEsMX.versions.loading })).toBeTruthy();
    resolveList([{ id: "s1", pageId: "p", createdAt: Date.UTC(2026, 11, 18, 12) }]);
    const items = await screen.findAllByRole("listitem");
    await userEvent.click(items[0]!.querySelector("[data-row]")!);
    await waitFor(() => expect(document.querySelector("[data-version-preview]")?.getAttribute("aria-busy")).toBe("true"));
    resolvePreview("cargado");
    await waitFor(() => expect(document.querySelector("[data-version-preview]")?.textContent).toBe("cargado"));
  });

  it("muestra origen de equipo, chip de tipo y encabezado de origen en vista previa, y responde al teclado (RF-103, RF-111)", async () => {
    const v = port({
      listVersions: vi.fn(async () => [
        { id: "m1", pageId: "p", createdAt: Date.UTC(2026, 11, 19, 12), sourceDeviceName: "Laptop Windows", sourceKind: "sync_merge" as const },
        { id: "c1", pageId: "p", createdAt: Date.UTC(2026, 11, 18, 12), sourceDeviceName: "PC Linux", sourceKind: "conflict_resolution" as const },
      ]),
      versionPreview: vi.fn(async (id: string) => (id === "m1" ? "versión Windows" : "versión Linux")),
    });
    render(v);

    expect(await screen.findByText("Versión de Laptop Windows")).toBeTruthy();
    expect(screen.getByText(historyEsMX.versions.originMerge)).toBeTruthy();
    expect(screen.getByText("Versión de PC Linux")).toBeTruthy();
    expect(screen.getByText(historyEsMX.versions.originConflict)).toBeTruthy();

    // Selección por teclado (Enter sobre el PlainButton de la primera fila)
    const firstBtn = (await screen.findAllByRole("listitem"))[0]!.querySelector<HTMLButtonElement>("[data-row]")!;
    firstBtn.focus();
    await userEvent.keyboard("{Enter}");
    expect(firstBtn.getAttribute("aria-current")).toBe("true");
    await waitFor(() => expect(document.querySelector("[data-version-preview]")?.textContent).toBe("versión Windows"));
    const originHeader = document.querySelector("[data-version-origin]");
    expect(originHeader?.textContent).toContain("Versión de Laptop Windows · ");
  });
});
