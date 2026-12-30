import { describe, it, expect, vi, beforeEach } from "vitest";
import { useState } from "react";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { AccentPicker } from "./AccentPicker";
import { Dialog } from "./Dialog";
import { Drawer } from "./Drawer";
import { Popover } from "./Popover";
import { SidePanel } from "./SidePanel";
import { TooltipProvider } from "./Tooltip";
import { ColorInput } from "./controls";
import type { CustomAccent } from "../accents";

const dict = {
  "es-MX": {
    shell: { close: "Cerrar" },
    dialog: {
      discardTitle: "¿Descartar los cambios?",
      discardBody: "Hay cambios sin guardar que se perderán.",
      discard: "Descartar cambios",
      keepEditing: "Seguir editando",
    },
    pageOptions: {
      default: "Predeterminado",
      page: { accent: "Color de acento" },
      accent: {
        tabs: { vivid: "Vivos", pastel: "Pastel", gradient: "Degradados", neutral: "Grises", mine: "Míos" },
        vivid: "Vivo",
        pastel: "Pastel",
        gradient: "Degradado",
        neutral: "Gris",
        mine: "Color propio",
        noneSaved: "Aún no tienes colores propios.",
        color1: "Color",
        color2: "Segundo color",
        gradientOn: "Degradado",
        save: "Guardar y usar",
        remove: "Eliminar este color",
        name: "Nombre",
        namePlaceholder: "Nombre (opcional)…",
        edit: "Editar",
        saveChanges: "Guardar cambios",
        cancelEdit: "Cancelar",
        maxReached: "Alcanzaste el límite de {{max}} colores propios.",
      },
    },
    color: { open: "Elegir {{label}}", hex: "Hex", invalid: "Usa formato #RRGGBB" },
  },
};

function DrawerWithAccentPicker({
  modal,
  onAccentChange,
}: {
  modal: boolean;
  onAccentChange: (v: CustomAccent | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  const [accent, setAccent] = useState<CustomAccent | undefined>(undefined);
  return (
    <TooltipProvider>
      <button type="button" data-page-options-trigger onClick={() => setOpen((o) => !o)}>
        Opciones de la página
      </button>
      <Drawer
        open={open}
        onOpenChange={setOpen}
        title="Opciones de la página"
        size="m"
        modal={modal}
        keepOpenOn="[data-page-options-trigger]"
      >
        <AccentPicker
          value={accent}
          onChange={(v) => {
            setAccent(v);
            onAccentChange(v);
          }}
        />
      </Drawer>
    </TooltipProvider>
  );
}

function PopoverWithAccentPicker({
  onAccentChange,
}: {
  onAccentChange: (v: CustomAccent | undefined) => void;
}) {
  const [accent, setAccent] = useState<CustomAccent | undefined>(undefined);
  return (
    <TooltipProvider>
      <Popover wide trigger={<button type="button">Color de etiqueta</button>}>
        <AccentPicker
          value={accent}
          onChange={(v) => {
            setAccent(v);
            onAccentChange(v);
          }}
        />
      </Popover>
    </TooltipProvider>
  );
}

function DialogWithColorInput({ dirty }: { dirty: boolean }) {
  const [open, setOpen] = useState(false);
  const [color, setColor] = useState("#2563eb");
  return (
    <TooltipProvider>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir diálogo
      </button>
      <Dialog open={open} onOpenChange={setOpen} title="Editar" dirty={dirty}>
        <ColorInput label="Color" value={color} onChange={setColor} />
        <output data-testid="dialog-color">{color}</output>
      </Dialog>
    </TooltipProvider>
  );
}

function SidePanelWithColorInput() {
  const [open, setOpen] = useState(false);
  const [color, setColor] = useState("#2563eb");
  return (
    <TooltipProvider>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir panel lateral
      </button>
      <SidePanel open={open} onClose={() => setOpen(false)} title="Portada">
        <ColorInput label="Color" value={color} onChange={setColor} />
        <output data-testid="sidepanel-color">{color}</output>
      </SidePanel>
    </TooltipProvider>
  );
}

describe("ColorInput / AccentPicker dentro de Drawer y otros overlays (Spec 018 §7, RF-94..RF-96)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("Drawer modal={false}: el popover queda en capa superior al Drawer, cambiar c1/c2 por predefinido y hex actualiza muestra y vista previa y Guardar y usar aplica el color", async () => {
    const user = userEvent.setup();
    const onAccentChange = vi.fn();
    await renderWithDictionaries(<DrawerWithAccentPicker modal={false} onAccentChange={onAccentChange} />, dict);

    await user.click(screen.getByRole("button", { name: "Opciones de la página" }));
    const drawer = await screen.findByRole("dialog", { name: "Opciones de la página" });
    await user.click(within(drawer).getByRole("tab", { name: "Míos" }));

    // Color 1: abrir popover y comprobar capa por encima de --z-dialog
    const c1Btn = within(drawer).getByRole("button", { name: "Elegir Color" });
    await user.click(c1Btn);
    const pop = document.querySelector<HTMLElement>("[data-pop]")!;
    expect(pop).toBeInTheDocument();
    expect(drawer.className).toContain("z-[var(--z-dialog)]");
    expect(pop.className).toContain("z-[calc(var(--z-dialog)+5)]");
    expect(pop.className).toContain("max-h-[var(--radix-popover-content-available-height)]");
    expect(pop.className).toContain("overflow-y-auto");

    await user.click(within(pop).getByRole("button", { name: "#ef4444" }));
    expect(screen.getByRole("dialog", { name: "Opciones de la página" })).toBeInTheDocument();
    expect(c1Btn.style.background).toBe("rgb(239, 68, 68)");
    expect(drawer.querySelector<HTMLElement>("[data-accent-preview]")?.style.background).toBe("rgb(239, 68, 68)");

    const hex1 = within(pop).getByLabelText("Hex");
    await user.clear(hex1);
    await user.type(hex1, "#112233");
    expect(screen.getByRole("dialog", { name: "Opciones de la página" })).toBeInTheDocument();
    expect(c1Btn.style.background).toBe("rgb(17, 34, 51)");
    expect(drawer.querySelector<HTMLElement>("[data-accent-preview]")?.style.background).toBe("rgb(17, 34, 51)");

    // Activar degradado mientras el popover de c1 está abierto: cierra popover, mantiene Drawer, activa checkbox
    await user.click(within(drawer).getByRole("checkbox", { name: "Degradado" }));
    expect(screen.getByRole("dialog", { name: "Opciones de la página" })).toBeInTheDocument();
    const c2Btn = within(drawer).getByRole("button", { name: "Elegir Segundo color" });

    // Color 2: predefinido y hex
    await user.click(c2Btn);
    const pop2 = document.querySelector<HTMLElement>("[data-pop]")!;
    await user.click(within(pop2).getByRole("button", { name: "#22c55e" }));
    expect(screen.getByRole("dialog", { name: "Opciones de la página" })).toBeInTheDocument();
    expect(c2Btn.style.background).toBe("rgb(34, 197, 94)");

    const hex2 = within(pop2).getByLabelText("Hex");
    await user.clear(hex2);
    await user.type(hex2, "#445566");
    expect(c2Btn.style.background).toBe("rgb(68, 85, 102)");
    expect(drawer.querySelector<HTMLElement>("[data-accent-preview]")?.style.background).toContain("linear-gradient");

    // Guardar y usar con el popover aún abierto debe aplicar el color
    await user.click(within(drawer).getByRole("button", { name: "Guardar y usar" }));
    expect(onAccentChange).toHaveBeenCalledWith("#112233~#445566");
  });

  it("Drawer modal={false}: Escape con el popover de color abierto cierra solo el popover y devuelve el foco al disparador", async () => {
    const user = userEvent.setup();
    await renderWithDictionaries(<DrawerWithAccentPicker modal={false} onAccentChange={vi.fn()} />, dict);

    await user.click(screen.getByRole("button", { name: "Opciones de la página" }));
    const drawer = await screen.findByRole("dialog", { name: "Opciones de la página" });
    await user.click(within(drawer).getByRole("tab", { name: "Míos" }));

    const c1Btn = within(drawer).getByRole("button", { name: "Elegir Color" });
    await user.click(c1Btn);
    const hexInput = await screen.findByLabelText("Hex");
    await user.click(hexInput);
    expect(hexInput).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Hex")).toBeNull();
    expect(screen.getByRole("dialog", { name: "Opciones de la página" })).toBeInTheDocument();
    expect(c1Btn).toHaveFocus();
  });

  it("Drawer modal={true}: permite cambiar color con predefinido y hex sin cerrar el Drawer y Escape cierra solo el popover", async () => {
    const user = userEvent.setup();
    const onAccentChange = vi.fn();
    await renderWithDictionaries(<DrawerWithAccentPicker modal={true} onAccentChange={onAccentChange} />, dict);

    await user.click(screen.getByRole("button", { name: "Opciones de la página" }));
    const drawer = await screen.findByRole("dialog", { name: "Opciones de la página" });
    await user.click(within(drawer).getByRole("tab", { name: "Míos" }));

    const c1Btn = within(drawer).getByRole("button", { name: "Elegir Color" });
    await user.click(c1Btn);
    await user.click(await screen.findByRole("button", { name: "#ef4444" }));
    const hexInput = screen.getByLabelText("Hex");
    await user.clear(hexInput);
    await user.type(hexInput, "#abcdef");
    expect(c1Btn.style.background).toBe("rgb(171, 205, 239)");

    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Hex")).toBeNull();
    expect(screen.getByRole("dialog", { name: "Opciones de la página" })).toBeInTheDocument();
    expect(c1Btn).toHaveFocus();
  });

  it("Popover anidado (etiquetas/espacios/stickies): cambiar color en Míos mantiene abierto el Popover padre y aplica Guardar y usar", async () => {
    const user = userEvent.setup();
    const onAccentChange = vi.fn();
    await renderWithDictionaries(<PopoverWithAccentPicker onAccentChange={onAccentChange} />, dict);

    await user.click(screen.getByRole("button", { name: "Color de etiqueta" }));
    await user.click(await screen.findByRole("tab", { name: "Míos" }));

    const c1Btn = screen.getByRole("button", { name: "Elegir Color" });
    await user.click(c1Btn);
    await user.click(await screen.findByRole("button", { name: "#ef4444" }));
    expect(c1Btn).toBeInTheDocument();
    expect(c1Btn.style.background).toBe("rgb(239, 68, 68)");

    const hexInput = screen.getByLabelText("Hex");
    await user.clear(hexInput);
    await user.type(hexInput, "#123456");

    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Hex")).toBeNull();
    expect(c1Btn).toBeInTheDocument();
    expect(c1Btn).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Guardar y usar" }));
    expect(onAccentChange).toHaveBeenCalledWith("#123456");
  });

  it("Dialog dirty={true}: abrir ColorInput, cambiar color y cerrar con Escape no dispara confirmación de descarte", async () => {
    const user = userEvent.setup();
    await renderWithDictionaries(<DialogWithColorInput dirty={true} />, dict);

    await user.click(screen.getByRole("button", { name: "Abrir diálogo" }));
    const dlg = await screen.findByRole("dialog", { name: "Editar" });

    const colorBtn = within(dlg).getByRole("button", { name: "Elegir Color" });
    await user.click(colorBtn);
    await user.click(await screen.findByRole("button", { name: "#22c55e" }));
    expect(screen.getByTestId("dialog-color")).toHaveTextContent("#22c55e");

    const hexInput = screen.getByLabelText("Hex");
    await user.clear(hexInput);
    await user.type(hexInput, "#00ff88");
    expect(screen.getByTestId("dialog-color")).toHaveTextContent("#00ff88");

    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Hex")).toBeNull();
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("dialog", { name: "Editar" })).toBeInTheDocument();
    expect(colorBtn).toHaveFocus();
  });

  it("Dialog dirty={true}: clic en el velo con ColorInput abierto no dispara confirmación de descarte", async () => {
    const user = userEvent.setup();
    await renderWithDictionaries(<DialogWithColorInput dirty={true} />, dict);

    await user.click(screen.getByRole("button", { name: "Abrir diálogo" }));
    const dlg = await screen.findByRole("dialog", { name: "Editar" });
    await user.click(within(dlg).getByRole("button", { name: "Elegir Color" }));
    await screen.findByLabelText("Hex");

    const overlay = document.querySelector<HTMLElement>("[data-dialog-overlay]")!;
    await user.pointer({ keys: "[MouseLeft]", target: overlay });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.getByRole("dialog", { name: "Editar" })).toBeInTheDocument();
  });

  it("SidePanel: abrir ColorInput, cambiar color y cerrar con Escape mantiene abierto el SidePanel", async () => {
    const user = userEvent.setup();
    await renderWithDictionaries(<SidePanelWithColorInput />, dict);

    await user.click(screen.getByRole("button", { name: "Abrir panel lateral" }));
    const panel = await screen.findByRole("complementary", { name: "Portada" });

    const colorBtn = within(panel).getByRole("button", { name: "Elegir Color" });
    await user.click(colorBtn);
    await user.click(await screen.findByRole("button", { name: "#ef4444" }));
    expect(screen.getByTestId("sidepanel-color")).toHaveTextContent("#ef4444");

    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Hex")).toBeNull();
    expect(screen.getByRole("complementary", { name: "Portada" })).toBeInTheDocument();
    expect(colorBtn).toHaveFocus();
  });

  it("ColorInput: acepta hex sin # y con espacios (normalizado a minúsculas) y Enter con hex válido cierra el popover", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    function Harness() {
      const [color, setColor] = useState("#2563eb");
      return (
        <TooltipProvider>
          <ColorInput label="Color" value={color} onChange={(v) => { setColor(v); onChange(v); }} />
        </TooltipProvider>
      );
    }
    await renderWithDictionaries(<Harness />, dict);

    const trigger = screen.getByRole("button", { name: "Elegir Color" });
    expect(trigger).not.toHaveAttribute("title");
    expect(trigger.className).toContain("border-[var(--c-border-control)]");

    await user.click(trigger);
    const hexInput = await screen.findByLabelText("Hex");
    expect(hexInput).toHaveAttribute("placeholder", "#RRGGBB");

    const preset = screen.getByRole("button", { name: "#ef4444" });
    expect(preset.className).toContain("aria-pressed:outline-[var(--c-text)]");
    expect(preset.className).not.toContain("ring-[var(--c-accent)]");

    await user.clear(hexInput);
    await user.type(hexInput, "  AbCdEf ");
    expect(onChange).toHaveBeenLastCalledWith("#abcdef");
    expect(trigger.style.background).toBe("rgb(171, 205, 239)");
    expect(hexInput).not.toHaveAttribute("aria-invalid");

    await user.keyboard("{Enter}");
    expect(screen.queryByLabelText("Hex")).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("ColorInput: hex inválido muestra alerta accesible, no cierra con Enter y se restablece al cerrar y reabrir", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    await renderWithDictionaries(
      <TooltipProvider>
        <ColorInput label="Color" value="#2563eb" onChange={onChange} />
      </TooltipProvider>,
      dict,
    );

    const trigger = screen.getByRole("button", { name: "Elegir Color" });
    await user.click(trigger);
    const hexInput = await screen.findByLabelText("Hex");

    await user.clear(hexInput);
    await user.type(hexInput, "#123");
    expect(onChange).not.toHaveBeenCalled();
    expect(hexInput).toHaveAttribute("aria-invalid", "true");
    expect(hexInput.className).toContain("border-[var(--c-danger)]");

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Usa formato #RRGGBB");
    expect(hexInput).toHaveAttribute("aria-describedby", alert.id);

    // Enter con valor inválido no cierra el popover
    await user.keyboard("{Enter}");
    expect(screen.getByLabelText("Hex")).toBeInTheDocument();

    // Al cerrar y reabrir se restablece al valor válido actual
    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("Hex")).toBeNull();

    await user.click(trigger);
    const reopened = await screen.findByLabelText("Hex");
    expect(reopened).toHaveValue("#2563eb");
    expect(reopened).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("AccentPicker vista previa incluye borde de control y Popover anidado cierra solo el hijo al clicar en el padre", async () => {
    const user = userEvent.setup();
    const onAccentChange = vi.fn();
    await renderWithDictionaries(<PopoverWithAccentPicker onAccentChange={onAccentChange} />, dict);

    await user.click(screen.getByRole("button", { name: "Color de etiqueta" }));
    await user.click(await screen.findByRole("tab", { name: "Míos" }));

    const preview = document.querySelector<HTMLElement>("[data-accent-preview]")!;
    expect(preview.className).toContain("border-[var(--c-border-control)]");

    const c1Btn = screen.getByRole("button", { name: "Elegir Color" });
    await user.click(c1Btn);
    await screen.findByLabelText("Hex");

    // Clic en el checkbox del Popover padre cierra el ColorInput hijo pero mantiene abierto el Popover padre
    await user.click(screen.getByRole("checkbox", { name: "Degradado" }));
    expect(screen.queryByLabelText("Hex")).toBeNull();
    expect(screen.getByRole("button", { name: "Elegir Segundo color" })).toBeInTheDocument();
  });

  it("ColorInput dentro de Drawer: escribir # con AltGr+3 (Ctrl+Alt en Windows) no cierra el Drawer ni el popover", async () => {
    const user = userEvent.setup();
    const onAccentChange = vi.fn();
    await renderWithDictionaries(<DrawerWithAccentPicker modal={false} onAccentChange={onAccentChange} />, dict);

    await user.click(screen.getByRole("button", { name: "Opciones de la página" }));
    const drawer = await screen.findByRole("dialog", { name: "Opciones de la página" });
    await user.click(within(drawer).getByRole("tab", { name: "Míos" }));
    await user.click(within(drawer).getByRole("button", { name: "Elegir Color" }));
    const hexInput = await screen.findByLabelText("Hex");
    await user.clear(hexInput);

    const altGrHash = new KeyboardEvent("keydown", { key: "#", code: "Digit3", ctrlKey: true, altKey: true, bubbles: true, cancelable: true });
    Object.defineProperty(altGrHash, "getModifierState", { value: (k: string) => k === "AltGraph" });
    hexInput.dispatchEvent(altGrHash);
    expect(altGrHash.defaultPrevented).toBe(false);
    await user.type(hexInput, "#00aa55");

    expect(screen.getByRole("dialog", { name: "Opciones de la página" })).toBeInTheDocument();
    expect(hexInput).toHaveValue("#00aa55");
  });
});
