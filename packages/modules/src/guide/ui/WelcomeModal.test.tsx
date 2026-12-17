import { describe, it, expect, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { WelcomeModal } from "./WelcomeModal";

const es = {
  welcomeModal: {
    title: "Primeros pasos en {{app}}",
    subtitle: "Recorrido rápido ({{current}} de {{total}})",
    stepBadge: "Paso {{current}} de {{total}}",
    prev: "Anterior",
    next: "Siguiente",
    skip: "Omitir",
    start: "Empezar",
    step1: { title: "S1", body: "B1", tip: "T1" },
    step2: { title: "S2", body: "B2", tip: "T2" },
    step3: { title: "S3", body: "B3", tip: "T3" },
    step4: { title: "S4", body: "B4", tip: "T4" },
  },
};

describe("WelcomeModal", () => {
  it("recorre los 4 pasos y ejecuta onFinish al pulsar Empezar", async () => {
    const onClose = vi.fn();
    const onFinish = vi.fn();
    const user = userEvent.setup();
    await renderWithDictionaries(<WelcomeModal open={true} onClose={onClose} onFinish={onFinish} />, { "es-MX": es, en: es });

    expect(screen.getByText("Paso 1 de 4")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByText("Paso 2 de 4")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Siguiente" }));
    await user.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByText("Paso 4 de 4")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Empezar" }));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("permite omitir sin llamar onFinish", async () => {
    const onClose = vi.fn();
    const onFinish = vi.fn();
    const user = userEvent.setup();
    await renderWithDictionaries(<WelcomeModal open={true} onClose={onClose} onFinish={onFinish} />, { "es-MX": es, en: es });
    await user.click(screen.getByRole("button", { name: "Omitir" }));
    expect(onFinish).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
