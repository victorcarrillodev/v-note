import { describe, it, expect, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FakeClock } from "@vnote/shared";
import { TooltipProvider } from "@vnote/shared/design";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { migrate, migrations } from "@vnote/modules/content";
import { createNodeSqliteStore } from "../../content/db/application/testSupport/nodeSqliteStore";
import { SqliteStickyRepo } from "../application/sqliteStickyRepo";
import { StickyService } from "../application/stickyService";
import { stickiesEsMX } from "../i18n/es-MX";
import { stickiesEn } from "../i18n/en";
import { pagesEsMX } from "../../content/pages/i18n/es-MX";
import { pagesEn } from "../../content/pages/i18n/en";
import { StickiesView } from "./StickiesView";

const renderSticky = (ui: Parameters<typeof renderWithDictionaries>[0]) =>
  renderWithDictionaries(ui, {
    "es-MX": { ...stickiesEsMX, ...pagesEsMX },
    en: { ...stickiesEn, ...pagesEn },
  });

describe("StickiesView", () => {
  it("crea post-it, alterna entre cuadrícula y lienzo libre y filtra", async () => {
    const db = await createNodeSqliteStore(":memory:");
    await migrate(db, migrations);
    let seq = 0;
    const service = new StickyService(new SqliteStickyRepo(db), new FakeClock(100), () => `id-${++seq}`);
    const onSelectBoard = vi.fn();

    await renderSticky(
      <TooltipProvider>
        <StickiesView
          service={service}
          activeBoardId={null}
          onSelectBoard={onSelectBoard}
          onConvertToPage={vi.fn().mockResolvedValue("p1")}
        />
      </TooltipProvider>,
    );

    expect(await screen.findByTestId("stickies-view")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /Escribe una sticky note|Write a sticky note/ }));
    await userEvent.type(screen.getByLabelText(/Título|Title/), "Mi idea");
    await userEvent.click(screen.getByRole("button", { name: /^Guardar$|^Save$/ }));
    await waitFor(() => expect(screen.getByTestId("sticky-card-id-2")).toBeTruthy());

    // El filtro por color muestra «Todos los colores» + el color en uso
    expect(screen.getByRole("button", { name: /Todos los colores|All colors/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("radio", { name: /Lienzo libre|Free canvas/ }));
    expect(await screen.findByTestId("sticky-canvas")).toBeTruthy();
  });
});
