export interface FetchedPage { html: string; finalUrl: string }
export interface FetchedImage { bytes: Uint8Array; mime: string }

/** Lectura de una liga desde la plataforma. Solo se usa con el ajuste encendido. `null` = no disponible o falló (RF-6): la tarjeta queda en modo manual. */
export interface LinkFetcher {
  fetchPage(url: string): Promise<FetchedPage | null>;
  fetchImage(url: string): Promise<FetchedImage | null>;
}
