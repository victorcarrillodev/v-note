// T-16 (S10) y spec 018 §1: panel de revisión de la página, con una sola tarjeta activa.
import { useState } from "react";
import { describe, it, expect, vi } from "vitest";
import { act, fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { TooltipProvider } from "@vnote/shared/design";
import { spellcheckEsMX } from "../i18n/es-MX";
import { spellcheckEn } from "../i18n/en";
import { SPELL_REVIEW_EVENT } from "../application/spellSession";
import { ReviewPanel } from "./ReviewPanel";

const render = (ui: React.ReactElement) => renderWithDictionaries(<TooltipProvider>{ui}</TooltipProvider>, { "es-MX": spellcheckEsMX, en: spellcheckEn });
/** Monta y devuelve cómo volver a renderizar dentro de los mismos proveedores. */
async function live(first: React.ReactElement) {
  let set!: (ui: React.ReactElement) => void;
  function Host() { const [ui, setUi] = useState(first); set = setUi; return ui; }
  await render(<Host />);
  return (ui: React.ReactElement) => act(() => set(ui));
}
const errors = [{ text: "uno", from: 1, to: 4 }, { text: "dos", from: 10, to: 13 }, { text: "tres", from: 20, to: 24 }];
const field = () => screen.getByRole("textbox", { name: "Cambiar por" });
const button = (name: string) => screen.getByRole("button", { name });
const texts = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.map((c) => (c[0] as { text: string }).text);

describe("ReviewPanel: navegación (RF-13)", () => {
  it("muestra una sola tarjeta con su posición y va a ese error al abrir", async () => {
    const onJump = vi.fn();
    render(<ReviewPanel errors={errors} onJump={onJump} />);
    expect(await screen.findByText("1 de 3")).toBeInTheDocument();
    expect(screen.queryByText("dos")).toBeNull();
    expect(texts(onJump)).toEqual(["uno"]);
  });
  it("siguiente y anterior recorren los errores de forma circular", async () => {
    const onJump = vi.fn(); const user = userEvent.setup();
    render(<ReviewPanel errors={errors} onJump={onJump} />);
    await user.click(await screen.findByRole("button", { name: "Siguiente error" }));
    expect(screen.getByText("2 de 3")).toBeInTheDocument();
    await user.click(button("Error anterior"));
    await user.click(button("Error anterior")); // desde el primero, vuelve al último
    expect(screen.getByText("3 de 3")).toBeInTheDocument();
    expect(texts(onJump)).toEqual(["uno", "dos", "uno", "tres"]);
  });
  it("con un solo error no hay a dónde ir", async () => {
    render(<ReviewPanel errors={errors.slice(0, 1)} onJump={() => {}} />);
    expect(await screen.findByText("1 de 1")).toBeInTheDocument();
    expect(button("Siguiente error")).toBeDisabled();
    expect(button("Error anterior")).toBeDisabled();
  });
  it("empieza en el error donde está el cursor o en el que sigue; si no hay más, en el primero", async () => {
    const { unmount } = await render(<ReviewPanel errors={errors} startFrom={12} onJump={() => {}} />);
    expect(await screen.findByText("2 de 3")).toBeInTheDocument();
    unmount();
    const other = await render(<ReviewPanel errors={errors} startFrom={14} onJump={() => {}} />);
    expect(await screen.findByText("3 de 3")).toBeInTheDocument();
    other.unmount();
    render(<ReviewPanel errors={errors} startFrom={99} onJump={() => {}} />);
    expect(await screen.findByText("1 de 3")).toBeInTheDocument();
  });
  it("dos errores que empiezan en el mismo sitio no atoran «Siguiente»", async () => {
    const same = [{ text: "Cassa grande?", from: 1, to: 14, kind: "question" as const }, { text: "Cassa", from: 1, to: 6 }, { text: "dos", from: 20, to: 23 }];
    render(<ReviewPanel errors={same} onJump={() => {}} />);
    const next = await screen.findByRole("button", { name: "Siguiente error" });
    await userEvent.click(next); expect(screen.getByText("2 de 3")).toBeInTheDocument();
    await userEvent.click(next); expect(screen.getByText("3 de 3")).toBeInTheDocument();
  });
  it("al resolver uno sigue con el que venía después; al resolver el último, vuelve al primero", async () => {
    const onJump = vi.fn();
    const ui = (list: typeof errors) => <ReviewPanel errors={list} startFrom={10} onJump={onJump} onReplace={() => {}} onIgnore={() => {}} />;
    const rerender = await live(<ReviewPanel errors={errors} startFrom={10} onJump={onJump} onReplace={() => {}} onIgnore={() => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: "Ignorar" }));
    rerender(ui([errors[0]!, errors[2]!]));
    expect(screen.getByText("tres")).toBeInTheDocument();
    expect(screen.getByText("2 de 2")).toBeInTheDocument();
    await userEvent.click(button("Ignorar"));
    rerender(ui([errors[0]!]));
    expect(screen.getByText("uno")).toBeInTheDocument();
    expect(texts(onJump)).toEqual(["dos", "tres", "uno"]);
  });
  it("si la persona está escribiendo en la página, un cambio de hallazgos no le quita el foco ni el cursor", async () => {
    const onJump = vi.fn();
    const ui = (list: typeof errors) => <><textarea aria-label="editor" /><ReviewPanel errors={list} onJump={onJump} onReplace={() => {}} /></>;
    const rerender = await live(ui(errors));
    screen.getByLabelText("editor").focus();
    onJump.mockClear();
    rerender(ui(errors.map((e) => ({ ...e, from: e.from + 1, to: e.to + 1 }))));
    expect(screen.getByLabelText("editor")).toHaveFocus();
    expect(onJump).not.toHaveBeenCalled();
  });
  it("anuncia el error en curso al lector de pantalla", async () => {
    render(<ReviewPanel errors={errors} onJump={() => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: "Siguiente error" }));
    expect(screen.getByRole("status")).toHaveTextContent("«dos», Corrección ortográfica, 2 de 3");
  });
});

describe("ReviewPanel: estados", () => {
  it("sin errores lo dice y no ofrece navegar", async () => {
    render(<ReviewPanel errors={[]} onJump={() => {}} />);
    expect(await screen.findByText("No hay errores ortográficos.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Siguiente error" })).toBeNull();
  });
  it("mientras revisa no afirma que no hay errores", async () => {
    render(<ReviewPanel errors={[]} checking onJump={() => {}} />);
    expect(await screen.findByText("Revisando la página…")).toBeInTheDocument();
    expect(screen.queryByText("No hay errores ortográficos.")).toBeNull();
  });
  it("al resolver el último el foco queda en el panel y no en un botón", async () => {
    const rerender = await live(<ReviewPanel errors={errors.slice(0, 1)} onJump={() => {}} onReplace={() => {}} />);
    await screen.findByText("1 de 1");
    expect(field()).toHaveFocus();
    rerender(<ReviewPanel errors={[]} onJump={() => {}} onReplace={() => {}} />);
    expect(screen.getByRole("region", { name: "Revisión ortográfica" })).toHaveFocus();
  });
  it("muestra la frase con la palabra resaltada", async () => {
    render(<ReviewPanel errors={[{ text: "cassa", from: 1, to: 6, context: { before: "Hola ", after: " mundo." } }]} onJump={() => {}} />);
    const mark = await screen.findByText("cassa", { selector: "mark" });
    expect(mark.parentElement).toHaveTextContent("Hola cassa mundo.");
  });
  it("lo que está en inglés y no es error no se cuenta: va plegado aparte, sin repetir", async () => {
    const onJump = vi.fn();
    const en = (text: string, from: number) => ({ text, from, to: from + text.length, kind: "english" as const, suggestions: [], isError: false });
    render(<ReviewPanel errors={[errors[0]!, en("deploy", 30), en("Deploy", 40), en("backend", 50)]} onJump={onJump} />);
    expect(await screen.findByText("1 de 1")).toBeInTheDocument();
    const summary = screen.getByText("Posible inglés (2)");
    expect(summary.closest("details")).not.toHaveAttribute("open");
    await userEvent.click(summary);
    expect(screen.getByText("Reconocidas en inglés; no son errores.")).toBeInTheDocument();
    expect(button("Ir a «deploy»")).toHaveTextContent("deploy ×2");
    await userEvent.click(button("Ir a «backend»"));
    expect(onJump).toHaveBeenLastCalledWith(expect.objectContaining({ text: "backend" }));
  });
  it("ofrece «Corregir N seguras»", async () => {
    const onFixAllSafe = vi.fn();
    const list = [
      { text: "tambien", from: 0, to: 7, kind: "spelling" as const, suggestions: ["también"], isError: true },
      { text: "teh", from: 10, to: 13, kind: "spelling" as const, suggestions: ["the"], isError: true },
      { text: "subir arriba", from: 20, to: 32, kind: "doubt" as const, suggestions: ["subir"], isError: true },
    ];
    render(<ReviewPanel errors={list} onJump={() => {}} onFixAllSafe={onFixAllSafe} />);
    await userEvent.click(await screen.findByRole("button", { name: "Corregir 2 seguras" }));
    expect(onFixAllSafe).toHaveBeenCalledWith([{ error: list[0], replacement: "también" }, { error: list[1], replacement: "the" }]);
  });
});

describe("ReviewPanel: Agregar al diccionario (RF-2)", () => {
  it("el botón agrega en Global y la flecha deja elegir el alcance", async () => {
    const onAdd = vi.fn(); const user = userEvent.setup();
    render(<ReviewPanel errors={errors} onJump={() => {}} onAdd={onAdd} addScopes={["page", "workspace", "global"]} />);
    await user.click(await screen.findByRole("button", { name: "Agregar al diccionario" }));
    expect(onAdd).toHaveBeenLastCalledWith(errors[0], "global");
    await user.click(button("Elegir dónde agregar"));
    expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent)).toEqual(["Esta página", "Este espacio", "Global"]);
    await user.keyboard("{ArrowDown}{Enter}"); // las flechas del menú no cambian de error
    expect(onAdd).toHaveBeenLastCalledWith(errors[0], "page");
    expect(screen.getByText("1 de 3")).toBeInTheDocument();
  });
  it("al agregar desde el menú va al error siguiente aunque el menú se dibuje fuera del panel", async () => {
    const onJump = vi.fn(); const user = userEvent.setup();
    function Host() {
      const [list, setList] = useState(errors);
      return <ReviewPanel errors={list} onJump={onJump} onAdd={(e) => setList((l) => l.filter((x) => x.text !== e.text))} addScopes={["page", "global"]} />;
    }
    render(<Host />);
    await user.click(await screen.findByRole("button", { name: "Elegir dónde agregar" }));
    await user.click(await screen.findByRole("menuitem", { name: "Esta página" }));
    expect(await screen.findByText("1 de 2")).toBeInTheDocument();
    expect(texts(onJump)).toEqual(["uno", "dos"]);
  });
  it("no se ofrece para reglas de redacción", async () => {
    render(<ReviewPanel errors={[{ text: "de de", from: 1, to: 6, kind: "repeated" }]} onJump={() => {}} onAdd={() => {}} onIgnore={() => {}} />);
    expect(await screen.findByRole("button", { name: "Ignorar" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Agregar al diccionario" })).toBeNull();
  });
});

describe("ReviewPanel: Cambiar por (RF-6 a RF-9)", () => {
  const withSug = [{ text: "cassa", from: 1, to: 6, kind: "spelling" as const, suggestions: ["casa", "caza"] }];
  const show = (props: Partial<React.ComponentProps<typeof ReviewPanel>> = {}) => {
    const on = { onReplace: vi.fn(), onReplaceAll: vi.fn(), onExitField: vi.fn() };
    render(<ReviewPanel errors={withSug} onJump={() => {}} {...on} {...props} />);
    return on;
  };
  it("trae la primera sugerencia con el foco puesto, permite editarla y cambia con Enter", async () => {
    const { onReplace } = show();
    expect(await screen.findByRole("textbox", { name: "Cambiar por" })).toHaveValue("casa");
    expect(field()).toHaveFocus();
    expect(field()).toHaveAttribute("spellcheck", "false");
    await userEvent.keyboard("cosa{Enter}"); // el texto propuesto está seleccionado: se escribe encima
    expect(onReplace).toHaveBeenCalledWith(withSug[0], "cosa");
  });
  it("«Cambiar todas» usa el texto del campo, con el botón y con Ctrl o Cmd+Enter", async () => {
    const { onReplace, onReplaceAll } = show();
    await userEvent.click(await screen.findByRole("button", { name: "Cambiar todas" }));
    expect(onReplaceAll).toHaveBeenLastCalledWith(withSug[0], "casa");
    fireEvent.keyDown(field(), { key: "Enter", ctrlKey: true });
    fireEvent.keyDown(field(), { key: "Enter", metaKey: true });
    expect(onReplaceAll).toHaveBeenCalledTimes(3);
    // Windows AltGr llega como Ctrl+Alt: no debe disparar «Cambiar todas».
    const altGr = new KeyboardEvent("keydown", { key: "Enter", ctrlKey: true, altKey: true, bubbles: true, cancelable: true });
    Object.defineProperty(altGr, "getModifierState", { value: (k: string) => k === "AltGraph" });
    field().dispatchEvent(altGr);
    expect(onReplaceAll).toHaveBeenCalledTimes(3);
    expect(onReplace).not.toHaveBeenCalled();
  });
  it("↑ y ↓ recorren las sugerencias en círculo y las copian al campo", async () => {
    show();
    await screen.findByRole("textbox", { name: "Cambiar por" });
    await userEvent.keyboard("{ArrowDown}"); expect(field()).toHaveValue("caza");
    await userEvent.keyboard("{ArrowDown}"); expect(field()).toHaveValue("casa");
    await userEvent.keyboard("{ArrowUp}"); expect(field()).toHaveValue("caza");
  });
  it("Esc pide volver al editor", async () => {
    const { onExitField } = show();
    await screen.findByRole("textbox", { name: "Cambiar por" });
    await userEvent.keyboard("{Escape}");
    expect(onExitField).toHaveBeenCalledTimes(1);
  });
  it("mientras se compone un carácter (IME) las teclas no hacen nada", async () => {
    const { onReplaceAll, onExitField } = show();
    await screen.findByRole("textbox", { name: "Cambiar por" });
    for (const init of [{ key: "Enter", ctrlKey: true }, { key: "Escape" }, { key: "ArrowDown" }]) fireEvent.keyDown(field(), { ...init, isComposing: true });
    expect(onReplaceAll).not.toHaveBeenCalled();
    expect(onExitField).not.toHaveBeenCalled();
    expect(field()).toHaveValue("casa");
  });
  it("un clic en una sugerencia rellena el campo sin aplicar el cambio", async () => {
    const { onReplace } = show();
    await userEvent.click(await screen.findByRole("button", { name: "Usar «caza»" }));
    expect(field()).toHaveValue("caza");
    expect(field()).toHaveFocus();
    expect(onReplace).not.toHaveBeenCalled();
  });
  it("sin sugerencias deja la palabra original y no permite cambiarla por sí misma", async () => {
    const { onReplace } = show({ errors: [{ text: "xqz", from: 1, to: 4, suggestions: [] }] });
    expect(await screen.findByText("Sin sugerencias")).toBeInTheDocument();
    expect(field()).toHaveValue("xqz");
    expect(button("Cambiar")).toBeDisabled();
    await userEvent.keyboard("{Enter}");
    expect(onReplace).not.toHaveBeenCalled();
  });
  it("las sugerencias se piden una sola vez por palabra aunque cambie la función, y un fallo no deja la carga colgada", async () => {
    const ask = vi.fn(() => Promise.reject(new Error("motor")));
    const rerender = await live(<ReviewPanel errors={[{ text: "constructor", from: 1, to: 12 }]} onJump={() => {}} onReplace={() => {}} resolveSuggestions={() => ask()} />);
    rerender(<ReviewPanel errors={[{ text: "constructor", from: 1, to: 12 }]} onJump={() => {}} onReplace={() => {}} resolveSuggestions={() => ask()} />);
    expect(await within(screen.getByRole("group", { name: "Sugerencias" })).findByText("Sin sugerencias")).toBeInTheDocument();
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it("volver a renderizar con otros hallazgos conserva lo escrito y el foco", async () => {
    const rerender = await live(<ReviewPanel errors={withSug} onJump={() => {}} onReplace={() => {}} />);
    await screen.findByRole("textbox", { name: "Cambiar por" });
    await userEvent.keyboard("cosa");
    rerender(<ReviewPanel errors={[...withSug.map((e) => ({ ...e })), errors[2]!]} onJump={() => {}} onReplace={() => {}} />);
    expect(field()).toHaveValue("cosa");
    expect(field()).toHaveFocus();
  });
  it("F7 con el panel abierto vuelve al campo", async () => {
    show();
    await screen.findByRole("textbox", { name: "Cambiar por" });
    button("Cambiar").focus();
    act(() => { window.dispatchEvent(new Event(SPELL_REVIEW_EVENT)); });
    expect(field()).toHaveFocus();
  });
  it("las sugerencias que llegan tarde no pisan lo que la persona ya escribió (spec 018 RF-7)", async () => {
    let arrive!: (s: string[]) => void;
    const late = () => new Promise<string[]>((r) => { arrive = r; });
    render(<ReviewPanel errors={[{ text: "cassa", from: 1, to: 6 }]} onJump={() => {}} onReplace={() => {}} resolveSuggestions={late} />);
    const box = await screen.findByRole("textbox", { name: "Cambiar por" });
    await userEvent.type(box, "cosa");
    await act(async () => { arrive(["casa"]); });
    expect(screen.getByRole("button", { name: "Usar «casa»" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Cambiar por" })).toHaveValue("cosa");
  });
});
