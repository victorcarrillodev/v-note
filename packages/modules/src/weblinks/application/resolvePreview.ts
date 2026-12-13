import { emptyLinkRef, type LinkRef } from "../domain/linkForm";
import type { LinkSettings } from "../domain/linkSettings";
import { parseMetadata } from "../domain/metadata";
import { isPublicHttps } from "../domain/publicUrl";
import type { LinkFetcher } from "../ports/linkFetcher";

/** Guarda la imagen en el almacén del espacio y devuelve su referencia (RF-7). */
export type SaveImage = (bytes: Uint8Array, mime: string) => Promise<string>;

/** Datos de una liga recién pegada. Con el ajuste apagado, sin fetcher o ante cualquier fallo devuelve la liga vacía para escribirla a mano (RF-4, RF-5, RF-6). */
export async function resolvePreview(url: string, settings: LinkSettings, fetcher: LinkFetcher | null, saveImage?: SaveImage): Promise<LinkRef> {
  const ref = emptyLinkRef(url);
  if (!settings.fetchPreview || !fetcher || !isPublicHttps(url)) return ref;
  try {
    const page = await fetcher.fetchPage(url);
    if (!page) return ref;
    const meta = parseMetadata(page.html, page.finalUrl || url);
    ref.title = meta.title; ref.description = meta.description;
    if (meta.imageUrl && saveImage) {
      const img = await fetcher.fetchImage(meta.imageUrl).catch(() => null);
      if (img) ref.image = await saveImage(img.bytes, img.mime).catch(() => "");
    }
  } catch { /* modo manual */ }
  return ref;
}
