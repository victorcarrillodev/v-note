import type { Result } from "@vnote/shared";
import type { SnapshotInfo } from "../domain/snapshots";

/** Lo que el panel de versiones necesita del espacio de trabajo; el controlador del espacio lo cumple. */
export type VersionsUiPort = {
  listVersions(pageId: string): Promise<SnapshotInfo[]>;
  versionPreview(snapshotId: string): Promise<string | null>;
  restoreVersion(pageId: string, snapshotId: string): Promise<Result<void>>;
};
