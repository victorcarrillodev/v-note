import { describe, it, expect, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { RemoteRevision } from "@vnote/modules/backup";
import { renderWithI18n } from "./testSupport/renderWithI18n";
import { RevisionHistoryDialog } from "./RevisionHistoryDialog";

const REVISIONS: RemoteRevision[] = [
  { id: "rev-2", createdAt: Date.UTC(2026, 11, 9, 18, 0), label: "Respaldo tarde", deviceName: "Laptop" },
  { id: "rev-1", createdAt: Date.UTC(2026, 11, 8, 10, 0), label: "Respaldo mañana", deviceName: "Desktop" },
];

describe("RevisionHistoryDialog (T-066)", () => {
  it("lista revisiones, avisa del rollback automático y permite elegir propagar o pausar sync", async () => {
    const user = userEvent.setup();
    const onRestore = vi.fn();
    const onClose = vi.fn();

    await renderWithI18n(
      <RevisionHistoryDialog
        open
        revisions={REVISIONS}
        onRestore={onRestore}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-labelledby");
    expect(dialog).toHaveAccessibleName("Historial de versiones");
    expect(screen.getByText(/punto de seguridad local/i)).toBeInTheDocument();

    const list = screen.getByRole("radiogroup", { name: "Historial de versiones" });
    const radios = within(list).getAllByRole("radio");
    expect(radios).toHaveLength(2);
    expect(screen.getByText(/Respaldo tarde/)).toBeInTheDocument();
    expect(screen.getByText(/Respaldo mañana/)).toBeInTheDocument();

    // Seleccionar la segunda revisión y elegir "Pausar sincronización"
    await user.click(radios[1]!);
    await user.click(screen.getByRole("radio", { name: /Pausar sincronización/ }));
    await user.click(screen.getByRole("button", { name: "Restaurar esta versión" }));

    expect(onRestore).toHaveBeenCalledWith({
      revisionId: "rev-1",
      propagateToRemote: false,
    });

    // Cambiar a propagar y restaurar primera revisión
    await user.click(radios[0]!);
    await user.click(screen.getByRole("radio", { name: /Propagar este punto/ }));
    await user.click(screen.getByRole("button", { name: "Restaurar esta versión" }));
    expect(onRestore).toHaveBeenCalledWith({
      revisionId: "rev-2",
      propagateToRemote: true,
    });

    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("muestra estado vacío y deshabilita restaurar cuando no hay revisiones", async () => {
    await renderWithI18n(
      <RevisionHistoryDialog
        open
        revisions={[]}
        onRestore={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("No hay versiones anteriores disponibles en este destino.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Restaurar esta versión" })).toBeDisabled();
  });
});
