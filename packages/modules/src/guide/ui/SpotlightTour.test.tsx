import { describe, it, expect, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { SpotlightTour } from "./SpotlightTour";
import { GuideInteractivePanel } from "./GuideInteractivePanel";

const es = {
  welcomeModal: {
    title: "Primeros pasos en {{app}}",
    subtitle: "Recorrido interactivo ({{current}} de {{total}})",
    stepBadge: "Paso {{current}} de {{total}}",
    prev: "Anterior",
    next: "Siguiente",
    skip: "Omitir",
    start: "Empezar",
    actionDone: "¡Paso completado!",
    step1: { title: "1. Tu Espacio", body: "B1", tip: "T1" },
    step2: { title: "2. Página", body: "B2", tip: "T2" },
    step3: { title: "3. Comando /", body: "B3", tip: "T3" },
    step4: { title: "4. Buscar", body: "B4", tip: "T4" },
  },
  guideInteractive: {
    conceptsTitle: "Cómo funciona en 3 ideas",
    conceptSpaceTitle: "Espacio",
    conceptSpaceDesc: "Libreta independiente",
    conceptPageTitle: "Página",
    conceptPageDesc: "Hoja de apuntes",
    conceptBlockTitle: "Bloque",
    conceptBlockDesc: "Elemento de página",
    challengesTitle: "Retos rápidos para empezar",
    challenge1: "Reto 1",
    challenge2: "Reto 2",
    challenge3: "Reto 3",
    celebrationTitle: "¡Listo! Ya dominas lo básico",
    celebrationBody: "Mis apuntes está listo",
    goToPersonal: "Empezar en Mis apuntes",
    showcaseTitle: "Funciones destacadas",
    showcaseTry: "Pruébalo aquí",
    showcaseExpand: "Ampliar",
    showcaseClose: "Cerrar",
    features: {
      board: { title: "Tablero Kanban", desc: "D1", useCase: "U1" },
      database: { title: "Bases de datos", desc: "D2", useCase: "U2" },
      graph: { title: "Grafo de ideas", desc: "D3", useCase: "U3" },
      flashcards: { title: "Repaso inteligente", desc: "D4", useCase: "U4" },
    },
  },
};

describe("SpotlightTour", () => {
  it("avanza manualmente hasta finalizar y también detecta acción real", async () => {
    const onClose = vi.fn();
    const onFinish = vi.fn();
    const user = userEvent.setup();
    await renderWithDictionaries(
      <div>
        <button data-tour="workspace-switcher" type="button">Espacios</button>
        <SpotlightTour open={true} onClose={onClose} onFinish={onFinish} />
      </div>,
      { "es-MX": es, en: es },
    );

    expect(screen.getByText("Paso 1 de 4")).toBeInTheDocument();
    // Acción real en el paso 1: clic en el selector de espacio
    await user.click(screen.getByRole("button", { name: "Espacios" }));
    expect(screen.getByText("¡Paso completado!")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText("Paso 2 de 4")).toBeInTheDocument(), { timeout: 1500 });

    await user.click(screen.getByRole("button", { name: "Siguiente" }));
    await user.click(screen.getByRole("button", { name: "Siguiente" }));
    expect(screen.getByText("Paso 4 de 4")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Empezar" }));
    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("GuideInteractivePanel", () => {
  it("en quickIntro muestra celebración al completar los 3 retos y permite ir a Mis apuntes", async () => {
    const onGo = vi.fn();
    const user = userEvent.setup();
    await renderWithDictionaries(
      <GuideInteractivePanel mode="quickIntro" onGoToPersonal={onGo} />,
      { "es-MX": es, en: es },
    );

    await user.click(screen.getByLabelText("Reto 1"));
    await user.click(screen.getByLabelText("Reto 2"));
    await user.click(screen.getByLabelText("Reto 3"));
    expect(screen.getByText("¡Listo! Ya dominas lo básico")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Empezar en Mis apuntes" }));
    expect(onGo).toHaveBeenCalledTimes(1);
  });

  it("en detailedGuide permite ampliar una demo y pulsar Pruébalo aquí", async () => {
    const onTry = vi.fn();
    const user = userEvent.setup();
    await renderWithDictionaries(
      <GuideInteractivePanel mode="detailedGuide" onTryFeature={onTry} />,
      { "es-MX": es, en: es },
    );

    const tryButtons = screen.getAllByRole("button", { name: "Pruébalo aquí" });
    await user.click(tryButtons[0]!);
    expect(onTry).toHaveBeenCalledWith("board");
  });
});
