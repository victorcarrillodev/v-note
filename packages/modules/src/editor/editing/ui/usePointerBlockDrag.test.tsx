import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { BlockNoteEditor } from "@blocknote/core";
import { usePointerBlockDrag } from "./usePointerBlockDrag";

/** Editor con tres bloques de 20 px de alto cada 30 px y un asa en el menú lateral. Sin diseño en jsdom: se fijan los rectángulos. */
function setup(ids = ["a", "b", "c"]) {
  document.body.innerHTML = `<div class="bn-container"><div class="bn-editor">
    ${ids.map((id) => `<div class="bn-block-outer" data-id="${id}"><div class="bn-block"><div class="bn-block-content"></div></div></div>`).join("")}
  </div><div class="bn-side-menu"><span draggable="true" id="handle"></span></div></div>`;
  document.querySelectorAll<HTMLElement>(".bn-block-content").forEach((el, i) => {
    el.getBoundingClientRect = () => ({ top: i * 30, bottom: i * 30 + 20, left: 0, width: 100 }) as DOMRect;
  });
  const editor = {
    domElement: document.querySelector(".bn-editor"),
    transact: (fn: () => void) => fn(),
    getBlock: (id: string) => ({ id }),
    removeBlocks: vi.fn(),
    insertBlocks: vi.fn(),
  };
  return editor;
}

const fire = (type: string, clientY: number, target: EventTarget = document) =>
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientY, button: 0 }));

describe("usePointerBlockDrag (RF-7, RF-8)", () => {
  it("arrastrar el asa del bloque a debajo de c lo mueve allí y la línea desaparece al soltar", () => {
    const editor = setup();
    renderHook(() => usePointerBlockDrag(editor as never, "a"));
    fire("pointerdown", 5, document.getElementById("handle")!);
    fire("pointermove", 40);
    expect(document.querySelector("[data-drop-indicator]")).not.toBeNull();
    fire("pointermove", 75);
    fire("pointerup", 75);
    expect(editor.removeBlocks).toHaveBeenCalledWith(["a"]);
    expect(editor.insertBlocks).toHaveBeenCalledWith([{ id: "a" }], "c", "after");
    expect(document.querySelector("[data-drop-indicator]")).toBeNull();
  });

  it("un clic sin moverse no mueve nada (abre el menú del asa como siempre)", () => {
    const editor = setup();
    renderHook(() => usePointerBlockDrag(editor as never, "a"));
    fire("pointerdown", 5, document.getElementById("handle")!);
    fire("pointerup", 6);
    expect(editor.insertBlocks).not.toHaveBeenCalled();
  });

  it("soltar fuera del editor cancela sin mover (RF-9)", () => {
    const editor = setup();
    document.querySelector<HTMLElement>(".bn-container")!.getBoundingClientRect = () => ({ top: 0, bottom: 80, left: 100, right: 300, width: 200 }) as DOMRect;
    renderHook(() => usePointerBlockDrag(editor as never, "a"));
    const at = (type: string, clientX: number, clientY: number, target: EventTarget = document) =>
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, button: 0 }));
    at("pointerdown", 60, 5, document.getElementById("handle")!); // el asa, a la izquierda del contenedor
    at("pointermove", 60, 75);
    at("pointermove", 500, 75);
    at("pointerup", 500, 75);
    expect(editor.insertBlocks).not.toHaveBeenCalled();
  });

  it("arrastrar en vertical a la altura del asa (a la izquierda del texto) no cancela", () => {
    const editor = setup();
    document.querySelector<HTMLElement>(".bn-container")!.getBoundingClientRect = () => ({ top: 0, bottom: 80, left: 100, right: 300, width: 200 }) as DOMRect;
    renderHook(() => usePointerBlockDrag(editor as never, "a"));
    const at = (type: string, clientY: number, target: EventTarget = document) =>
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: 60, clientY, button: 0 }));
    at("pointerdown", 5, document.getElementById("handle")!);
    at("pointermove", 75);
    at("pointerup", 75);
    expect(editor.insertBlocks).toHaveBeenCalledWith([{ id: "a" }], "c", "after");
  });
});

/** T-020: con un editor BlockNote real, el orden del documento cambia de verdad (o no cambia con Escape). */
describe("reordenar bloques con BlockNote (T-020)", () => {
  function real() {
    const editor = BlockNoteEditor.create({ initialContent: ["uno", "dos", "tres"].map((text) => ({ type: "paragraph" as const, content: text })) });
    const ids = editor.document.map((b) => b.id);
    setup(ids);
    const order = () => editor.document.map((b) => (b.content as { text: string }[])[0]!.text);
    return { editor, ids, order };
  }

  it("arrastrar el bloque 1 debajo del 3 cambia el orden", () => {
    const { editor, ids, order } = real();
    renderHook(() => usePointerBlockDrag(editor, ids[0]));
    fire("pointerdown", 5, document.getElementById("handle")!);
    fire("pointermove", 75);
    fire("pointerup", 75);
    expect(order()).toEqual(["dos", "tres", "uno"]);
  });

  it("Escape durante el arrastre lo deja igual (RF-9)", () => {
    const { editor, ids, order } = real();
    renderHook(() => usePointerBlockDrag(editor, ids[0]));
    fire("pointerdown", 5, document.getElementById("handle")!);
    fire("pointermove", 75);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    expect(document.querySelector("[data-drop-indicator]")).toBeNull();
    fire("pointerup", 75);
    expect(order()).toEqual(["uno", "dos", "tres"]);
  });
});
