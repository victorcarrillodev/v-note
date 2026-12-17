import { describe, it, expect, vi } from "vitest";
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Lightbox } from "./Lightbox";
import { TooltipProvider } from "./Tooltip";

const items = [{ src: "blob:a", alt: "Uno", caption: "Pie uno" }, { src: "blob:b", alt: "Dos" }];

function Host({ onClose = () => {} }: { onClose?: () => void }) {
  const [i, setI] = useState(0);
  return <TooltipProvider><Lightbox open onOpenChange={(o) => { if (!o) onClose(); }} items={items} index={i} onIndexChange={setI} /></TooltipProvider>;
}

describe("Lightbox", () => {
  it("muestra la imagen con su pie y navega con flechas", async () => {
    render(<Host />);
    expect(screen.getByRole("img", { name: "Uno" })).toBeTruthy();
    expect(screen.getByText("Pie uno")).toBeTruthy();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("img", { name: "Dos" })).toBeTruthy();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("img", { name: "Uno" })).toBeTruthy();
  });
  it("hace zoom con los botones", async () => {
    render(<Host />);
    const img = screen.getByRole("img", { name: "Uno" });
    await userEvent.click(screen.getByRole("button", { name: "Acercar" }));
    expect(img.style.transform).toContain("scale(1.5)");
    await userEvent.click(screen.getByRole("button", { name: "Ajustar" }));
    expect(img.style.transform).toContain("scale(1)");
  });
  it("se cierra con Escape y con el botón", async () => {
    const onClose = vi.fn();
    render(<Host onClose={onClose} />);
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole("button", { name: "Cerrar" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
  it("admite contenido personalizado por página", async () => {
    function CustomHost() {
      const [i, setI] = useState(0);
      return (
        <TooltipProvider>
          <Lightbox
            open
            onOpenChange={() => {}}
            items={[
              { alt: "Página 1", render: () => <div data-testid="custom-p1">P1</div> },
              { alt: "Página 2", render: () => <div data-testid="custom-p2">P2</div> },
            ]}
            index={i}
            onIndexChange={setI}
          />
        </TooltipProvider>
      );
    }
    render(<CustomHost />);
    expect(screen.getByTestId("custom-p1")).toBeTruthy();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByTestId("custom-p2")).toBeTruthy();
  });
});
