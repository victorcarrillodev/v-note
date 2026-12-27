import { SpellField } from "@vnote/modules/spellcheck/ui";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useBlockNoteEditor } from "@blocknote/react";
import type * as Y from "yjs";
import type { Transaction } from "prosemirror-state";
import { addReply, addThread, COMMENT_STYLE_KEY, commentsOf, listThreads, removeComment, removeThread, setResolved, type CommentThread } from "@vnote/modules/content";
import { Button, Icon, IconButton, Tooltip } from "@vnote/shared/design";
import { useCommentsUi } from "./commentsUi";

const newId = () => crypto.randomUUID();

function useThreads(doc: Y.Doc): CommentThread[] {
  const [threads, setThreads] = useState(() => listThreads(commentsOf(doc)));
  useEffect(() => {
    const map = commentsOf(doc);
    const refresh = () => setThreads(listThreads(map));
    refresh();
    map.observe(refresh);
    return () => map.unobserve(refresh);
  }, [doc]);
  return threads;
}

function Composer({ placeholder, onSend, onCancel }: { placeholder: string; onSend: (text: string) => void; onCancel?: () => void }) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const send = () => { if (text.trim()) { onSend(text.trim()); setText(""); } };
  return (
    <div className="flex flex-col gap-1">
      <SpellField as="textarea" value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} aria-label={placeholder} rows={2} autoFocus={!!onCancel}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } if (e.key === "Escape") onCancel?.(); }}
        className="w-full resize-none rounded-[var(--radius-md)] border border-[var(--c-border-control)] bg-transparent p-2 text-[length:var(--text-ui-size)]" />
      <div className="flex justify-end gap-1">
        {onCancel && <Button variant="ghost" size="sm" onClick={onCancel}>{t("comments.cancel")}</Button>}
        <Button variant="primary" size="sm" disabled={!text.trim()} onClick={send}>{t("comments.send")}</Button>
      </div>
    </div>
  );
}

/** Quita la marca de comentario de un hilo en todo el documento. */
function unmark(editor: { transact: (fn: (tr: Transaction) => void) => void }, id: string) {
  editor.transact((tr) => {
    tr.doc.descendants((node, pos) => {
      for (const m of node.marks) if (m.type.name === COMMENT_STYLE_KEY && m.attrs.stringValue === id) tr.removeMark(pos, pos + node.nodeSize, m);
    });
  });
}

/**
 * Comentarios de la página, como en Notion: panel a la derecha con los hilos abiertos y resueltos, respuestas, resolver y borrar.
 * Un comentario sobre texto marca ese texto (estilo `comment`); también hay comentarios de toda la página. Se abre con el botón flotante,
 * al elegir «Comentar» o al pulsar un texto comentado.
 */
export function CommentsPanel({ doc }: { doc: Y.Doc }) {
  const { t } = useTranslation();
  const editor = useBlockNoteEditor<any, any, any>();
  const { open, active, draft, setOpen, show, clearDraft } = useCommentsUi();
  const [tab, setTab] = useState<"open" | "resolved">("open");
  const threads = useThreads(doc);
  const map = commentsOf(doc);
  const shown = threads.filter((th) => th.resolved === (tab === "resolved"));
  const openCount = threads.filter((th) => !th.resolved).length;

  // Pulsar un texto comentado abre su hilo.
  useEffect(() => {
    const el = editor.domElement as HTMLElement | undefined;
    const onClick = (e: MouseEvent) => { const id = (e.target as HTMLElement).closest<HTMLElement>(".vn-comment")?.dataset.thread; if (id) { setTab("open"); show(id); } };
    el?.addEventListener("click", onClick);
    return () => el?.removeEventListener("click", onClick);
  }, [editor, show]);

  const jump = (id: string) => { show(id); document.querySelector(`.vn-comment[data-thread="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" }); };
  const create = (text: string) => {
    const id = newId();
    if (draft) editor.transact((tr) => tr.addMark(draft.from, draft.to, editor.pmSchema.marks[COMMENT_STYLE_KEY]!.create({ stringValue: id })));
    addThread(map, { id, quote: draft?.quote ?? "", resolved: false, comments: [{ id: newId(), text, at: Date.now() }] });
    clearDraft(); setTab("open"); show(id);
  };
  const resolve = (th: CommentThread) => { setResolved(map, th.id, !th.resolved); };
  const remove = (th: CommentThread) => { unmark(editor, th.id); removeThread(map, th.id); };

  const highlight = `.vn-comment { background: color-mix(in srgb, var(--c-warning) 22%, transparent); border-bottom: 2px solid color-mix(in srgb, var(--c-warning) 60%, transparent); cursor: pointer; }`
    + threads.filter((th) => th.resolved).map((th) => `.vn-comment[data-thread="${th.id}"] { background: none; border-bottom: 0; }`).join("")
    + (active ? `.vn-comment[data-thread="${CSS.escape(active)}"] { background: color-mix(in srgb, var(--c-warning) 45%, transparent); }` : "");

  return createPortal(
    <>
      <style>{highlight}</style>
      {!open && (
        <div data-right-edge className="fixed bottom-4 right-4 z-[var(--z-sticky)]">
          <Tooltip label={t("comments.title")}>
            <Button onClick={() => setOpen(true)} aria-label={t("comments.title")}
              className="!rounded-full border border-[var(--c-border)] !bg-[var(--c-card)] shadow-[var(--elevation-2)] hover:!bg-[var(--c-raised)]">
              <Icon name="comment" size={14} />{openCount > 0 ? openCount : t("comments.title")}
            </Button>
          </Tooltip>
        </div>
      )}
      {open && (
        <aside data-right-edge aria-label={t("comments.title")} className="fixed bottom-4 right-4 top-14 z-[var(--z-menu)] flex w-[22rem] max-w-[calc(100vw-2rem)] flex-col gap-3 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-3 text-[var(--c-text)] shadow-[var(--elevation-3)]">
          <header className="flex items-center justify-between">
            <h2 className="text-[length:var(--text-ui-size)] font-semibold">{t("comments.title")}</h2>
            <IconButton icon="close" label={t("comments.close")} onClick={() => { setOpen(false); clearDraft(); }} />
          </header>
          {draft ? (
            <div className="flex flex-col gap-1 rounded-[var(--radius-md)] border border-[var(--c-accent)] p-2">
              <p className="line-clamp-2 border-l-2 border-[var(--c-warning)] pl-2 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{draft.quote}</p>
              <Composer placeholder={t("comments.write")} onSend={create} onCancel={clearDraft} />
            </div>
          ) : <Composer placeholder={t("comments.writePage")} onSend={create} />}
          <div role="tablist" className="flex gap-1">
            {(["open", "resolved"] as const).map((k) => (
              <Button key={k} variant="ghost" size="sm" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className="aria-selected:bg-[var(--c-raised)] aria-selected:font-semibold">{t(`comments.${k}`)} ({threads.filter((th) => th.resolved === (k === "resolved")).length})</Button>
            ))}
          </div>
          {shown.length === 0 && <p className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t(tab === "open" ? "comments.empty" : "comments.emptyResolved")}</p>}
          {shown.map((th) => (
            <section key={th.id} aria-current={active === th.id} className={`flex flex-col gap-2 rounded-[var(--radius-md)] border p-2 ${active === th.id ? "border-[var(--c-accent)]" : "border-[var(--c-border)]"}`}>
              {th.quote && <Button variant="ghost" size="sm" onClick={() => jump(th.id)} className="line-clamp-2 !h-auto !justify-start !rounded-none border-l-2 border-[var(--c-warning)] !pl-2 text-left text-[var(--c-text-muted)]">{th.quote}</Button>}
              {th.comments.map((c) => (
                <div key={c.id} className="group flex flex-col">
                  <div className="flex items-center justify-between text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
                    <span>{t("comments.you")} · {new Date(c.at).toLocaleString()}</span>
                    <IconButton icon="delete" label={t("comments.delete")} className="!h-6 !w-6 opacity-0 group-hover:opacity-100 focus-visible:opacity-100" onClick={() => { if (th.comments.length === 1) unmark(editor, th.id); removeComment(map, th.id, c.id); }} />
                  </div>
                  <p className="whitespace-pre-wrap text-[length:var(--text-ui-size)]">{c.text}</p>
                </div>
              ))}
              {!th.resolved && <Composer placeholder={t("comments.reply")} onSend={(text) => addReply(map, th.id, { id: newId(), text, at: Date.now() })} />}
              <div className="flex justify-end gap-1">
                <Button size="sm" onClick={() => resolve(th)}>{t(th.resolved ? "comments.reopen" : "comments.resolve")}</Button>
                <Button variant="danger" size="sm" onClick={() => remove(th)}>{t("comments.deleteThread")}</Button>
              </div>
            </section>
          ))}
        </aside>
      )}
    </>,
    document.body,
  );
}
