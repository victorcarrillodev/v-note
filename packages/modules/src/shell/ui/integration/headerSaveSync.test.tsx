// Cabecera: un solo botón «Guardar» (guarda y, si hay respaldo, sincroniza) y el engranaje queda a la derecha del todo.
import { describe, it, expect, vi, afterEach } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "../testSupport/renderWithI18n";
import { makeController } from "@vnote/modules/editor/testing/withController";
import { saveStatusStore } from "@vnote/modules/settings/ui";
import { ToastProvider } from "@vnote/shared/feedback";
import { AppHeader } from "../layout/AppHeader";

afterEach(() => saveStatusStore.reset());

async function setup(onSave?: () => void) {
  const { controller } = await makeController();
  const r = await controller.createPage(null, "Página");
  if (!r.ok) throw new Error("x");
  await controller.select(r.value.id);
  await renderWithI18n(<ToastProvider><AppHeader controller={controller} now={() => 0} onNavigate={() => {}} status={<span>Al día</span>} {...(onSave ? { onSave } : {})} /></ToastProvider>);
}

describe("cabecera: guardar y sincronizar", () => {
  it("hay un solo botón de guardar y ninguno de «Sincronizar ahora»", async () => {
    await setup();
    expect(screen.getAllByRole("button", { name: "Guardar" })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Sincronizar ahora" })).toBeNull();
  });
  it("«Guardar» guarda y además avisa para sincronizar", async () => {
    const retry = vi.spyOn(saveStatusStore, "retry");
    const onSave = vi.fn();
    await setup(onSave);
    await userEvent.setup().click(screen.getByRole("button", { name: "Guardar" }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledTimes(1);
  });
  it("orden: estado de sincronización, Guardar y el engranaje al final", async () => {
    await setup();
    const order = [screen.getByText("Al día"), screen.getByRole("button", { name: "Guardar" }), screen.getByRole("button", { name: "Opciones de la página" })];
    for (let i = 0; i < order.length - 1; i++) expect(order[i]!.compareDocumentPosition(order[i + 1]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
