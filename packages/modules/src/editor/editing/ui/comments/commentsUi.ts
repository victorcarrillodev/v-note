import { create } from "zustand";

/** Estado de la interfaz de comentarios: panel abierto, hilo activo y el texto que se está por comentar (rango de la selección). */
export const useCommentsUi = create<{
  open: boolean; active: string | null; draft: { from: number; to: number; quote: string } | null;
  setOpen: (open: boolean) => void; show: (id: string) => void; startDraft: (d: { from: number; to: number; quote: string }) => void; clearDraft: () => void;
}>((set) => ({
  open: false, active: null, draft: null,
  setOpen: (open) => set({ open }),
  show: (id) => set({ open: true, active: id }),
  startDraft: (draft) => set({ open: true, draft }),
  clearDraft: () => set({ draft: null }),
}));
