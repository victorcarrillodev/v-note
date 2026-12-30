import { createContext, useContext, type ReactNode } from "react";
import type { LinkSettings } from "../domain/linkSettings";
import type { LinkFetcher } from "../ports/linkFetcher";

/** Lo que la app aporta al editor para las ligas: el lector nativo (solo escritorio), el ajuste vigente y la apertura externa. */
export interface WeblinkServices { fetcher: LinkFetcher | null; settings: () => LinkSettings; openUrl?: (url: string) => void }

const Ctx = createContext<WeblinkServices | null>(null);
export const WeblinksProvider = ({ value, children }: { value: WeblinkServices | null; children: ReactNode }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>;
/** Sin proveedor (pruebas, web sin lector) las ligas funcionan en modo manual. */
export const useWeblinkServices = (): WeblinkServices | null => useContext(Ctx);
