import { embedFor, hostOf, resolvePreview, type LinkForm } from "@vnote/modules/weblinks";
import type { WeblinkServices } from "@vnote/modules/weblinks/ui";

// Operaciones del editor sobre ligas (spec 010): cambiar de forma conservando la URL y rellenar metadatos.
// El editor se tipa suelto: el esquema propio de la app no es el genérico de BlockNote (como en el resto de la capa de edición).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ed = any;

export interface LinkInfo { url: string; title: string }

const cardProps = (l: LinkInfo, extra: Record<string, string> = {}) => ({ url: l.url, title: l.title, ...extra });
const textOf = (l: LinkInfo) => l.title || hostOf(l.url);

/** Contenido en línea de una liga en forma de texto o mención. */
export const inlineLink = (form: "text" | "mention", l: LinkInfo) =>
  form === "text" ? [{ type: "link", href: l.url, content: textOf(l) }] : [{ type: "linkMention", props: { url: l.url, title: l.title } }];

/** Guarda la imagen de vista previa como adjunto del espacio y devuelve su dirección `asset:`. */
const saveImage = (editor: Ed) => async (bytes: Uint8Array, mime: string): Promise<string> => {
  if (!editor.uploadFile) return "";
  const r = await editor.uploadFile(new File([bytes as BlobPart], "preview", { type: mime }));
  return typeof r === "string" ? r : "";
};

/** Lee los metadatos (si el ajuste está encendido y hay lector) y rellena la tarjeta si sigue igual que cuando se creó. */
export async function fillCard(editor: Ed, blockId: string, url: string, services: WeblinkServices | null, force = false): Promise<void> {
  if (!services) return;
  // `force` = el usuario pidió la vista previa con un clic: eso ya es consentimiento, aunque el ajuste esté apagado.
  const ref = await resolvePreview(url, force ? { ...services.settings(), fetchPreview: true } : services.settings(), services.fetcher, saveImage(editor));
  if (!ref.title && !ref.description && !ref.image) return;
  const b = editor.getBlock(blockId);
  if (!b || b.type !== "linkCard" || b.props.url !== url || (!force && b.props.title && b.props.title !== hostOf(url))) return; // el usuario ya la tocó
  editor.updateBlock(b, { props: { title: ref.title || b.props.title, description: ref.description, image: ref.image } });
}

/** Igual para una mención en línea: busca la mención sin título de esa URL y le pone el de la página. */
export async function fillMention(editor: Ed, url: string, services: WeblinkServices | null, force = false): Promise<void> {
  if (!services) return;
  const ref = await resolvePreview(url, force ? { ...services.settings(), fetchPreview: true } : services.settings(), services.fetcher);
  const view = editor.prosemirrorView;
  if (!ref.title || !view) return;
  let at = -1;
  view.state.doc.descendants((n: Ed, pos: number) => { if (at < 0 && n.type.name === "linkMention" && n.attrs.url === url && (force || !n.attrs.title)) at = pos; });
  if (at >= 0) editor.transact((tr: Ed) => tr.setNodeMarkup(at, undefined, { url, title: ref.title }));
}

const blockIdAt = (editor: Ed, pos: number): string | null => {
  const $p = editor.prosemirrorView.state.doc.resolve(pos);
  for (let d = $p.depth; d >= 0; d--) if ($p.node(d).type.name === "blockContainer") return $p.node(d).attrs.id as string;
  return null;
};

/** ¿Puede esa liga mostrarse como embed? */
export const canEmbed = (url: string) => embedFor(url) !== null;

/** Convierte un bloque tarjeta/embed a otra forma sin perder la URL. */
export function convertBlock(editor: Ed, block: Ed, to: LinkForm, services: WeblinkServices | null): void {
  const url = block.props.url as string, info: LinkInfo = { url, title: block.type === "linkCard" ? block.props.title : "" };
  if (to === "card" || to === "embed") {
    const type = to === "embed" ? "embed" : "linkCard";
    if (block.type === type || (to === "embed" && !canEmbed(url))) return;
    const [nb] = editor.replaceBlocks([block], [{ type, props: type === "embed" ? { url } : cardProps(info) }]);
    if (type === "linkCard") void fillCard(editor, nb.id, url, services);
    return;
  }
  editor.replaceBlocks([block], [{ type: "paragraph", content: inlineLink(to, info) }]);
  if (to === "mention" && !info.title) void fillMention(editor, url, services);
}

/** Convierte una liga en línea (texto o mención, en `from..to`) a otra forma. */
export function convertRange(editor: Ed, from: number, to: number, form: LinkForm, l: LinkInfo, services: WeblinkServices | null): void {
  const view = editor.prosemirrorView;
  if (!view) return;
  const schema = editor.pmSchema as Ed, { nodes, marks } = schema;
  if (form === "text" || form === "mention") {
    const node = form === "text" ? schema.text(textOf(l), [marks.link.create({ href: l.url })]) : nodes.linkMention.create({ url: l.url, title: l.title });
    editor.transact((tr: Ed) => tr.replaceWith(from, to, node));
    if (form === "mention" && !l.title) void fillMention(editor, l.url, services);
    return;
  }
  if (form === "embed" && !canEmbed(l.url)) return;
  const id = blockIdAt(editor, from);
  editor.transact((tr: Ed) => tr.delete(from, to));
  const ref = id ? editor.getBlock(id) : null;
  if (!ref) return;
  const nb = form === "embed" ? { type: "embed", props: { url: l.url } } : { type: "linkCard", props: cardProps(l, { title: l.title || hostOf(l.url) }) };
  const empty = Array.isArray(ref.content) && ref.content.length === 0;
  const [made] = empty ? editor.replaceBlocks([ref], [nb]) : editor.insertBlocks([nb], ref, "after");
  if (form === "card") void fillCard(editor, made.id, l.url, services);
}
