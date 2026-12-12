import type * as Y from "yjs";

/** Estilo en línea que marca el texto comentado; su valor es el id del hilo. */
export const COMMENT_STYLE_KEY = "comment";
/** Nombre del mapa del documento Yjs donde viven los hilos (viaja con la página: guardado, respaldo y sincronización). */
export const COMMENTS_MAP = "comments";

export type PageComment = { id: string; text: string; at: number };
/** Un hilo: el texto citado (vacío si es de toda la página), si está resuelto y sus comentarios en orden. */
export type CommentThread = { id: string; quote: string; resolved: boolean; comments: PageComment[] };

type Threads = Y.Map<CommentThread>;
export const commentsOf = (doc: Y.Doc): Threads => doc.getMap<CommentThread>(COMMENTS_MAP);

/** Hilos ordenados por el momento de su primer comentario. */
export const listThreads = (map: Threads): CommentThread[] =>
  [...map.values()].sort((a, b) => (a.comments[0]?.at ?? 0) - (b.comments[0]?.at ?? 0));

export function addThread(map: Threads, thread: CommentThread): void { map.set(thread.id, thread); }

function update(map: Threads, id: string, fn: (t: CommentThread) => CommentThread | null): void {
  const t = map.get(id);
  if (!t) return;
  const next = fn(t);
  if (next) map.set(id, next); else map.delete(id);
}
export const addReply = (map: Threads, id: string, c: PageComment) => update(map, id, (t) => ({ ...t, comments: [...t.comments, c] }));
export const setResolved = (map: Threads, id: string, resolved: boolean) => update(map, id, (t) => ({ ...t, resolved }));
export const removeThread = (map: Threads, id: string) => update(map, id, () => null);
/** Borra un comentario; si era el último, se va el hilo entero. */
export const removeComment = (map: Threads, id: string, commentId: string) =>
  update(map, id, (t) => { const comments = t.comments.filter((c) => c.id !== commentId); return comments.length ? { ...t, comments } : null; });
