/** Puerto del llavero del sistema (libsecret, Credential Manager, Keychain). En el navegador no existe: se usa solo memoria. */
export interface Keychain {
  get(account: string): Promise<string | null>;
  set(account: string, secret: string): Promise<void>;
  delete(account: string): Promise<void>;
}

/** «Llavero» solo en memoria (web y pruebas): el secreto se pierde al recargar y nunca toca el disco (constitución, art. 6). */
export class MemoryKeychain implements Keychain {
  private data = new Map<string, string>();
  async get(account: string) { return this.data.get(account) ?? null; }
  async set(account: string, secret: string) { this.data.set(account, secret); }
  async delete(account: string) { this.data.delete(account); }
}
