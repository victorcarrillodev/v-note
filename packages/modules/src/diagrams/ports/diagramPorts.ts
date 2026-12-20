/** Puertos del módulo vertical de diagramas (Spec 017, T-004). */

export interface DiagramLinkTarget {
  state: "ok" | "trashed" | "missing";
  title?: string;
}

export interface DiagramLinkHit {
  id: string;
  title: string;
}

export interface DiagramLinkPort {
  resolve: (pageId: string) => Promise<DiagramLinkTarget>;
  find?: (query: string) => Promise<DiagramLinkHit[]>;
  open: (pageId: string) => void;
  createSubpage?: (title: string) => Promise<string | null>;
}

export interface DiagramFileSaver {
  save: (filename: string, data: Blob) => Promise<void>;
}

export interface DiagramFlashcardPort {
  createCard: (card: { front: string; back: string; svg?: string }) => Promise<void> | void;
}

export interface DiagramDefaultsPort<TShapeStyle = unknown, TEdgeStyle = unknown> {
  load: () => Promise<{ shape?: TShapeStyle; edge?: { style: TEdgeStyle; route?: string } }>;
  saveShape: (style: TShapeStyle) => Promise<void>;
  saveEdge: (style: TEdgeStyle, route?: string) => Promise<void>;
  reset: () => Promise<void>;
}
