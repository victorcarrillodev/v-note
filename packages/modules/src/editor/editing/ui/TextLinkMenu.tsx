import { useEffect, useState } from "react";
import type { LooseEditor } from "./looseEditor";
import { useTranslation } from "react-i18next";
import { Button, FloatingToolbar, TextField } from "@vnote/shared/design";
import { loneUrl, type LinkForm } from "@vnote/modules/weblinks";
import type { WeblinkServices } from "@vnote/modules/weblinks/ui";
import { FormSwitch } from "./WebLinkViews";
import { convertRange } from "./linkOps";

// Menú flotante de una liga de texto (spec 010, RF-2 / T-011): cambiar forma, copiar, abrir y quitar.
type Ed = LooseEditor;
interface Hit { from: number; to: number; href: string; text: string; x: number; y: number }

/** Rango continuo con la misma liga alrededor del cursor, o null si el cursor no está dentro de una. */
function linkAt(editor: Ed): Hit | null {
  const view = editor.prosemirrorView;
  if (!view) return null;
  const { $from, $to } = view.state.selection;
  if (!$from.sameParent($to)) return null;
  // `marks()` omite la liga (no es inclusiva) al inicio del texto: se mira el nodo que sigue al cursor.
  const href = ((($from.nodeAfter?.marks ?? []) as Ed[])).find((m) => m.type.name === "link")?.attrs.href as string | undefined;
  if (!href) return null;
  const runs: { s: number; e: number }[] = []; // tramos de texto seguidos con esa misma liga
  const base = $from.start();
  $from.parent.forEach((child: Ed, offset: number) => {
    if (!child.isText || !child.marks.some((m: Ed) => m.type.name === "link" && m.attrs.href === href)) return;
    const s = base + offset, last = runs[runs.length - 1];
    if (last && last.e === s) last.e = s + child.nodeSize; else runs.push({ s, e: s + child.nodeSize });
  });
  const run = runs.find((r) => r.s <= $from.pos && $to.pos <= r.e);
  if (!run) return null;
  const doc = view.state.doc, from = run.s, end = run.e;
  const at = view.coordsAtPos(from);
  return { from, to: end, href, text: doc.textBetween(from, end), x: at.left, y: at.bottom };
}

export function TextLinkMenu({ editor, services }: { editor: Ed; services: WeblinkServices | null }) {
  const { t } = useTranslation();
  const [hit, setHit] = useState<Hit | null>(null);
  const [copied, setCopied] = useState(false);
  const [text, setText] = useState(""), [href, setHref] = useState("");
  const key = hit ? `${hit.from}|${hit.href}|${hit.text}` : "";
  useEffect(() => { if (hit) { setText(hit.text); setHref(hit.href); } }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const check = () => setHit(editor.isEditable ? linkAt(editor) : null);
    const off = editor.onSelectionChange?.(check), offChange = editor.onChange?.(check);
    document.addEventListener("selectionchange", check); // respaldo: la selección también cambia por código
    return () => { if (typeof off === "function") off(); if (typeof offChange === "function") offChange(); document.removeEventListener("selectionchange", check); };
  }, [editor]);
  useEffect(() => {
    if (!hit) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setHit(null); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [hit]);
  if (!hit) return null;
  const pick = (f: LinkForm) => {
    setHit(null);
    // Si el texto es la propia URL no sirve como título.
    convertRange(editor, hit.from, hit.to, f, { url: hit.href, title: hit.text === hit.href ? "" : hit.text }, services);
  };
  // Editar el texto y la dirección sin salir del menú; se aplican al salir del campo.
  const editText = () => { if (text && text !== hit.text) editor.transact((tr: Ed) => tr.replaceWith(hit.from, hit.to, editor.pmSchema.text(text, [editor.pmSchema.marks.link.create({ href: hit.href })]))); };
  const editUrl = () => { const u = loneUrl(href); if (u && u !== hit.href) editor.transact((tr: Ed) => tr.removeMark(hit.from, hit.to, editor.pmSchema.marks.link).addMark(hit.from, hit.to, editor.pmSchema.marks.link.create({ href: u }))); };
  const remove = () => { setHit(null); editor.transact((tr: Ed) => tr.removeMark(hit.from, hit.to, editor.pmSchema.marks.link)); };
  const copy = () => { void navigator.clipboard?.writeText(hit.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }).catch(() => {}); };
  return (
    <FloatingToolbar x={hit.x} y={hit.y} label={t("weblinks.linkMenu")} data-text-link-menu className="min-w-64">
      <div onBlur={editText}><TextField label={t("weblinks.fields.text")} value={text} onChange={setText} /></div>
      <div onBlur={editUrl}><TextField label={t("weblinks.fields.url")} type="url" value={href} onChange={setHref} /></div>
      <FormSwitch current="text" url={hit.href} onPick={pick} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => (services?.openUrl ? services.openUrl(hit.href) : window.open(hit.href, "_blank", "noopener,noreferrer"))}>{t("weblinks.open")}</Button>
        <Button size="sm" onClick={copy} aria-live="polite">{copied ? t("weblinks.copied") : t("weblinks.copy")}</Button>
        <Button size="sm" variant="danger" onClick={remove}>{t("weblinks.remove")}</Button>
      </div>
    </FloatingToolbar>
  );
}
