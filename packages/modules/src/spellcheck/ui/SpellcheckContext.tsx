import { createContext, useContext, type ReactNode } from "react";
import type { SpellServices } from "../application/spellSession";

const Ctx = createContext<SpellServices | null>(null);

/** Las apps inyectan aquí el motor, el diccionario personal y los ajustes; sin proveedor no hay corrector. */
export const SpellcheckProvider = ({ value, children }: { value: SpellServices | null; children: ReactNode }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>;
export const useSpellcheckServices = (): SpellServices | null => useContext(Ctx);
