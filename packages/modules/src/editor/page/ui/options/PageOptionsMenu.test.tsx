// T-051 (spec 015, RF-14): «Versiones» se abre desde el menú de opciones de la página.
import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { historyEsMX } from "@vnote/modules/content";
import { ToastProvider } from "@vnote/shared/feedback";
import { renderWithI18n } from "../../../session/ui/testSupport/renderWithI18n";
import { makeController } from "../../../session/ui/testSupport/withController";
import { PageOptionsMenu } from "./PageOptionsMenu";

describe("PageOptionsMenu → Versiones", () => {
  it("el botón «Versiones» cierra el menú y abre el panel de versiones de la página", async () => {
    const { controller } = await makeController();
    const r = await controller.createPage(null, "Con historial");
    if (!r.ok) throw new Error("x");
    await renderWithI18n(<ToastProvider><PageOptionsMenu controller={controller} pageId={r.value.id} /></ToastProvider>);
    const user = userEvent.setup();
    await user.click(document.querySelector<HTMLElement>("[data-page-options-trigger]")!);
    await user.click(await screen.findByRole("button", { name: historyEsMX.versions.open }));
    expect(await screen.findByText(historyEsMX.versions.title)).toBeInTheDocument();
    expect(await screen.findByText(historyEsMX.versions.empty)).toBeInTheDocument();
  });
});
