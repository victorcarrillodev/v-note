// Persistencia de la lista personal (global del usuario, S6). Guarda y devuelve la lista completa.
export interface PersonalDictionaryStore {
  /** `null` si nunca se escribió (o no se puede leer): vacío significa «se quitaron todas» y así se sincroniza. */
  read(): Promise<string[] | null>;
  write(words: string[]): Promise<void>;
}
