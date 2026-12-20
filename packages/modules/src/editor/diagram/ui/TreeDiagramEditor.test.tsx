import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithI18n } from "../../session/ui/testSupport/renderWithI18n";
import { addChild, newTree, parseTree, serializeTree } from "@vnote/modules/content";
import { TreeDiagramEditor } from "./TreeDiagramEditor";

const seed = () => serializeTree(addChild(newTree("Centro"), "root", "Hijo", "h1").ok ? (addChild(newTree("Centro"), "root", "Hijo", "h1") as { ok: true; value: { tree: ReturnType<typeof newTree> } }).value.tree : newTree(""));

describe("TreeDiagramEditor (spec 017, T-032)", () => {
  it("cambia la disposición en un clic sin perder datos", async () => {
    const saved: string[] = [];
    await renderWithI18n(<TreeDiagramEditor value={seed()} onChange={(t) => saved.push(t)} />);
    expect(screen.getByTestId("tree-diagram")).toHaveAttribute("data-layout", "orgchart");
    await userEvent.click(screen.getByRole("radio", { name: "Mapa mental" }));
    expect(screen.getByTestId("tree-diagram")).toHaveAttribute("data-layout", "mindmap");
    const back = parseTree(saved.at(-1)!);
    expect(back.ok && back.value.layoutMode).toBe("mindmap");
    expect(back.ok && back.value.root.children[0]!.text).toBe("Hijo");
  });

  it("añade un hijo, permite deshacer y, bloqueado, no muestra el panel de edición", async () => {
    const onChange = vi.fn();
    const { unmount } = await renderWithI18n(<TreeDiagramEditor value={seed()} onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Agregar hijo" }));
    expect(document.querySelectorAll("[data-node-id]")).toHaveLength(3);
    await userEvent.click(screen.getByRole("button", { name: "Deshacer" }));
    expect(document.querySelectorAll("[data-node-id]")).toHaveLength(2);
    unmount();
    await renderWithI18n(<TreeDiagramEditor value={seed()} onChange={onChange} editable={false} />);
    expect(screen.queryByRole("region", { name: /nodo/i })).toBeNull();
    expect(screen.getByRole("button", { name: "Acercar" })).toBeInTheDocument();
  });
});
