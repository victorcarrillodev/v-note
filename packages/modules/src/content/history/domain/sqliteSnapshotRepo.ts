import { newId, type Clock } from "@vnote/shared";
import type { SqlStore } from "../../db/ports/sqlStore";
import type { SnapshotRepo } from "../ports/snapshotRepo";
import { newestFirst, prune, type Snapshot, type SnapshotInfo } from "./snapshots";

type InfoRow = { id: string; page_id: string; created_at: number };
type Row = InfoRow & { content: Uint8Array };

const toInfo = (r: InfoRow): SnapshotInfo => ({ id: r.id, pageId: r.page_id, createdAt: r.created_at });

/** Historial de versiones sobre la tabla `page_snapshots` (migración 17). */
export class SqliteSnapshotRepo implements SnapshotRepo {
  constructor(private db: SqlStore, private clock: Clock) {}

  async add(pageId: string, content: Uint8Array): Promise<Snapshot> {
    const snap: Snapshot = { id: newId(), pageId, createdAt: this.clock.now(), content };
    await this.db.exec("INSERT INTO page_snapshots(id, page_id, created_at, content) VALUES (?, ?, ?, ?)", [snap.id, pageId, snap.createdAt, content]);
    return snap;
  }

  async list(pageId: string): Promise<SnapshotInfo[]> {
    const rows = await this.db.query<InfoRow>("SELECT id, page_id, created_at FROM page_snapshots WHERE page_id = ?", [pageId]);
    return rows.map(toInfo).sort(newestFirst);
  }

  async get(id: string): Promise<Snapshot | null> {
    const r = (await this.db.query<Row>("SELECT id, page_id, created_at, content FROM page_snapshots WHERE id = ?", [id]))[0];
    // Los adaptadores devuelven el BLOB con tipos distintos (igual que en DocStore): se normaliza.
    return r ? { ...toInfo(r), content: new Uint8Array(r.content) } : null;
  }

  async deleteOld(pageId: string, keep: number): Promise<number> {
    return this.db.transaction(async (tx) => {
      const all = (await tx.query<InfoRow>("SELECT id, page_id, created_at FROM page_snapshots WHERE page_id = ?", [pageId])).map(toInfo);
      const kept = new Set(prune(all, keep).map((s) => s.id));
      const old = all.filter((s) => !kept.has(s.id));
      for (const s of old) await tx.exec("DELETE FROM page_snapshots WHERE id = ?", [s.id]);
      return old.length;
    });
  }
}
