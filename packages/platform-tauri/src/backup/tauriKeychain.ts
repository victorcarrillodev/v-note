import type { Keychain } from "@vnote/shared";
import type { Invoke } from "../databases/tauriSqlStore";

type CacheEntry = { value: string | null; persisted: boolean };

/**
 * Llavero del sistema (Secret Service en Linux, Credential Manager en Windows, Keychain en macOS) vía Rust.
 *
 * Caché write-through en memoria por `account`: cada secreto se lee del llavero una sola vez por sesión,
 * no se re-escribe si el valor es idéntico, y se invalida en `set`/`delete`. El llavero sigue siendo la
 * única persistencia; la memoria no se escribe a disco ni a respaldo. Un error nativo no se cachea: se
 * propaga y el siguiente acceso reintenta (el almacén de token usa su respaldo en memoria).
 */
export class TauriKeychain implements Keychain {
  private cache = new Map<string, CacheEntry>();
  /** Generación por cuenta: un `get` en vuelo no cachea su resultado si un `set`/`delete`/`clearCache` ocurrió mientras tanto. */
  private gen = new Map<string, number>();
  /** Época global: `clearCache` la sube y ningún `get` iniciado antes cachea su resultado. */
  private epoch = 0;
  private bump(account: string): void { this.gen.set(account, (this.gen.get(account) ?? 0) + 1); }

  constructor(private invoke: Invoke, private service: string) {}

  private async call<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
    try {
      return (await this.invoke(cmd, { service: this.service, ...args })) as T;
    } catch (e) {
      throw e instanceof Error ? e : new Error(String(e));
    }
  }

  async get(account: string): Promise<string | null> {
    const hit = this.cache.get(account);
    if (hit) return hit.value;
    const g = this.gen.get(account) ?? 0;
    const e = this.epoch;
    const v = (await this.call<string | null>("keychain_get", { account })) ?? null;
    if ((this.gen.get(account) ?? 0) === g && this.epoch === e) this.cache.set(account, { value: v, persisted: true });
    return v;
  }

  async set(account: string, secret: string): Promise<void> {
    const prev = this.cache.get(account);
    if (prev?.persisted && prev.value === secret && secret !== "") return; // ya persistido idéntico
    await this.call("keychain_set", { account, secret });
    this.bump(account);
    this.cache.set(account, { value: secret, persisted: true });
  }

  async delete(account: string): Promise<void> {
    await this.call("keychain_delete", { account });
    this.bump(account);
    this.cache.delete(account);
  }

  /** Olvida la caché en memoria (no toca el llavero). */
  clearCache(): void {
    this.epoch++; // invalida también los `get` en vuelo de cuentas aún no cacheadas
    this.cache.clear();
  }
}
