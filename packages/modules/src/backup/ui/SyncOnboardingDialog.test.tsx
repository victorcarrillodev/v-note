import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "./testSupport/renderWithI18n";
import { SyncOnboardingDialog } from "./SyncOnboardingDialog";

const SUMMARY = {
  workspaceCount: 2,
  pageCount: 15,
  updatedAt: Date.UTC(2026, 11, 9, 18, 10),
  deviceName: "PC Escritorio",
};

describe("SyncOnboardingDialog (T-062, T-063)", () => {
  it("T-062: en equipo vacío muestra resumen remoto, «Traer datos de mi cuenta» como acción principal y «Empezar desde cero»", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onCancel = vi.fn();

    await renderWithI18n(
      <SyncOnboardingDialog
        open
        summary={SUMMARY}
        providerLabel="Google Drive"
        hasLocalData={false}
        onSelect={onSelect}
        onCancel={onCancel}
      />,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-labelledby");
    expect(dialog).toHaveAccessibleName("Datos existentes detectados en tu cuenta");
    expect(screen.getByText(/Google Drive/)).toBeInTheDocument();
    expect(screen.getByText(/2 espacios y 15 páginas/)).toBeInTheDocument();
    expect(screen.getByText(/PC Escritorio/)).toBeInTheDocument();

    const mainBtn = screen.getByRole("button", { name: "Traer datos de mi cuenta" });
    const freshBtn = screen.getByRole("button", { name: "Empezar desde cero" });
    expect(mainBtn).toBeInTheDocument();
    expect(freshBtn).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /sobrescribir/i })).toBeNull();

    await user.click(mainBtn);
    expect(onSelect).toHaveBeenCalledWith("pull_replace");

    await user.click(freshBtn);
    expect(onSelect).toHaveBeenCalledWith("start_fresh");

    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("T-063: con datos locales ofrece las 3 opciones, exige confirmación doble al subir sobrescribiendo y cancela sin efectos", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onCancel = vi.fn();

    await renderWithI18n(
      <SyncOnboardingDialog
        open
        summary={SUMMARY}
        providerLabel="GitHub"
        hasLocalData
        onSelect={onSelect}
        onCancel={onCancel}
      />,
    );

    const pullBtn = screen.getByRole("button", { name: /Traer de la nube/ });
    const mergeBtn = screen.getByRole("button", { name: /Fusionar ambos/ });
    const pushBtn = screen.getByRole("button", { name: /Subir lo local/ });
    expect(pullBtn).toBeInTheDocument();
    expect(mergeBtn).toBeInTheDocument();
    expect(pushBtn).toBeInTheDocument();

    // Elegir fusionar llama directamente onSelect("merge")
    await user.click(mergeBtn);
    expect(onSelect).toHaveBeenCalledWith("merge");
    expect(onSelect).toHaveBeenCalledTimes(1);

    // Elegir push_overwrite abre confirmación doble antes de llamar onSelect("push_overwrite")
    await user.click(pushBtn);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.getByText("¿Sobrescribir el respaldo en la nube?")).toBeInTheDocument();

    const confirmBtn = screen.getByRole("button", { name: "Sí, sobrescribir respaldo remoto" });
    await user.click(confirmBtn);
    expect(onSelect).toHaveBeenCalledWith("push_overwrite");
    expect(onSelect).toHaveBeenCalledTimes(2);

    // Cancelar cierra sin disparar onSelect de nuevo
    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledTimes(2);
  });
});
