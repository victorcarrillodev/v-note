// U-110 (RF-12.2, RF-13.4): primera apertura sin espacios.
import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { brand } from "@vnote/shared";
import { renderWithI18n as renderBase } from "../testSupport/renderWithI18n";
import { workspacesEn, workspacesEsMX } from "@vnote/modules/workspaces";
const extra = { "es-MX": { ...workspacesEsMX, app: { restore: "Restaurar desde GitHub" } }, en: { ...workspacesEn, app: { restore: "Restore from GitHub" } } };
const renderWithI18n = (ui: Parameters<typeof renderBase>[0], lng?: string) => renderBase(ui, lng, extra);
import { WelcomeScreen } from "./WelcomeScreen";

describe("WelcomeScreen", () => {
  it("muestra el logotipo, una frase de presentación y las dos acciones", async () => {
    const { container } = await renderWithI18n(<WelcomeScreen onCreate={() => {}} onRestore={() => {}} />);
    expect(container.querySelector("[data-logo-symbol]")).not.toBeNull();
    expect(screen.getByText(brand.name)).toBeInTheDocument();
    expect(screen.getByText(/Escribe, organiza y planea/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Crear espacio" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restaurar desde GitHub" })).toBeInTheDocument();
  });
  it("«Crear espacio» es la acción principal (única en estilo primario)", async () => {
    await renderWithI18n(<WelcomeScreen onCreate={() => {}} onRestore={() => {}} />);
    expect(screen.getByRole("button", { name: "Crear espacio" }).className).toContain("bg-[var(--c-accent)]");
    expect(screen.getByRole("button", { name: "Restaurar desde GitHub" }).className).not.toContain("bg-[var(--c-accent)]");
  });
  it("pide un nombre y crea el espacio con él", async () => {
    const onCreate = vi.fn();
    await renderWithI18n(<WelcomeScreen onCreate={onCreate} onRestore={() => {}} />);
    await userEvent.type(screen.getByRole("textbox", { name: "Nombre del espacio" }), "Personal");
    await userEvent.click(screen.getByRole("button", { name: "Crear espacio" }));
    expect(onCreate).toHaveBeenCalledWith("Personal");
  });
  it("sin nombre no crea y avisa en el campo", async () => {
    const onCreate = vi.fn();
    await renderWithI18n(<WelcomeScreen onCreate={onCreate} onRestore={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Crear espacio" }));
    expect(onCreate).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
  it("sin respaldo disponible (web sin respaldo) no ofrece restaurar", async () => {
    await renderWithI18n(<WelcomeScreen onCreate={() => {}} />);
    expect(screen.queryByRole("button", { name: /Restaurar/ })).toBeNull();
  });
  it("«Restaurar» llama a su acción", async () => {
    const onRestore = vi.fn();
    await renderWithI18n(<WelcomeScreen onCreate={() => {}} onRestore={onRestore} />);
    await userEvent.click(screen.getByRole("button", { name: "Restaurar desde GitHub" }));
    expect(onRestore).toHaveBeenCalled();
  });
  it("muestra la vitrina de videos de bienvenida junto al logotipo grande y sin la etiqueta de privacidad", async () => {
    const { container } = await renderWithI18n(<WelcomeScreen onStartLocal={() => {}} />);
    expect(container.querySelector("[data-logo-symbol]")).not.toBeNull();
    expect(container.querySelector("video[data-welcome-video]")).not.toBeNull();
    expect(screen.queryByText(/Privado y sin conexión/)).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).className).toContain("--text-page-title-size");
  });
});
