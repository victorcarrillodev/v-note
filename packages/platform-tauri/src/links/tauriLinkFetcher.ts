import type { FetchedImage, FetchedPage, LinkFetcher } from "@vnote/modules/weblinks";
import type { Invoke } from "../databases/tauriSqlStore";

type Out = { finalUrl: string; contentType: string; body: string };

const fromBase64 = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

/** Lee ligas con el cliente HTTP nativo (Rust): el webview no puede por CORS y la CSP no se abre. Cualquier fallo es `null` (modo manual). */
export class TauriLinkFetcher implements LinkFetcher {
  constructor(private invoke: Invoke) {}

  private async call(url: string, image: boolean): Promise<Out | null> {
    try { return (await this.invoke("link_fetch", { url, image })) as Out; } catch { return null; }
  }

  async fetchPage(url: string): Promise<FetchedPage | null> {
    const o = await this.call(url, false);
    return o ? { html: new TextDecoder().decode(fromBase64(o.body)), finalUrl: o.finalUrl } : null;
  }

  async fetchImage(url: string): Promise<FetchedImage | null> {
    const o = await this.call(url, true);
    return o ? { bytes: fromBase64(o.body), mime: o.contentType } : null;
  }
}
