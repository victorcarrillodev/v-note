import { describe, it, expect, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithDictionaries } from "@vnote/shared/testing";
import { spellcheckEsMX } from "../i18n/es-MX";
import { spellcheckEn } from "../i18n/en";
import { SPELL_WORKSPACE_EVENT, type SpellSession } from "../application/spellSession";
import { WorkspaceReviewHost } from "./WorkspaceReviewHost";

const session = { analyze: async (t: string) => [...t.matchAll(/zz\w*/g)].map((m) => ({ text: m[0], start: m.index!, end: m.index! + m[0].length })) } as unknown as SpellSession;
const source = async () => [
  { pageId: "a", title: "Limpia", text: "todo bien" },
  { pageId: "b", title: "Con errores", text: "zzuno\nzzdos" },
];

describe("WorkspaceReviewHost", () => {
  it("el evento lo abre, lista solo páginas con errores y «Abrir» navega", async () => {
    const onOpenPage = vi.fn();
    await renderWithDictionaries(<WorkspaceReviewHost source={source} session={session} onOpenPage={onOpenPage} />, { "es-MX": spellcheckEsMX, en: spellcheckEn });
    expect(screen.queryByRole("region", { name: "Revisión de todo el espacio" })).toBeNull();
    act(() => { window.dispatchEvent(new Event(SPELL_WORKSPACE_EVENT)); });
    expect(await screen.findByText("Con errores")).toBeInTheDocument();
    expect(screen.queryByText("Limpia")).toBeNull();
    expect(screen.getByText("Corrección ortográfica: 2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Abrir" }));
    expect(onOpenPage).toHaveBeenCalledWith("b");
  });
  it("sin errores lo dice", async () => {
    await renderWithDictionaries(<WorkspaceReviewHost source={async () => []} session={session} onOpenPage={() => {}} />, { "es-MX": spellcheckEsMX, en: spellcheckEn });
    act(() => { window.dispatchEvent(new Event(SPELL_WORKSPACE_EVENT)); });
    expect(await screen.findByText("No hay errores en ninguna página.")).toBeInTheDocument();
  });
});
