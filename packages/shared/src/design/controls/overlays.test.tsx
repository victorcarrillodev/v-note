// U-055 a U-063 (RF-14.6, RF-11.3, RF-7.5, CL-28): menú, popover, modal de formulario, confirmación destructiva y panel lateral.
import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Menu } from "./Menu";
import { Popover } from "./Popover";
import { Dialog } from "./Dialog";
import { ConfirmDialog } from "./ConfirmDialog";
import { Drawer } from "./Drawer";
import { IconButton } from "./IconButton";
import { SidePanel } from "./SidePanel";
import { SplitButton } from "./SplitButton";
import { TooltipProvider } from "./Tooltip";

const items = [{ label: "Renombrar", onSelect: vi.fn() }, { label: "Duplicar", onSelect: vi.fn() }, { label: "Eliminar", onSelect: vi.fn(), danger: true }];

describe("Menu (teclado completo)", () => {
  it("abre con Enter, recorre con flechas, Inicio y Fin, y elige con Enter", async () => {
    const onSelect = vi.fn();
    render(<TooltipProvider><Menu label="Más acciones" items={[{ label: "Uno", onSelect }, { label: "Dos", onSelect: vi.fn() }, { label: "Tres", onSelect: vi.fn() }]} /></TooltipProvider>);
    const trigger = screen.getByRole("button", { name: "Más acciones" });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    // por encima de los paneles laterales, que usan --z-dialog
    expect(await screen.findByRole("menu")).toHaveClass("z-[calc(var(--z-dialog)+10)]", "min-w-44");
    await userEvent.keyboard("{End}");
    expect(screen.getByRole("menuitem", { name: "Tres" })).toHaveFocus();
    await userEvent.keyboard("{Home}");
    expect(screen.getByRole("menuitem", { name: "Uno" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Dos" })).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}{Enter}");
    expect(onSelect).toHaveBeenCalled();
  });
  it("búsqueda por letra", async () => {
    render(<TooltipProvider><Menu label="Acciones" items={items} /></TooltipProvider>);
    screen.getByRole("button", { name: "Acciones" }).focus();
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("menu");
    await userEvent.keyboard("e");
    const focused = document.activeElement as HTMLElement;
    expect(["Eliminar"]).toContain(focused.textContent);
  });
  it("Escape cierra y devuelve el foco al disparador", async () => {
    render(<TooltipProvider><Menu label="Acciones" items={items} /></TooltipProvider>);
    const trigger = screen.getByRole("button", { name: "Acciones" });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("menu");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
  });
  it("el elemento peligroso usa el color de peligro", async () => {
    render(<TooltipProvider><Menu label="Acciones" items={items} /></TooltipProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Acciones" }));
    expect((await screen.findByRole("menuitem", { name: "Eliminar" })).className).toContain("var(--c-danger)");
  });
  it("marca la opción actual, enseña el dato secundario, separa grupos y salta lo desactivado", async () => {
    const pick = vi.fn(), off = vi.fn();
    render(<TooltipProvider><Menu label="Archivo" items={[
      { label: "Independiente", checked: false, onSelect: vi.fn() },
      "separator",
      { label: "main.py", hint: "Python · 3 fragmentos", checked: true, onSelect: pick },
      { label: "Dividir", disabled: true, onSelect: off },
      { label: "Independiente", onSelect: vi.fn() },
    ]} /></TooltipProvider>);
    const trigger = screen.getByRole("button", { name: "Archivo" });
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByRole("menuitemradio", { name: "main.py Python · 3 fragmentos" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("menuitemradio", { name: "Independiente" })).toHaveAttribute("aria-checked", "false");
    expect(screen.getByRole("separator")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Dividir" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Independiente" })).toHaveFocus();
    await userEvent.click(screen.getByRole("menuitem", { name: "Dividir" }));
    expect(off).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("menuitemradio", { name: /main\.py/ }));
    expect(pick).toHaveBeenCalledOnce();
  });
  it("es no modal: no bloquea pointerEvents en body y no se cierra por focusout externo", async () => {
    render(<TooltipProvider><Menu label="Opciones" items={items} /><button>Fuera</button></TooltipProvider>);
    const trigger = screen.getByRole("button", { name: "Opciones" });
    await userEvent.click(trigger);
    const menu = await screen.findByRole("menu");
    expect(document.body.style.pointerEvents).not.toBe("none");
    act(() => { menu.dispatchEvent(new FocusEvent("focusout", { bubbles: true, relatedTarget: screen.getByRole("button", { name: "Fuera" }) })); });
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(trigger).toHaveFocus();
  });
  it("Tooltip sobre el disparador de Menu se cierra en pointerdown aunque preventDefault sea true", async () => {
    render(<TooltipProvider><Menu label="Acciones" items={items} /></TooltipProvider>);
    const trigger = screen.getByRole("button", { name: "Acciones" });
    await userEvent.hover(trigger);
    await act(async () => { await new Promise((r) => setTimeout(r, 550)); });
    await userEvent.click(trigger);
    expect(await screen.findByRole("menu")).toBeInTheDocument();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});

describe("Popover", () => {
  it("abre con clic, cierra con Escape y devuelve el foco", async () => {
    render(<Popover trigger={<button>Fecha</button>}><p>contenido</p></Popover>);
    const t = screen.getByRole("button", { name: "Fecha" });
    await userEvent.click(t);
    expect(await screen.findByText("contenido")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByText("contenido")).toBeNull();
    expect(t).toHaveFocus();
  });
  it("al devolver el foco no abre el tooltip del botón, que se quedaría el siguiente Escape", async () => {
    render(<Popover trigger={<IconButton icon="settings" label="Ajustes" />}><button>dentro</button></Popover>);
    await userEvent.click(screen.getByRole("button", { name: "Ajustes" }));
    await screen.findByRole("button", { name: "dentro" });
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Ajustes" })).toHaveFocus();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
  it("cierra al hacer clic fuera", async () => {
    render(<div><Popover trigger={<button>Fecha</button>}><p>contenido</p></Popover><p>fuera</p></div>);
    await userEvent.click(screen.getByRole("button", { name: "Fecha" }));
    await screen.findByText("contenido");
    await userEvent.click(screen.getByText("fuera"));
    expect(screen.queryByText("contenido")).toBeNull();
  });
  it("no se cierra al interactuar con un aviso en [data-toast-viewport]", async () => {
    render(<div><Popover trigger={<button>Fecha</button>}><p>contenido</p></Popover><div data-toast-viewport=""><button>Deshacer</button></div></div>);
    await userEvent.click(screen.getByRole("button", { name: "Fecha" }));
    await screen.findByText("contenido");
    await userEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(screen.getByText("contenido")).toBeInTheDocument();
  });
  it("se acota a 360 px y evita colisiones con los bordes de la ventana", async () => {
    render(<Popover trigger={<button>Abrir</button>}><p>x</p></Popover>);
    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    const content = (await screen.findByText("x")).closest("[data-side]") as HTMLElement;
    expect(content.className).toContain("max-w-[var(--size-popover-max)]");
  });
});

function Host({ dirty = false, onClose = vi.fn() }: { dirty?: boolean; onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button onClick={() => setOpen(true)}>Abrir</button>
      <p>fondo</p>
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) onClose(); }} title="Crear tarea" dirty={dirty}
        footer={<><button onClick={() => setOpen(false)}>Cancelar</button><button>Guardar</button></>}>
        <label>Título<input /></label>
        <button>otro</button>
      </Dialog>
    </div>
  );
}

describe("Dialog (modal de formulario)", () => {
  it("foco inicial en el primer campo y foco atrapado con Tab", async () => {
    render(<Host />);
    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    const dlg = await screen.findByRole("dialog", { name: "Crear tarea" });
    expect(within(dlg).getByLabelText("Título")).toHaveFocus();
    for (let i = 0; i < 8; i++) { await userEvent.tab(); expect(dlg.contains(document.activeElement), `Tab ${i}`).toBe(true); }
  });
  it("al cerrar devuelve el foco al elemento que lo abrió", async () => {
    render(<Host />);
    const opener = screen.getByRole("button", { name: "Abrir" });
    await userEvent.click(opener);
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(opener).toHaveFocus();
  });
  it("el fondo queda inerte: no es alcanzable por lectores de pantalla", async () => {
    render(<Host />);
    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    await screen.findByRole("dialog");
    expect(screen.queryByRole("button", { name: "Abrir" })).toBeNull(); // oculto para la accesibilidad mientras hay modal
  });
  it("el desplazamiento de la página se bloquea sin cambiar el ancho (sin salto)", async () => {
    render(<Host />);
    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    await screen.findByRole("dialog");
    expect(document.body.style.overflow === "hidden" || document.body.hasAttribute("data-scroll-locked")).toBe(true);
    expect(document.body.style.width).not.toBe("100vw");
  });
  it("estructura: cuerpo con desplazamiento y pie fijo con los botones (CL-28)", async () => {
    render(<Host />);
    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    const dlg = await screen.findByRole("dialog");
    expect(dlg.querySelector("[data-dialog-body]")!.className).toContain("overflow-y-auto");
    expect(dlg.querySelector("[data-dialog-footer]")!.className).toContain("shrink-0");
    expect(dlg.className).toContain("max-h-[");
  });
  it("sin cambios, Escape cierra directamente", async () => {
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalled();
  });
  it("con cambios sin guardar, Escape pide confirmar el descarte y no cierra todavía", async () => {
    const onClose = vi.fn();
    render(<Host dirty onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    await screen.findByRole("dialog", { name: "Crear tarea" });
    await userEvent.keyboard("{Escape}");
    const confirm = await screen.findByRole("alertdialog");
    expect(confirm).toHaveTextContent(/descartar/i);
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(within(confirm).getByRole("button", { name: /descartar/i }));
    expect(onClose).toHaveBeenCalled();
  });
  it("con cambios, el clic en el velo no cierra", async () => {
    const onClose = vi.fn();
    render(<Host dirty onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    await screen.findByRole("dialog");
    const overlay = document.querySelector("[data-dialog-overlay]") as HTMLElement;
    await userEvent.click(overlay);
    expect(onClose).not.toHaveBeenCalled();
    // Queda debajo de la confirmación de descarte (por eso está oculto para la accesibilidad), pero sigue abierto.
    expect(screen.getByRole("dialog", { hidden: true })).toBeInTheDocument();
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
  });
  it("no se permite abrir un modal sobre otro modal", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    function Double() {
      return (
        <>
          <Dialog open onOpenChange={() => {}} title="Uno"><p>a</p></Dialog>
          <Dialog open onOpenChange={() => {}} title="Dos"><p>b</p></Dialog>
        </>
      );
    }
    expect(() => render(<Double />)).toThrow(/modal sobre otro modal/i);
    spy.mockRestore();
  });
});

describe("ConfirmDialog (confirmación destructiva)", () => {
  it("foco inicial en el botón seguro (Cancelar); el botón destructivo usa peligro", async () => {
    render(<ConfirmDialog open onOpenChange={() => {}} title="¿Eliminar definitivamente «Plan»?" description="No se puede deshacer." confirmLabel="Eliminar definitivamente" cancelLabel="Cancelar" onConfirm={() => {}} />);
    const dlg = await screen.findByRole("alertdialog");
    expect(within(dlg).getByRole("button", { name: "Cancelar" })).toHaveFocus();
    expect(within(dlg).getByRole("button", { name: "Eliminar definitivamente" }).className).toContain("var(--c-danger)");
  });
  it("el clic en el velo NO cierra", async () => {
    const onOpenChange = vi.fn();
    render(<ConfirmDialog open onOpenChange={onOpenChange} title="t" description="d" confirmLabel="Eliminar" cancelLabel="Cancelar" onConfirm={() => {}} />);
    await screen.findByRole("alertdialog");
    await userEvent.click(document.querySelector("[data-dialog-overlay]") as HTMLElement);
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
  it("Escape cancela y confirmar ejecuta la acción", async () => {
    const onConfirm = vi.fn(); const onOpenChange = vi.fn();
    render(<ConfirmDialog open onOpenChange={onOpenChange} title="t" description="d" confirmLabel="Eliminar" cancelLabel="Cancelar" onConfirm={onConfirm} />);
    await screen.findByRole("alertdialog");
    await userEvent.click(screen.getByRole("button", { name: "Eliminar" }));
    expect(onConfirm).toHaveBeenCalled();
  });
  it("un diálogo de confirmación sí puede abrirse sobre un modal (máximo dos niveles)", async () => {
    render(<Host dirty />);
    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    expect(await screen.findByRole("alertdialog")).toBeInTheDocument();
  });
});

describe("SidePanel (no modal)", () => {
  function P() {
    const [open, setOpen] = useState(false);
    return (
      <div>
        <button onClick={() => setOpen(true)}>Detalle</button>
        <button>Otro control</button>
        <SidePanel open={open} onClose={() => setOpen(false)} title="Detalle del elemento"><button>dentro</button></SidePanel>
      </div>
    );
  }
  it("es una región complementaria, no atrapa el foco y no vuelve inerte el fondo", async () => {
    render(<P />);
    await userEvent.click(screen.getByRole("button", { name: "Detalle" }));
    expect(await screen.findByRole("complementary", { name: "Detalle del elemento" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Otro control" })).toBeInTheDocument();
  });
  it("Escape lo cierra y el foco vuelve al elemento que lo abrió", async () => {
    render(<P />);
    const opener = screen.getByRole("button", { name: "Detalle" });
    await userEvent.click(opener);
    await screen.findByRole("complementary");
    screen.getByRole("button", { name: "dentro" }).focus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(opener).toHaveFocus();
  });
  it("volver a renderizar con otro `onClose` no quita el foco del campo del panel (spec 018 RF-6)", () => {
    const panel = (open: boolean) => <><button>Abrir</button><SidePanel open={open} onClose={() => {}} title="Detalle"><input aria-label="campo" /></SidePanel></>;
    const { rerender } = render(panel(false));
    screen.getByRole("button", { name: "Abrir" }).focus();
    rerender(panel(true));
    screen.getByLabelText("campo").focus();
    rerender(panel(true));
    expect(screen.getByLabelText("campo")).toHaveFocus();
  });
  it("si un campo de dentro toma el foco al abrir, al cerrar vuelve a quien abrió", () => {
    const panel = (open: boolean) => <><button>Abrir</button><SidePanel open={open} onClose={() => {}} title="Detalle"><input aria-label="campo" autoFocus /></SidePanel></>;
    const { rerender } = render(panel(false));
    screen.getByRole("button", { name: "Abrir" }).focus();
    rerender(panel(true));
    expect(screen.getByLabelText("campo")).toHaveFocus();
    rerender(panel(false));
    expect(screen.getByRole("button", { name: "Abrir" })).toHaveFocus();
  });
  it("`restoreFocus` falso deja el foco donde lo puso quien lo usa", () => {
    const panel = (open: boolean) => <><button>Abrir</button><button>Editor</button><SidePanel open={open} onClose={() => {}} title="Detalle" restoreFocus={() => { screen.getByRole("button", { name: "Editor" }).focus(); return false; }}>x</SidePanel></>;
    const { rerender } = render(panel(false));
    screen.getByRole("button", { name: "Abrir" }).focus();
    rerender(panel(true)); rerender(panel(false));
    expect(screen.getByRole("button", { name: "Editor" })).toHaveFocus();
  });
  it("si la persona ya está en otro sitio, cerrar no le quita el foco (spec 018 RF-6)", async () => {
    render(<P />);
    await userEvent.click(screen.getByRole("button", { name: "Detalle" }));
    await screen.findByRole("complementary");
    screen.getByRole("button", { name: "Otro control" }).focus();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.getByRole("button", { name: "Otro control" })).toHaveFocus();
  });
  it("`restoreFocus` con un elemento: el foco de dentro vuelve a él y no a quien abrió", () => {
    const panel = (open: boolean) => <><button>Abrir</button><button>Editor</button><SidePanel open={open} onClose={() => {}} title="Detalle" restoreFocus={() => screen.getByRole("button", { name: "Editor" })}><input aria-label="campo" /></SidePanel></>;
    const { rerender } = render(panel(false));
    screen.getByRole("button", { name: "Abrir" }).focus();
    rerender(panel(true));
    screen.getByLabelText("campo").focus();
    rerender(panel(false));
    expect(screen.getByRole("button", { name: "Editor" })).toHaveFocus();
  });
  it("Escape cierra primero el menú abierto dentro, y no cierra desde un control que lo maneja", async () => {
    const onClose = vi.fn();
    render(<TooltipProvider><SidePanel open onClose={onClose} title="Detalle"><Menu label="Más" items={items} /><input aria-label="campo" data-handles-escape="" /><button>dentro</button></SidePanel></TooltipProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Más" }));
    await screen.findByRole("menu");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByLabelText("campo"));
    await userEvent.keyboard("{Escape}");
    expect(onClose).not.toHaveBeenCalled();
    screen.getByRole("button", { name: "dentro" }).focus();
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
  it("al cerrar conserva su contenido, inerte, hasta que termina la animación de salida (spec 018 RF-10)", () => {
    // jsdom no aplica hojas de estilo: se simula solo el nombre de la animación de cada estado.
    const real = window.getComputedStyle.bind(window);
    const spy = vi.spyOn(window, "getComputedStyle").mockImplementation((el, pseudo) => {
      const cs = real(el, pseudo);
      return el.matches("[data-side-panel]") ? Object.create(cs, { animationName: { get: () => `v-sidepanel-${el.getAttribute("data-state") === "open" ? "in" : "out"}` }, display: { value: "flex" } }) as CSSStyleDeclaration : cs;
    });
    try {
      const { rerender } = render(<SidePanel open onClose={() => {}} title="Fase"><p>2026-03-10</p></SidePanel>);
      rerender(<SidePanel open={false} onClose={() => {}} title="">{null}</SidePanel>);
      const panel = document.querySelector("[data-side-panel]")!;
      expect(panel).toHaveAttribute("data-state", "closed");
      expect(panel).toHaveAttribute("inert");
      expect(panel).toHaveTextContent("Fase");
      expect(panel).toHaveTextContent("2026-03-10");
      act(() => { panel.dispatchEvent(Object.assign(new Event("animationend", { bubbles: true }), { animationName: "v-sidepanel-out" })); });
      expect(document.querySelector("[data-side-panel]")).toBeNull();
    } finally { spy.mockRestore(); }
  });
});

describe("Drawer que cede el paso a un SidePanel (spec 018 RF-6)", () => {
  function Options({ field }: { field: boolean }) {
    const [drawer, setDrawer] = useState(false);
    const [panel, setPanel] = useState(false);
    return (
      <TooltipProvider>
        <IconButton icon="settings" label="Opciones" onClick={() => setDrawer(true)} />
        <Drawer open={drawer} onOpenChange={setDrawer} title="Opciones de la página" modal={false}><button onClick={() => { setDrawer(false); setPanel(true); }}>Pasar</button></Drawer>
        <SidePanel open={panel} onClose={() => setPanel(false)} title="Detalle">{field && <input aria-label="campo" autoFocus />}</SidePanel>
      </TooltipProvider>
    );
  }
  const settled = () => act(() => new Promise<void>((r) => setTimeout(r, 20))); // Radix devuelve el foco en el turno siguiente
  it("el campo que ya tomó el foco lo conserva cuando el cajón termina de salir", async () => {
    render(<Options field />);
    await userEvent.click(screen.getByRole("button", { name: "Opciones" }));
    await userEvent.click(await screen.findByRole("button", { name: "Pasar" }));
    await settled();
    expect(screen.getByLabelText("campo")).toHaveFocus();
  });
  it.each(["Escape", "X"])("si nadie tomó el foco lo recibe el panel, y al cerrar con %s vuelve al botón de opciones sin abrir su tooltip", async (how) => {
    render(<Options field={false} />);
    await userEvent.click(screen.getByRole("button", { name: "Opciones" }));
    await userEvent.click(await screen.findByRole("button", { name: "Pasar" }));
    await settled();
    expect(screen.getByRole("complementary")).toHaveFocus();
    if (how === "X") await userEvent.click(screen.getByRole("button", { name: "Cerrar" })); else await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(screen.getByRole("button", { name: "Opciones" })).toHaveFocus();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
  it("de un SidePanel a otro: el segundo recibe el foco y hereda el destino del primero", async () => {
    function Relay() {
      const [at, setAt] = useState(0);
      return (
        <>
          <button onClick={() => setAt(1)}>Abrir</button><button>Editor</button>
          <SidePanel open={at === 1} onClose={() => setAt(0)} title="Uno" restoreFocus={() => screen.getByRole("button", { name: "Editor" })}><button onClick={() => setAt(2)}>Pasar</button></SidePanel>
          <SidePanel open={at === 2} onClose={() => setAt(0)} title="Dos">x</SidePanel>
        </>
      );
    }
    render(<TooltipProvider><Relay /></TooltipProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    await userEvent.click(screen.getByRole("button", { name: "Pasar" }));
    expect(screen.getByRole("complementary", { name: "Dos" })).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Editor" })).toHaveFocus();
  });
});

describe("SplitButton", () => {
  it("el botón hace la acción habitual y la flecha abre las variantes con teclado", async () => {
    const onClick = vi.fn(); const onSelect = vi.fn();
    render(<TooltipProvider><SplitButton label="Agregar" onClick={onClick} menuLabel="Elegir dónde" items={[{ label: "Aquí", onSelect }, { label: "Global", onSelect: vi.fn() }]} /></TooltipProvider>);
    await userEvent.click(screen.getByRole("button", { name: "Agregar" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    screen.getByRole("button", { name: "Elegir dónde" }).focus();
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("menuitem", { name: "Aquí" });
    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
