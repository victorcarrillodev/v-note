import { sanitizeHtml } from "@vnote/shared/html";
import { loneUrl } from "@vnote/modules/weblinks";

type Ctx = {
  event: ClipboardEvent;
  editor: { pasteHTML(html: string): void };
  defaultPasteHandler: (opts?: Record<string, unknown>) => boolean | undefined;
};

/** Pegado seguro (CL-24): el HTML se sanea siempre; archivos y texto plano siguen el camino normal del editor. */
export function handlePaste({ event, editor, defaultPasteHandler }: Ctx): boolean | undefined {
  const cd = event.clipboardData;
  if (cd && cd.files && cd.files.length > 0) return defaultPasteHandler();
  const html = cd?.getData("text/html") ?? "";
  if (html === "") return defaultPasteHandler();
  event.preventDefault();
  const clean = sanitizeHtml(html);
  if (clean.trim() !== "") editor.pasteHTML(clean);
  return true;
}

/** Quien recibe una URL pegada sola. Devuelve `true` si la atendió (el pegado normal ya no corre). */
export type UrlPaste = (url: string) => boolean;

/** Pegado seguro más la detección de una URL sola (spec 010, RF-1): se inserta como liga y se ofrece «Pegar como…». */
export function createPasteHandler(onUrl: UrlPaste) {
  return (ctx: Ctx): boolean | undefined => {
    const cd = ctx.event.clipboardData;
    if (cd && cd.files.length === 0) {
      const url = loneUrl(cd.getData("text/plain"));
      if (url && onUrl(url)) { ctx.event.preventDefault(); return true; }
    }
    return handlePaste(ctx);
  };
}
