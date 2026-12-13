import { parseLinkSettings, serializeLinkSettings, type LinkSettings } from "../domain/linkSettings";

/** Lo mínimo del almacén de preferencias del dispositivo. */
export interface PrefsLike { get(key: string): string | null; set(key: string, value: string): void }

const KEY = "links";
export const loadLinkSettings = (prefs: PrefsLike): LinkSettings => parseLinkSettings(prefs.get(KEY));
export const saveLinkSettings = (prefs: PrefsLike, s: LinkSettings): void => prefs.set(KEY, serializeLinkSettings(s));
