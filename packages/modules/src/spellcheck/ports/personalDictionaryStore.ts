// Persistencia de la lista personal (global del usuario, S6). Guarda y devuelve la lista completa.
export interface PersonalDictionaryStore {
  read(): Promise<string[]>;
  write(words: string[]): Promise<void>;
}
