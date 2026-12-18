import type { StickyBoard, StickyNote } from "./types";

/** Serializa un post-it individual a Markdown legible. */
export function stickyNoteToMarkdown(note: StickyNote): string {
  const parts: string[] = [];
  const title = note.title.trim();
  if (title) parts.push(`## ${title}`);
  const body = note.body.trim();
  if (body) parts.push(body);
  const meta: string[] = [];
  if (note.tags.length > 0) meta.push(note.tags.map((t) => `#${t}`).join(" "));
  if (note.reminderAt) meta.push(`⏰ ${note.reminderAt}`);
  if (meta.length > 0) parts.push(`> ${meta.join(" · ")}`);
  return parts.join("\n\n");
}

/** Serializa un tablero completo de post-its a Markdown (solo notas activas). */
export function stickyBoardToMarkdown(board: StickyBoard, notes: readonly StickyNote[]): string {
  const active = notes
    .filter((n) => n.trashedAt === null && !n.archived)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.sortOrder - b.sortOrder);
  const header = `# ${board.name.trim() || "Sticky notes"}`;
  if (active.length === 0) return `${header}\n`;
  return `${header}\n\n${active.map(stickyNoteToMarkdown).join("\n\n---\n\n")}\n`;
}
