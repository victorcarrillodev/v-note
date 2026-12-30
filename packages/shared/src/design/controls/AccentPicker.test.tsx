import { useState } from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, within, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { AccentPicker } from "./AccentPicker";
import { TooltipProvider } from "./Tooltip";
import { MAX_SAVED_ACCENTS, NEUTRAL_ACCENTS, VIVID_ACCENTS, type CustomAccent } from "../accents";
import { SAVED_ACCENTS_KEY, addSavedAccent, loadSavedAccents, saveSavedAccents } from "../savedAccents";

const dict = {
  "es-MX": {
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
    stickies: {
      style: { label: "Estilo de color", fill: "Lleno", panel: "Con panel" },
    },
    color: { open: "Elegir {{label}}", hex: "Hex", invalid: "Usa formato #RRGGBB" },
  },
};

const renderPicker = (ui: Parameters<typeof renderWithDictionaries>[0]) =>
  renderWithDictionaries(<TooltipProvider>{ui}</TooltipProvider>, dict);

describe("AccentPicker (T-089, T-090, RF-88, RF-92)", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("muestra las 5 pestañas, navegación por flechas y soporte de colorStyle", async () => {
    const onChange = vi.fn();
    const onColorStyleChange = vi.fn();
    await renderPicker(
      <AccentPicker
        value={VIVID_ACCENTS[0]}
        onChange={onChange}
        allowDefault={false}
        colorStyle="fill"
        onColorStyleChange={onColorStyleChange}
      />,
    );

    expect(screen.queryByRole("radio", { name: "Predeterminado" })).toBeNull();
    expect(screen.getAllByRole("tab")).toHaveLength(5);
    expect(within(screen.getByRole("radiogroup", { name: "Vivos" })).getAllByRole("radio")).toHaveLength(84);
    expect(within(screen.getByRole("radiogroup", { name: "Estilo de color" })).getAllByRole("radio")).toHaveLength(2);

    const first = screen.getByRole("radio", { name: "Vivo 1" });
    first.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenCalledWith(VIVID_ACCENTS[1]);

    await userEvent.click(screen.getByRole("tab", { name: "Grises" }));
    expect(within(screen.getByRole("radiogroup", { name: "Grises" })).getAllByRole("radio")).toHaveLength(84);
    await userEvent.click(screen.getByRole("radio", { name: "Gris 1" }));
    expect(onChange).toHaveBeenCalledWith(NEUTRAL_ACCENTS[0]);

    await userEvent.click(screen.getByRole("radio", { name: "Con panel" }));
    expect(onColorStyleChange).toHaveBeenCalledWith("panel");
  });

  it("guarda un color propio con nombre, lo edita y lo elimina sin llamar onChange (RF-88)", async () => {
    const onChange = vi.fn();
    function Harness() {
      const [value, setValue] = useState<string | undefined>(undefined);
      return <AccentPicker value={value} onChange={(v) => { onChange(v); setValue(v); }} />;
    }
    await renderPicker(<Harness />);

    await userEvent.click(screen.getByRole("tab", { name: "Míos" }));
    await userEvent.type(screen.getByLabelText("Nombre"), "Estudio");
    await userEvent.click(screen.getByRole("button", { name: "Guardar y usar" }));

    const saved = loadSavedAccents();
    expect(saved).toHaveLength(1);
    expect(saved[0]!.name).toBe("Estudio");
    expect(onChange).toHaveBeenCalledWith(saved[0]!.value);
    onChange.mockClear();

    // Renombrar sin llamar onChange
    await userEvent.click(screen.getByRole("button", { name: "Editar" }));
    const nameInput = screen.getByLabelText("Nombre");
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, "Sistemas");
    await userEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));

    expect(loadSavedAccents()[0]!.name).toBe("Sistemas");
    expect(onChange).not.toHaveBeenCalled();

    // Eliminar sin llamar onChange
    await userEvent.click(screen.getByRole("button", { name: "Eliminar este color" }));
    expect(loadSavedAccents()).toHaveLength(0);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("sincroniza cambios mediante SAVED_ACCENTS_EVENT y avisa al llegar al máximo", async () => {
    const many = Array.from({ length: MAX_SAVED_ACCENTS }, (_, i) => ({
      value: `#${i.toString(16).padStart(2, "0")}2233` as CustomAccent,
      name: `C${i}`,
    }));
    saveSavedAccents(many);

    await renderPicker(<AccentPicker value={undefined} onChange={vi.fn()} />);
    await userEvent.click(screen.getByRole("tab", { name: "Míos" }));

    expect(screen.getByRole("button", { name: "Guardar y usar" })).toBeDisabled();
    expect(screen.getByText(`Alcanzaste el límite de ${MAX_SAVED_ACCENTS} colores propios.`)).toBeInTheDocument();

    localStorage.setItem(SAVED_ACCENTS_KEY, "[]");
    act(() => {
      addSavedAccent("#112233", "Sincronizado");
    });

    expect(await screen.findByRole("radio", { name: "Sincronizado" })).toBeInTheDocument();
  });
});
