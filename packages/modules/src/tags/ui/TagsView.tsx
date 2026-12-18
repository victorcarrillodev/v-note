import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { TAG_COLORS, type TagWithUses } from "@vnote/modules/tags";
import { Button, Input, PlainButton } from "@vnote/shared/design";
import { ConfirmDialog } from "@vnote/shared/design";
import { IconButton } from "@vnote/shared/design";
import { ViewLayout, ViewSection } from "@vnote/shared/design";
import { EmptyState } from "@vnote/shared/feedback";
import type { TagsUiPort } from "../ports/tagsUi";
import { Popover } from "@vnote/shared/design";
import { AccentPicker } from "@vnote/modules/content/ui";
import { TagChip, tagSwatch } from "./TagChip";

type PageRef = { id: string; title: string };
type StickyTagRef = { id: string; boardId: string; title: string };

export interface StickyTagsIntegration {
  listByTag: (tagName: string) => Promise<StickyTagRef[]>;
  onOpenSticky: (boardId: string, noteId: string) => void;
}

/** Etiquetas del espacio: ver todas, renombrar, cambiar el color, eliminar y listar las páginas y sticky notes que las usan. */
export function TagsView({ controller, onOpenPage, stickyTags }: { controller: TagsUiPort; onOpenPage: (id: string) => void; stickyTags?: StickyTagsIntegration }) {
  const { t } = useTranslation();
  const [tags, setTags] = useState<TagWithUses[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [pages, setPages] = useState<PageRef[]>([]);
  const [stickies, setStickies] = useState<StickyTagRef[]>([]);
  const [pending, setPending] = useState<TagWithUses | null>(null);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [newError, setNewError] = useState<string | null>(null);
  const reload = useCallback(async () => setTags(await controller.tags.list()), [controller]);
  useEffect(() => { void reload(); }, [reload]);

  const showPages = async (id: string, name: string) => {
    if (open === id) { setOpen(null); return; }
    const ids = await controller.tags.pagesWith(id);
    const refs: PageRef[] = [];
    for (const pid of ids) { const p = await controller.getPage(pid); if (p) refs.push({ id: pid, title: p.title }); }
    const st = stickyTags ? await stickyTags.listByTag(name) : [];
    setPages(refs); setStickies(st); setOpen(id);
  };
  const save = async (x: TagWithUses) => {
    const r = await controller.tags.rename(x.id, draft);
    if (!r.ok) { setError(t(r.error.details?.reason === "DUPLICATE" ? "tags.duplicate" : "tags.nameRequired")); return; }
    setEditing(null); setError(null); await reload();
  };
  const closeAdd = () => { setAdding(false); setNewName(""); setNewError(null); };
  const add = async () => {
    const name = newName.trim();
    if (name === "") { setNewError(t("tags.nameRequired")); return; }
    const r = await controller.tags.create({ name, color: TAG_COLORS[tags.length % TAG_COLORS.length]! });
    if (!r.ok) { setNewError(t(r.error.details?.reason === "DUPLICATE" ? "tags.duplicate" : "tags.createFailed")); return; }
    closeAdd(); await reload();
  };
  const recolor = async (id: string, c: string) => { await controller.tags.recolor(id, c); await reload(); };
  const remove = async () => { if (!pending) return; await controller.tags.remove(pending.id); setPending(null); if (open === pending.id) setOpen(null); await reload(); };

  return (
    <ViewLayout title={t("tags.title")} description={t("tags.hint")}>
      <div className="mb-3 flex flex-col gap-2">
        {adding ? (
          <div className="flex flex-wrap items-center gap-2">
            <Input autoFocus aria-label={t("tags.newName")} placeholder={t("tags.newName")} value={newName} onChange={(e) => { setNewName(e.target.value); setNewError(null); }} onKeyDown={(e) => { if (e.key === "Enter") void add(); if (e.key === "Escape") closeAdd(); }} aria-invalid={newError !== null} className="max-w-60" />
            <Button size="sm" variant="primary" onClick={() => void add()}>{t("tags.save")}</Button>
            <Button size="sm" onClick={closeAdd}>{t("tags.cancel")}</Button>
          </div>
        ) : (
          <Button size="sm" className="self-start" onClick={() => setAdding(true)}>+ {t("tags.add")}</Button>
        )}
        {adding && newError && <p role="alert" className="text-[length:var(--text-note-size)] text-[var(--c-danger)]">{newError}</p>}
      </div>
      {tags.length === 0 ? <EmptyState illustration="search" title={t("tags.empty")} /> : (
        <ViewSection flush>
          <ul aria-label={t("tags.options")} className="divide-y divide-[var(--c-border)]">
            {tags.map((x) => (
              <li key={x.id} className="flex flex-col gap-2 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  {editing === x.id ? (
                    <>
                      <Input autoFocus aria-label={t("tags.rename")} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") void save(x); if (e.key === "Escape") { setEditing(null); setError(null); } }} aria-invalid={error !== null} className="max-w-60" />
                      <Button size="sm" variant="primary" onClick={() => void save(x)}>{t("tags.save")}</Button>
                      <Button size="sm" onClick={() => { setEditing(null); setError(null); }}>{t("tags.cancel")}</Button>
                    </>
                  ) : (
                    <>
                      <TagChip name={x.name} color={x.color} />
                      <span className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("tags.uses", { count: x.uses })}</span>
                      <span className="ml-auto flex items-center gap-1">
                        <Button size="sm" aria-expanded={open === x.id} onClick={() => void showPages(x.id, x.name)}>{t("tags.showPages")}</Button>
                        <IconButton icon="edit" label={t("tags.renameTag", { name: x.name })} onClick={() => { setEditing(x.id); setDraft(x.name); setError(null); }} />
                        <IconButton icon="delete" label={t("tags.deleteTag", { name: x.name })} onClick={() => setPending(x)} />
                      </span>
                    </>
                  )}
                </div>
                {editing === x.id && error && <p role="alert" className="text-[length:var(--text-note-size)] text-[var(--c-danger)]">{error}</p>}
                <Popover trigger={<PlainButton aria-label={t("tags.colorOf", { name: x.name })} className="inline-flex h-7 items-center gap-2 self-start rounded-[var(--radius-md)] px-2 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)] hover:bg-[var(--c-raised)]"><span aria-hidden="true" style={{ background: tagSwatch(x.color) }} className="size-4 rounded-full" />{t("tags.color")}</PlainButton>}>
                  <div className="w-80 max-w-full"><AccentPicker label={t("tags.colorOf", { name: x.name })} allowDefault={false} value={x.color as never} onChange={(v) => { if (v) void recolor(x.id, v); }} /></div>
                </Popover>
                {open === x.id && (
                  <div className="flex flex-col gap-2">
                    <ul aria-label={t("tags.pagesOf", { name: x.name })} className="flex flex-col gap-0.5">
                      {pages.length === 0 && stickies.length === 0 && <li className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("tags.noPages")}</li>}
                      {pages.map((p) => (
                        <li key={p.id}><Button variant="ghost" size="sm" onClick={() => onOpenPage(p.id)} className="justify-start">{p.title.trim() === "" ? t("app.untitled") : p.title}</Button></li>
                      ))}
                    </ul>
                    {stickies.length > 0 && stickyTags && (
                      <div className="flex flex-col gap-1 border-t border-[var(--c-border)] pt-2">
                        <span className="text-[length:var(--text-label-size)] font-semibold uppercase tracking-wide text-[var(--c-text-muted)]">
                          {t("stickies.integration.tagsSection")}
                        </span>
                        <ul className="flex flex-col gap-0.5">
                          {stickies.map((s) => (
                            <li key={s.id}>
                              <Button variant="ghost" size="sm" onClick={() => stickyTags.onOpenSticky(s.boardId, s.id)} className="justify-start">
                                {s.title.trim() === "" ? t("stickies.untitled") : s.title}
                              </Button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </ViewSection>
      )}
      <ConfirmDialog open={pending !== null} onOpenChange={(o) => { if (!o) setPending(null); }} title={t("tags.deleteTitle", { name: pending?.name ?? "" })} description={t("tags.deleteBody", { count: pending?.uses ?? 0 })} confirmLabel={t("tags.delete")} cancelLabel={t("tags.cancel")} onConfirm={() => void remove()} />
    </ViewLayout>
  );
}
