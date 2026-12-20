import { createContext, useContext, type ReactNode } from "react";
import type { BlockSpellMode } from "@vnote/modules/spellcheck";

export interface BlockSpellApi {
  getMode: (blockId: string) => BlockSpellMode | undefined;
  setMode: (blockId: string, mode: BlockSpellMode | undefined) => void;
}

const Ctx = createContext<BlockSpellApi | null>(null);

export const BlockSpellProvider = ({ value, children }: { value: BlockSpellApi | null; children: ReactNode }) => (
  <Ctx.Provider value={value}>{children}</Ctx.Provider>
);

export const useBlockSpell = (): BlockSpellApi | null => useContext(Ctx);
