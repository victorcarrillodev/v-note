// Spec 018 §4 (RF-45, RF-56): vista modal a pantalla completa y capas de los emergentes que se abren dentro.
import { describe, it, expect, vi } from "vitest";
import { useEffect, useRef, useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FullScreenDialog } from "./FullScreenDialog";
import { Menu } from "./Menu";
import { Popover } from "./Popover";
import { Tooltip } from "./Tooltip";

function Editor() {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return <textarea ref={ref} aria-label="código" />;
}

function Host({ onEscape, goneOpener = false }: { onEscape?: (e: KeyboardEvent) => void; goneOpener?: boolean }) {
  const [open, setOpen] = useState(false);
  const fallback = useRef<HTMLButtonElement>(null);
  return (
    <div>
      {!(goneOpener && open) && <button onClick={() => setOpen(true)}>Abrir</button>}
      <button ref={fallback}>página</button>
      <FullScreenDialog open={open} onOpenChange={setOpen} title="Archivo completo: main.py" {...(onEscape ? { onEscapeKeyDown: onEscape } : {})} {...(goneOpener ? { returnFocusTo: () => fallback.current } : {})}>
        <button>barra</button>
        <Editor />
        <Menu label="Más" items={[{ label: "Uno", onSelect: () => {} }]} />
        <Popover trigger={<button>Ajustes</button>}><p>contenido</p></Popover>
      </FullScreenDialog>
    </div>
  );
}
const openView = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
  return screen.findByRole("dialog", { name: "Archivo completo: main.py" });
};

describe("FullScreenDialog", () => {
  it("respeta el foco que pone el contenido, lo atrapa con Tab y deja el fondo inerte", async () => {
    render(<Host />);
    const dlg = await openView();
    expect(screen.getByLabelText("código")).toHaveFocus();
    for (let i = 0; i < 8; i++) { await userEvent.tab(); expect(dlg.contains(document.activeElement), `Tab ${i}`).toBe(true); }
    expect(screen.queryByRole("button", { name: "página" })).toBeNull();
  });
  it("Escape cierra y devuelve el foco a quien la abrió", async () => {
    render(<Host />);
    await openView();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Abrir" })).toHaveFocus();
  });
  it("si quien la abrió ya no existe, el foco va a donde diga `returnFocusTo`", async () => {
    render(<Host goneOpener />);
    await openView();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "página" })).toHaveFocus();
  });
  it("`onEscapeKeyDown` recibe Escape antes que el contenido y puede evitar el cierre", async () => {
    const order: string[] = [];
    render(<Host onEscape={(e) => { order.push("vista"); e.preventDefault(); }} />);
    await openView();
    screen.getByLabelText("código").addEventListener("keydown", () => order.push("contenido"));
    await userEvent.keyboard("{Escape}");
    expect(order).toEqual(["vista", "contenido"]);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
  it("con un menú o un popover abierto, el primer Escape cierra solo ese", async () => {
    render(<Host />);
    await openView();
    await userEvent.click(screen.getByRole("button", { name: "Más" }));
    await screen.findByRole("menu");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    await screen.findByText("contenido");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByText("contenido")).toBeNull();
    expect(screen.getByRole("dialog", { name: "Archivo completo: main.py" })).toBeInTheDocument();
  });
  it("las teclas no llegan a los atajos globales mientras está abierta", async () => {
    const onKey = vi.fn();
    window.addEventListener("keydown", onKey);
    render(<Host />);
    await openView();
    onKey.mockClear();
    await userEvent.keyboard("k");
    expect(onKey).not.toHaveBeenCalled();
    window.removeEventListener("keydown", onKey);
  });
});

describe("capas sobre los modales", () => {
  // El orden numérico sale de los tokens: diálogo 60 < popover 65 < tooltip 68 < menú y avisos 70.
  it("popover y tooltip quedan sobre el diálogo y bajo los avisos", async () => {
    render(<><Popover trigger={<button>Fecha</button>}><p>contenido</p></Popover><Tooltip label="ayuda"><button>con ayuda</button></Tooltip></>);
    await userEvent.click(screen.getByRole("button", { name: "Fecha" }));
    expect((await screen.findByText("contenido")).closest("[data-side]")).toHaveClass("z-[calc(var(--z-dialog)+5)]");
    await userEvent.keyboard("{Escape}");
    await userEvent.tab();
    expect((await screen.findByRole("tooltip")).closest("[data-side]")).toHaveClass("z-[calc(var(--z-dialog)+8)]");
  });
});
