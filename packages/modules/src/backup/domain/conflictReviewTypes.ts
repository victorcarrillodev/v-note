export type ConflictResolutionChoice = "keep_local" | "keep_remote" | "keep_both";

export interface ConflictReviewItem {
  id: string;
  workspaceId: string;
  originalPageId: string;
  conflictPageId: string;
  title: string;
  sourceDeviceName: string;
  conflictAt: number;
}

export interface ConflictDiffBlockItem {
  id: string;
  type: string;
  text: string;
  depth: number;
}

export interface ConflictDiffRow {
  status: "unchanged" | "changed" | "added" | "removed";
  local: ConflictDiffBlockItem | null;
  remote: ConflictDiffBlockItem | null;
}

export interface ConflictComparisonData {
  conflictId: string;
  workspaceId: string;
  originalPageId: string;
  conflictPageId: string;
  localTitle: string;
  remoteTitle: string;
  localDeviceName: string;
  remoteDeviceName: string;
  localUpdatedAt: number;
  remoteUpdatedAt: number;
  metadataDiffs: string[];
  rows: ConflictDiffRow[];
  sameContent: boolean;
}
