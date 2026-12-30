// Pruebas de componente para WorkspaceLauncher (RF-1 a RF-7, incluyendo compatibilidad Windows e i18n).
import { describe, it, expect, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { defaultBindings } from "@vnote/modules/settings";
import { renderWithI18n } from "../testSupport/renderWithI18n";
import { WorkspaceLauncher } from "./WorkspaceLauncher";

async function seriousA11yViolations(root: Element) {
  const r = await axe.run(root, {
    rules: { "color-contrast": { enabled: false } },
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
  });
  return r.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.html.slice(0, 120)) }));
}

const NOW = 1_700_000_000_000;

function makeRecentPages() {
  return [
    { id: "p1", title: "C:\\Apuntes\\redes.md", icon: "📝", kind: "note" as const, updatedAt: NOW - 5 * 60_000 },
    { id: "p2", title: "", icon: null, kind: "note" as const, updatedAt: NOW - 2 * 3_600_000 },
    { id: "p3", title: "Tablero de entregas", icon: "📋", kind: "board" as const, updatedAt: NOW - 3 * 86_400_000 },
  ];
}

function makeProps(overrides: Partial<Parameters<typeof WorkspaceLauncher>[0]> = {}) {
  return {
    workspaceName: "Sistemas Computacionales",
    recentPages: makeRecentPages(),
    now: NOW,
    bindings: defaultBindings(),
    platform: "other" as const,
    onOpenSearch: vi.fn(),
    onOpenPage: vi.fn(),
    onCreatePage: vi.fn(),
    onCreateDatabase: vi.fn(),
    onCreateBoard: vi.fn(),
    ...overrides,
  };
}

describe("WorkspaceLauncher", () => {
  it("RF-1: muestra el nombre del espacio como encabezado y un texto guía", async () => {
    const props = makeProps({ workspaceName: "Apuntes de Redes" });
    const { container } = await renderWithI18n(<WorkspaceLauncher {...props} />);

    const heading = screen.getByRole("heading", { name: "Apuntes de Redes" });
    expect(heading).toBeInTheDocument();

    const paragraphs = [...container.querySelectorAll("p")].map((p) => p.textContent?.trim() ?? "").filter(Boolean);
    expect(paragraphs.length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/\blauncher\./);
  });

  it("RF-2: botón de búsqueda rápida muestra Ctrl+K en Windows/Linux (other), ⌘K en macOS y llama a onOpenSearch", async () => {
    const user = userEvent.setup();
    const winProps = makeProps({ platform: "other" });
    const { unmount } = await renderWithI18n(<WorkspaceLauncher {...winProps} />);

    const winSearch = screen.getByRole("button", { name: /buscar/i });
    expect(winSearch).toHaveTextContent("Ctrl+K");
    expect(winSearch.textContent).not.toContain("⌘");

    await user.click(winSearch);
    expect(winProps.onOpenSearch).toHaveBeenCalledTimes(1);

    unmount();

    const macProps = makeProps({ platform: "mac" });
    await renderWithI18n(<WorkspaceLauncher {...macProps} />);
    const macSearch = screen.getByRole("button", { name: /buscar/i });
    expect(macSearch).toHaveTextContent("⌘K");
    expect(macSearch.textContent).not.toContain("Ctrl+");
  });

  it("RF-3: botones de creación rápida disparan sus callbacks y los opcionales solo se muestran si se pasan", async () => {
    const user = userEvent.setup();
    const baseProps = makeProps();
    const { unmount } = await renderWithI18n(<WorkspaceLauncher {...baseProps} />);

    const actions = within(screen.getByRole("group", { name: /acciones rápidas/i }));

    await user.click(actions.getByRole("button", { name: /nueva página/i }));
    expect(baseProps.onCreatePage).toHaveBeenCalledTimes(1);

    await user.click(actions.getByRole("button", { name: /base de datos/i }));
    expect(baseProps.onCreateDatabase).toHaveBeenCalledTimes(1);

    await user.click(actions.getByRole("button", { name: /nuevo tablero/i }));
    expect(baseProps.onCreateBoard).toHaveBeenCalledTimes(1);

    expect(actions.queryByRole("button", { name: /sticky|nota adhesiva/i })).toBeNull();
    expect(actions.queryByRole("button", { name: /captura rápida/i })).toBeNull();

    unmount();

    const onCreateSticky = vi.fn();
    const onOpenCapture = vi.fn();
    await renderWithI18n(<WorkspaceLauncher {...makeProps({ onCreateSticky, onOpenCapture })} />);

    const actionsWithOptional = within(screen.getByRole("group", { name: /acciones rápidas/i }));
    await user.click(actionsWithOptional.getByRole("button", { name: /sticky|nota adhesiva/i }));
    expect(onCreateSticky).toHaveBeenCalledTimes(1);

    await user.click(actionsWithOptional.getByRole("button", { name: /captura rápida/i }));
    expect(onOpenCapture).toHaveBeenCalledTimes(1);
  });

  it("RF-4: renderiza páginas recientes (título o «Sin título», tiempo relativo) y abre al hacer clic y con Enter", async () => {
    const user = userEvent.setup();
    const props = makeProps();
    await renderWithI18n(<WorkspaceLauncher {...props} />);

    const winPageBtn = screen.getByRole("button", { name: /C:\\Apuntes\\redes\.md/i });
    expect(winPageBtn).toBeInTheDocument();
    expect(winPageBtn).toHaveTextContent(/5\s*min/i);

    const untitledBtn = screen.getByRole("button", { name: /Sin título/i });
    expect(untitledBtn).toBeInTheDocument();
    expect(untitledBtn).toHaveTextContent(/2\s*h/i);

    await user.click(winPageBtn);
    expect(props.onOpenPage).toHaveBeenCalledWith("p1");

    untitledBtn.focus();
    await user.keyboard("{Enter}");
    expect(props.onOpenPage).toHaveBeenCalledWith("p2");
  });

  it("RF-4: sin páginas recientes no renderiza lista de recientes y muestra una guía vacía discreta", async () => {
    const { container } = await renderWithI18n(<WorkspaceLauncher {...makeProps({ recentPages: [] })} />);

    expect(screen.queryByRole("list", { name: /recientes/i })).toBeNull();
    expect(container.textContent).toMatch(/aún no hay páginas|todavía no hay páginas|sin páginas|crea tu primera|crea la primera|empieza/i);
  });

  it("RF-5 y RF-7 (Windows): con platform='other' todos los atajos usan Ctrl+…, nunca ⌘, respetan bindings personalizados y omiten null", async () => {
    const defaultProps = makeProps({ platform: "other" });
    const { container, unmount } = await renderWithI18n(<WorkspaceLauncher {...defaultProps} />);

    const text = container.textContent ?? "";
    expect(text).toContain("Ctrl+K");
    expect(text).toContain("Ctrl+Alt+N");
    expect(text).toMatch(/Ctrl\+(Mayús|Shift)\+F/);
    expect(text).not.toContain("⌘");
    expect(text).not.toContain("⌥");

    unmount();

    const customBindings = {
      ...defaultBindings(),
      "palette.open": "Mod+P",
      "page.new": "Mod+Alt+M",
      "capture.open": null,
    };
    const customRender = await renderWithI18n(
      <WorkspaceLauncher {...makeProps({ platform: "other", bindings: customBindings })} />,
    );
    const customText = customRender.container.textContent ?? "";
    expect(customText).toContain("Ctrl+P");
    expect(customText).toContain("Ctrl+Alt+M");
    expect(customText).not.toContain("Ctrl+Mayús+Espacio");
    expect(customText).not.toContain("Ctrl+Shift+Space");
    expect(customText).not.toContain("⌘");
  });

  it("RF-7 (AltGr en Windows): keydown con Ctrl+Alt + AltGraph NO dispara onOpenSearch ni onCreatePage", async () => {
    const props = makeProps({ platform: "other" });
    const { container } = await renderWithI18n(<WorkspaceLauncher {...props} />);

    const ev = new KeyboardEvent("keydown", {
      key: "@",
      code: "Digit2",
      ctrlKey: true,
      altKey: true,
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(ev, "getModifierState", {
      value: (k: string) => k === "AltGraph",
    });

    container.firstElementChild?.dispatchEvent(ev);
    window.dispatchEvent(ev);

    expect(props.onOpenSearch).not.toHaveBeenCalled();
    expect(props.onCreatePage).not.toHaveBeenCalled();
    expect(props.onCreateDatabase).not.toHaveBeenCalled();
    expect(props.onCreateBoard).not.toHaveBeenCalled();
  });

  it("RF-6 (i18n en inglés): renderizado en 'en' muestra textos en inglés y sin claves launcher. sin traducir", async () => {
    const props = makeProps({ platform: "other" });
    const { container } = await renderWithI18n(<WorkspaceLauncher {...props} />, "en");

    const text = container.textContent ?? "";
    const actions = within(screen.getByRole("group", { name: /quick actions/i }));
    expect(screen.getByRole("heading", { name: props.workspaceName })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /search/i })).toBeInTheDocument();
    expect(actions.getByRole("button", { name: /new page/i })).toBeInTheDocument();
    expect(actions.getByRole("button", { name: /new database/i })).toBeInTheDocument();
    expect(actions.getByRole("button", { name: /new board/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /untitled/i })).toBeInTheDocument();

    expect(text).toContain("Ctrl+Shift+F");
    expect(text).not.toContain("Mayús");
    expect(text).not.toContain("Sin título");
    expect(text).not.toContain("Nueva página");
    expect(text).not.toMatch(/\blauncher\./);
  });

  it("RF-6 (accesibilidad axe-core): 0 infracciones graves o críticas con recientes y en estado vacío", async () => {
    const { container, rerender } = await renderWithI18n(
      <main>
        <WorkspaceLauncher {...makeProps({ onCreateSticky: vi.fn(), onOpenCapture: vi.fn() })} />
      </main>,
    );
    expect(await seriousA11yViolations(container)).toEqual([]);

    rerender(
      <main>
        <WorkspaceLauncher {...makeProps({ recentPages: [] })} />
      </main>,
    );
    expect(await seriousA11yViolations(container)).toEqual([]);
  });
});
