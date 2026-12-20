import { ok, type Clock, type Result } from "@vnote/shared";

/** Lo que la nota diaria necesita de las páginas del espacio (el controlador lo cumple desde la UI). */
export type DailyNotePages = {
  /** Página no borrada cuyo título es exactamente `title`. */
  findByTitle(title: string): Promise<{ id: string } | null>;
  create(title: string): Promise<Result<{ id: string }>>;
};

/** Título de la nota diaria: la fecha local `AAAA-MM-DD` (ordenable y sin ambigüedad entre idiomas). */
export function dailyNoteTitle(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** RF-20: abre la página de hoy y la crea si no existe. */
export async function openDailyNote(clock: Clock, pages: DailyNotePages): Promise<Result<{ id: string; created: boolean }>> {
  const title = dailyNoteTitle(clock.now());
  const found = await pages.findByTitle(title);
  if (found) return ok({ id: found.id, created: false });
  const made = await pages.create(title);
  return made.ok ? ok({ id: made.value.id, created: true }) : made;
}
