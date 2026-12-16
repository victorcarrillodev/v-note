import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { editorEsMX } from "../i18n/es-MX";
import { editorEn } from "../i18n/en";
import { ShortcutInlineView } from "./ShortcutInline";

const render = (ui: React.ReactElement) =>
  renderWithDictionaries(ui, { "es-MX": editorEsMX, en: editorEn });

describe("ShortcutInlineView", () => {
  it("dibuja cada tecla individualmente separada por '+'", async () => {
    await render(<ShortcutInlineView keys="Ctrl+Shift+P" editable={true} onChange={() => {}} />);
    expect(screen.getByText("Ctrl").tagName).toBe("KBD");
    expect(screen.getByText("Shift").tagName).toBe("KBD");
    expect(screen.getByText("P").tagName).toBe("KBD");
    expect(screen.getAllByText("+")).toHaveLength(2);
  });

  it("permite editar al hacer clic y confirma con Enter", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    await render(<ShortcutInlineView keys="Ctrl+K" editable={true} onChange={onChange} />);

    await user.click(screen.getByRole("button", { name: "Editar atajo de teclado" }));
    const input = screen.getByRole("textbox", { name: "Combinación de teclas" });
    await user.clear(input);
    await user.type(input, "Alt+F4{Enter}");

    expect(onChange).toHaveBeenLastCalledWith("Alt+F4");
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
