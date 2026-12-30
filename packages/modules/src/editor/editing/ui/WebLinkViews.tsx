import { useEffect, useState } from "react";
import type { LooseEditor } from "./looseEditor";
import { useTranslation } from "react-i18next";
import { ActionBar, Button, Icon, MUTED, Popover, Segmented, TextArea, TextField, Tooltip } from "@vnote/shared/design";
import { embedFor, hostOf, loneUrl, LINK_FORMS, type LinkForm } from "@vnote/modules/weblinks";
import { useWeblinkServices } from "@vnote/modules/weblinks/ui";
import { canEmbed, convertBlock, convertRange, fillCard, fillMention, type LinkInfo } from "./linkOps";

// Vistas de las ligas web (spec 010): tarjeta, embed y mención, con el selector de forma de cada una.
// Solo componentes y tokens del sistema de diseño (spec 011): sin CSS propio.
type Ed = LooseEditor;

const WRAP = "w-full overflow-hidden rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] transition-colors hover:border-[var(--c-accent)]";

/** Selector segmentado para cambiar la forma de la liga (RF-2). */
export function FormSwitch({ current, url, onPick }: { current: LinkForm; url: string; onPick: (f: LinkForm) => void }) {
  const { t } = useTranslation();
  return <Segmented compact label={t("weblinks.changeForm")} value={current} onChange={(f) => f !== current && onPick(f as LinkForm)} options={LINK_FORMS.map((f) => ({ value: f, label: t(`weblinks.forms.${f}`), disabled: f === "embed" && !canEmbed(url) }))} />;
}

/** Resuelve una imagen guardada (`asset:`) a una URL que el navegador pueda mostrar. */
function useResolved(editor: Ed, url: string): string | null {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    if (!url) { setSrc(null); return; }
    void Promise.resolve(editor.resolveFileUrl ? editor.resolveFileUrl(url) : url).then((u: string) => { if (alive) setSrc(u); }).catch(() => { if (alive) setSrc(null); });
    return () => { alive = false; };
  }, [editor, url]);
  return src;
}

export function LinkCardView({ block, editor }: { block: Ed; editor: Ed }) {
  const { t } = useTranslation();
  const services = useWeblinkServices();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({ title: "", description: "", url: "" });
  const [newUrl, setNewUrl] = useState("");
  const { url, title, description, image } = block.props as { url: string; title: string; description: string; image: string };
  const src = useResolved(editor, image);
  if (!url) {
    const add = () => {
      const v = loneUrl(newUrl);
      if (!v) return;
      editor.updateBlock(block, { props: { url: v, title: hostOf(v) } });
      void fillCard(editor, block.id, v, services);
    };
    return (
      <form contentEditable={false} className={`${WRAP} flex items-end gap-2 p-3`} onSubmit={(e) => { e.preventDefault(); add(); }}>
        <TextField className="min-w-0" label={t("weblinks.fields.url")} value={newUrl} onChange={setNewUrl} placeholder="https://…" />
        <Button type="submit" variant="primary">{t("weblinks.fields.add")}</Button>
      </form>
    );
  }
  const toggleEdit = () => {
    if (!editing) { setDraft({ title, description, url }); setEditing(true); return; }
    const v = loneUrl(draft.url) ?? url;
    editor.updateBlock(block, { props: { title: draft.title, description: draft.description, url: v } });
    setEditing(false);
  };
  const refresh = async () => { setBusy(true); try { await fillCard(editor, block.id, url, services, true); } finally { setBusy(false); } };
  const bare = !description && !image;
  return (
    <div data-link-card-wrap contentEditable={false} className={WRAP}>
      {editing ? (
        <div className="flex flex-col gap-3 p-4">
          <TextField label={t("weblinks.fields.title")} value={draft.title} onChange={(v) => setDraft({ ...draft, title: v })} />
          <TextArea label={t("weblinks.fields.description")} value={draft.description} onChange={(v) => setDraft({ ...draft, description: v })} />
          <TextField label={t("weblinks.fields.url")} value={draft.url} onChange={(v) => setDraft({ ...draft, url: v })} />
        </div>
      ) : (
        <>
          <a data-link-card href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => { if (services?.openUrl) { e.preventDefault(); services.openUrl(url); } }} className="flex min-h-28 flex-col-reverse items-stretch text-[var(--c-text)] no-underline sm:flex-row">
            <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 p-4">
              <strong className="line-clamp-2 font-semibold leading-snug">{title || hostOf(url)}</strong>
              {description && <span className={`${MUTED} line-clamp-2`}>{description}</span>}
              <span className={`${MUTED} flex items-center gap-1`}><Icon name="link" size={14} /><span className="truncate">{hostOf(url)}</span></span>
            </span>
            <span aria-hidden="true" className={`relative grid shrink-0 place-items-center bg-[var(--c-raised)] text-[var(--c-text-muted)] ${src ? "h-36 sm:h-auto sm:w-44" : "hidden sm:grid sm:w-24"}`}>
              {src ? <img src={src} alt="" loading="lazy" className="absolute inset-3 h-[calc(100%-1.5rem)] w-[calc(100%-1.5rem)] object-contain" /> : <Icon name="link" size={24} />}
            </span>
          </a>
          {bare && editor.isEditable && <p className={`${MUTED} px-4 pb-3`}>{services?.fetcher ? t("weblinks.bareHint") : t("weblinks.bareHintWeb")}</p>}
        </>
      )}
      {editor.isEditable && (
        <ActionBar end={<>
          {services?.fetcher && <Button size="sm" variant={bare ? "primary" : "secondary"} loading={busy} onClick={() => void refresh()}>{t("weblinks.fetch")}</Button>}
          <Button size="sm" onClick={toggleEdit}>{editing ? t("weblinks.done") : t("weblinks.edit")}</Button>
        </>}>
          <FormSwitch current="card" url={url} onPick={(f) => convertBlock(editor, block, f, services)} />
        </ActionBar>
      )}
    </div>
  );
}

export function EmbedView({ block, editor }: { block: Ed; editor: Ed }) {
  const { t } = useTranslation();
  const services = useWeblinkServices();
  const url = block.props.url as string;
  const info = embedFor(url);
  return (
    <div data-embed contentEditable={false} className={WRAP}>
      {info ? (
        <div className="w-full overflow-hidden bg-[var(--c-raised)]" style={{ aspectRatio: String(info.ratio) }}>
          <iframe src={info.src} title={t("weblinks.embedTitle", { site: info.title })} className="h-full w-full border-0" loading="lazy" allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" referrerPolicy="strict-origin-when-cross-origin" />
        </div>
      ) : <p role="note" className={`${MUTED} p-4`}>{t("weblinks.embedUnavailable")}</p>}
      {editor.isEditable && <ActionBar><FormSwitch current="embed" url={url} onPick={(f) => convertBlock(editor, block, f, services)} /></ActionBar>}
    </div>
  );
}

/** Mención de una liga web en línea: chip con el título del sitio y un panel para renombrar, obtener datos o cambiar de forma. */
export function LinkMentionView({ url, title, editor }: { url: string; title: string; editor: Ed }) {
  const { t } = useTranslation();
  const services = useWeblinkServices();
  const [open, setOpen] = useState(false);
  const [el, setEl] = useState<HTMLSpanElement | null>(null);
  const [name, setName] = useState(title);
  useEffect(() => setName(title), [title]);
  const info: LinkInfo = { url, title };
  // Posición de esta mención: el nodo del documento cuya vista contiene este elemento.
  const posOf = (): number => {
    const view = editor.prosemirrorView;
    if (!el || !view) return -1;
    let at = -1;
    view.state.doc.descendants((n: Ed, pos: number) => {
      if (at < 0 && n.type.name === "linkMention") { const dom = view.nodeDOM(pos) as Node | null; if (dom && (dom === el || dom.contains(el))) at = pos; }
    });
    return at;
  };
  const pick = (f: LinkForm) => {
    const pos = posOf();
    if (pos < 0) return;
    setOpen(false);
    convertRange(editor, pos, pos + 1, f, info, services);
  };
  const rename = () => {
    const pos = posOf();
    if (pos >= 0 && name !== title) editor.transact((tr: Ed) => tr.setNodeMarkup(pos, undefined, { url, title: name }));
  };
  return (
    <span ref={setEl} contentEditable={false} data-link-mention={url} className="inline-flex items-baseline gap-0.5">
      <Tooltip label={url}>
        <a href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => { if (services?.openUrl) { e.preventDefault(); services.openUrl(url); } }} className="inline-flex max-w-[24ch] items-center gap-1 rounded-[var(--radius-full)] bg-[var(--chip-info-bg)] px-2 leading-normal text-[var(--chip-info-fg)] no-underline hover:underline">
          <Icon name="link" size={14} /><span className="truncate">{title || hostOf(url)}</span>
        </a>
      </Tooltip>
      {editor.isEditable && (
        <Popover open={open} onOpenChange={(o) => { if (!o) rename(); setOpen(o); }} trigger={<Button variant="ghost" size="sm" aria-label={t("weblinks.changeForm")} aria-expanded={open} className="!h-5 !px-1"><Icon name="collapse" size={14} /></Button>}>
          <div data-link-pop className="flex flex-col gap-3 p-1">
            <div onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); rename(); setOpen(false); } }}>
              <TextField label={t("weblinks.fields.title")} value={name} onChange={setName} placeholder={hostOf(url)} />
            </div>
            <FormSwitch current="mention" url={url} onPick={pick} />
            {services?.fetcher && <Button size="sm" onClick={() => void fillMention(editor, url, services, true)}>{t("weblinks.fetch")}</Button>}
          </div>
        </Popover>
      )}
    </span>
  );
}
