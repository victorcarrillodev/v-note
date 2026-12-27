import { sanitizeHtml } from "@vnote/shared/html";
import { loneUrl } from "@vnote/modules/weblinks";

type Ctx = {
  event: ClipboardEvent;
  editor: { pasteHTML(html: string): void; pasteText(text: string): unknown };
  defaultPasteHandler: (opts?: Record<string, unknown>) => boolean | undefined;
};

/** Pegado seguro (CL-24): el HTML se sanea siempre; archivos y texto plano siguen el camino normal del editor. `failed`: no quedó nada que pegar. */
export function handlePaste({ event, editor, defaultPasteHandler }: Ctx, failed: () => void): boolean | undefined {
  const cd = event.clipboardData;
  const html = cd?.getData("text/html") ?? "";
  // El manejador de serie inserta `blocknote/html` sin validar, y cualquier web puede escribirlo: si viene, no se le llama.
  if (!cd || (cd.getData("blocknote/html") === "" && (html === "" || cd.files?.length > 0))) return defaultPasteHandler();
  event.preventDefault();
  const clean = sanitizeHtml(html), text = cd.getData("text/plain");
  if (clean.trim() !== "") editor.pasteHTML(clean);
  else if (text.trim() !== "") editor.pasteText(text);
  else failed();
  return true;
}

/** Quien recibe una URL pegada sola. Devuelve `true` si la atendió (el pegado normal ya no corre). */
export type UrlPaste = (url: string) => boolean;

/** Lo copiado en la propia app (spec 018): `internal` devuelve `true` si lo atendió; `failed` avisa cuando no se pudo pegar. */
export type InternalPaste = { internal: (data: DataTransfer, onlyInline: boolean) => boolean; failed: () => void };

/**
 * Pegado seguro más la detección de una URL sola (spec 010, RF-1): se inserta como liga y se ofrece «Pegar como…».
 * Los bloques copiados en la app van antes, para que uno cuyo único texto sea una URL no se vuelva una liga suelta.
 */
export function createPasteHandler(onUrl: UrlPaste, own: InternalPaste) {
  return (ctx: Ctx): boolean | undefined => {
    try {
      const cd = ctx.event.clipboardData;
      if (cd) {
        const url = cd.files.length === 0 ? loneUrl(cd.getData("text/plain")) : null;
        if (own.internal(cd, false) || (url !== null && onUrl(url)) || own.internal(cd, true)) { ctx.event.preventDefault(); return true; }
      }
      return handlePaste(ctx, own.failed);
    } catch {
      own.failed();
      return true;
    }
  };
}
