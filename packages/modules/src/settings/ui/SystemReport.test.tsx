// T-038 (spec 015, RF-10, RF-11): el diálogo muestra el diagnóstico y lo copia como texto plano.
import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "./testSupport/renderWithI18n";
import { SystemReport } from "./SystemReport";

const info = { app: "app", version: "1.0.0", os: "linux x86_64", engine: "WebKitGTK", session: "wayland", flags: { WEBKIT_DISABLE_DMABUF_RENDERER: "1" } };

describe("SystemReport", () => {
  it("muestra el informe y «Copiar informe» copia el texto plano", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    await renderWithI18n(<SystemReport open onOpenChange={() => {}} port={{ read: async () => info }} />);
    expect(await screen.findByText(/Engine: WebKitGTK/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Copiar informe" }));
    expect(writeText).toHaveBeenCalledWith("App: app 1.0.0\nOS: linux x86_64\nEngine: WebKitGTK\nSession: wayland\nFlags: WEBKIT_DISABLE_DMABUF_RENDERER=1");
  });

  it("si no puede leer el sistema lo avisa y no deja copiar", async () => {
    await renderWithI18n(<SystemReport open onOpenChange={() => {}} port={{ read: async () => { throw new Error("x"); } }} />);
    expect(await screen.findByText("No se pudo leer la información del sistema")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copiar informe" })).toBeDisabled();
  });
});
