import { describe, it, expect, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FakeClock } from "@vnote/shared";
import { TooltipProvider, VIVID_ACCENTS } from "@vnote/shared/design";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { migrate, migrations } from "@vnote/modules/content";
import { createNodeSqliteStore } from "../../content/db/application/testSupport/nodeSqliteStore";
import { SqliteStickyRepo } from "../application/sqliteStickyRepo";
import { StickyService } from "../application/stickyService";
import { stickiesEsMX } from "../i18n/es-MX";
import { stickiesEn } from "../i18n/en";
import { pagesEsMX } from "../../content/pages/i18n/es-MX";
import { pagesEn } from "../../content/pages/i18n/en";
import { QuickStickyDialog } from "./QuickStickyDialog";

const renderSticky = (ui: Parameters<typeof renderWithDictionaries>[0]) =>
  renderWithDictionaries(ui, {
    "es-MX": { ...stickiesEsMX, ...pagesEsMX },
    en: { ...stickiesEn, ...pagesEn },
  });

describe("QuickStickyDialog", () => {
  it("crea un post-it en el tablero seleccionado con el color elegido", async () => {
    const db = await createNodeSqliteStore(":memory:");
    await migrate(db, migrations);
    let seq = 0;
    const service = new StickyService(new SqliteStickyRepo(db), new FakeClock(10), () => `q-${++seq}`);
    const onCreated = vi.fn();

    await renderSticky(
      <TooltipProvider>
        <QuickStickyDialog open onOpenChange={vi.fn()} service={service} onCreated={onCreated} />
      </TooltipProvider>,
    );

    await userEvent.type(screen.getByLabelText(/Título|Title/), "Idea rápida");
    await userEvent.click(screen.getByRole("button", { name: /^Color$/ }));
    await userEvent.click(await screen.findByRole("radio", { name: /^Vivo 1$|^Vivid 1$/ }));
    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: /Crear sticky note|Create sticky note/ }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
    const notes = await service.listAllActiveNotes();
    expect(notes[0]?.title).toBe("Idea rápida");
    expect(notes[0]?.color).toBe(VIVID_ACCENTS[0]);
  });
});
