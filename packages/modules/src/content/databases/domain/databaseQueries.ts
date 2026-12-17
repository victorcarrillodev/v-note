import { appError, err, ok, type Result } from "@vnote/shared";
import type { Clock } from "@vnote/shared";
import type { SqlStore } from "../../db/ports/sqlStore";
import { PageService } from "../../pages/domain/pageService";
import { PagesRepo } from "../../pages/domain/pagesRepo";
import { FormulaEngine, type EngineInput, type ErrorValue } from "../../formulas/domain/engine";
import { type PropDef } from "../../formulas/domain/dependencies";
import { type CellValue, type PropertyConfig, type PropertyType } from "./values";

export type DatabaseInfo = { id: string; name: string; pageId: string | null; hostPageId: string | null; createdAt: number; updatedAt: number };
export type Property = { id: string; databaseId: string; name: string; type: PropertyType; position: string; config: PropertyConfig };
export const ROLLUP_FUNCTIONS = ["count", "sum", "avg", "min", "max"] as const;
export type RollupFunction = (typeof ROLLUP_FUNCTIONS)[number];
/** `locked` solo aparece cuando la página de la fila está bloqueada: su título es de solo lectura, sus propiedades siguen editables (RF-8.1.1). */
export type DbRow = { pageId: string; title: string; position: string; values: Record<string, CellValue | ErrorValue | null>; locked?: true };

export type PropRow = { id: string; database_id: string; name: string; type: PropertyType; position: string; config: string };
export const toProp = (r: PropRow): Property => ({ id: r.id, databaseId: r.database_id, name: r.name, type: r.type, position: r.position, config: JSON.parse(r.config) as PropertyConfig });
export type DbRowRaw = { id: string; name: string; page_id: string | null; host_page_id: string | null; created_at: number; updated_at: number };
export const toDb = (r: DbRowRaw): DatabaseInfo => ({ id: r.id, name: r.name, pageId: r.page_id, hostPageId: r.host_page_id, createdAt: r.created_at, updatedAt: r.updated_at });

/** Sustituye prop("viejo") por prop("nuevo") en una fórmula, respetando las comillas y los escapes. */
export function rewriteReference(expression: string, oldName: string, newName: string): string {
  const escape = (n: string) => n.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return expression.replace(/prop\(\s*(["'])((?:\\.|(?!\1)[^\\])*)\1\s*\)/g, (all, _q: string, inner: string) => {
    const name = inner.replace(/\\(.)/g, "$1");
    return name === oldName ? `prop("${escape(newName)}")` : all;
  });
}

export const notFound = (what: string, id: string) => err(appError("NOT_FOUND", `${what} no existe`, { id }));

// Lectura y cálculo de bases de datos (spec 013, T-011: movido sin cambios desde databaseService.ts).
export class DatabaseQueries {
  protected pages: PagesRepo;
  protected pageSvc: PageService;
  constructor(protected db: SqlStore, protected clock: Clock) {
    this.pages = new PagesRepo(db, clock);
    this.pageSvc = new PageService(db, clock);
  }

  // ---- Bases ----

  async getDatabase(id: string): Promise<Result<DatabaseInfo>> {
    const r = (await this.db.query<DbRowRaw>("SELECT * FROM databases WHERE id = ?", [id]))[0];
    return r ? ok(toDb(r)) : notFound("La base de datos", id);
  }

  /** La base de datos que tiene a esta página como página completa (si la hay). */
  async findByPage(pageId: string): Promise<DatabaseInfo | null> {
    const r = (await this.db.query<DbRowRaw>("SELECT * FROM databases WHERE page_id = ?", [pageId]))[0];
    return r ? toDb(r) : null;
  }

  protected async parentFor(dbId: string): Promise<string | null> {
    const d = await this.getDatabase(dbId);
    return d.ok ? (d.value.pageId ?? d.value.hostPageId) : null;
  }

  // ---- Propiedades ----

  /** Bases del espacio (sin las que están en la papelera), para elegir con cuál relacionar. */
  async listDatabases(): Promise<{ id: string; name: string }[]> {
    return this.db.query<{ id: string; name: string }>("SELECT d.id AS id, COALESCE(p.title, d.name) AS name FROM databases d LEFT JOIN pages p ON p.id = d.page_id WHERE p.deleted_at IS NULL ORDER BY d.created_at, d.id");
  }

  /** Solo id y título de las filas visibles: lo que necesita un selector de relación. */
  async listRowTitles(dbId: string): Promise<{ pageId: string; title: string }[]> {
    return this.db.query<{ pageId: string; title: string }>("SELECT r.page_id AS pageId, p.title AS title FROM db_rows r JOIN pages p ON p.id = r.page_id WHERE r.database_id = ? AND p.deleted_at IS NULL ORDER BY r.position", [dbId]);
  }

  async listProperties(dbId: string): Promise<Property[]> {
    return (await this.db.query<PropRow>("SELECT * FROM properties WHERE database_id = ? ORDER BY position", [dbId])).map(toProp);
  }

  protected async nameTaken(dbId: string, name: string, exceptId?: string): Promise<boolean> {
    const rows = await this.db.query<{ id: string }>("SELECT id FROM properties WHERE database_id = ? AND lower(name) = lower(?)", [dbId, name]);
    return rows.some((r) => r.id !== exceptId);
  }

  async getProperty(id: string): Promise<Result<Property>> {
    const r = (await this.db.query<PropRow>("SELECT * FROM properties WHERE id = ?", [id]))[0];
    return r ? ok(toProp(r)) : notFound("La propiedad", id);
  }

  // ---- Filas y celdas ----

  protected async lastRowPosition(dbId: string): Promise<string | null> {
    return (await this.db.query<{ position: string }>("SELECT position FROM db_rows WHERE database_id = ? ORDER BY position DESC LIMIT 1", [dbId]))[0]?.position ?? null;
  }

  protected async isRowOf(dbId: string, pageId: string): Promise<boolean> {
    return (await this.db.query("SELECT 1 FROM db_rows WHERE database_id = ? AND page_id = ?", [dbId, pageId])).length > 0;
  }

  // ---- Fórmulas ----

  protected async allDefs(): Promise<PropDef[]> {
    return (await this.db.query<PropRow>("SELECT * FROM properties")).map((r) => ({ id: r.id, name: r.name, databaseId: r.database_id, type: r.type, config: JSON.parse(r.config) as Record<string, unknown> }));
  }

  /** Bases que intervienen en el cálculo de `dbId`: ella misma y las que alcanza por relaciones. */
  protected async calcClosure(dbId: string): Promise<string[]> {
    const seen = new Set([dbId]);
    const queue = [dbId];
    while (queue.length) {
      const cur = queue.pop()!;
      for (const p of await this.listProperties(cur)) {
        const t = p.type === "relation" ? (p.config.targetDatabaseId as string | undefined) : undefined;
        if (t && !seen.has(t)) { seen.add(t); queue.push(t); }
      }
    }
    return [...seen];
  }

  /** Construye y calcula el motor para `dbId` (y las bases que alcanza por relaciones). `extra` añade una propiedad virtual (vista previa). */
  protected async buildEngine(dbId: string, rows: DbRow[], baseCache: Map<string, DbRow[]>, extra?: PropDef): Promise<{ engine: FormulaEngine; defs: PropDef[] }> {
    const dbs = await this.calcClosure(dbId);
    const defs = (await this.allDefs()).filter((d) => dbs.includes(d.databaseId));
    if (extra) defs.push(extra);
    const input: EngineInput = { props: defs, rows: {}, links: {}, now: () => this.clock.now() };
    for (const id of dbs) {
      const list = id === dbId ? rows : (baseCache.get(id) ?? (await this.loadRows(id, await this.listProperties(id))));
      input.rows[id] = Object.fromEntries(list.map((r) => [r.pageId, { ...(r.values as Record<string, unknown>) }]));
    }
    for (const p of defs.filter((d) => d.type === "relation")) {
      const links = await this.db.query<{ from_page_id: string; to_page_id: string }>(
        "SELECT l.from_page_id, l.to_page_id FROM relation_links l JOIN pages f ON f.id = l.from_page_id JOIN pages t ON t.id = l.to_page_id WHERE l.property_id = ? AND f.deleted_at IS NULL AND t.deleted_at IS NULL ORDER BY l.rowid", [p.id]);
      const m: Record<string, string[]> = {};
      for (const l of links) (m[l.from_page_id] ??= []).push(l.to_page_id);
      input.links[p.id] = m;
    }
    const engine = new FormulaEngine(input);
    await engine.computeAll({ chunk: 100_000 });
    return { engine, defs };
  }

  /** Valor de una propiedad virtual (la vista previa de una fórmula) por fila. */
  protected async engineValues(dbId: string, rows: DbRow[], baseCache: Map<string, DbRow[]>, extra: PropDef): Promise<Map<string, unknown>> {
    const { engine } = await this.buildEngine(dbId, rows, baseCache, extra);
    return new Map(rows.map((r) => [r.pageId, engine.get(dbId, r.pageId, extra.id)]));
  }

  /** Calcula con el motor las propiedades de relación, rollup y fórmula y las vuelca en las filas. */
  protected async applyEngine(dbId: string, rows: DbRow[], baseCache: Map<string, DbRow[]>): Promise<void> {
    const { engine, defs } = await this.buildEngine(dbId, rows, baseCache);
    const mine = defs.filter((d) => d.databaseId === dbId && (d.type === "formula" || d.type === "rollup" || d.type === "relation"));
    for (const r of rows) {
      for (const p of mine) {
        const v = engine.get(dbId, r.pageId, p.id);
        if (v === null || v === undefined || (Array.isArray(v) && v.length === 0)) delete r.values[p.id];
        else r.values[p.id] = v as never;
      }
    }
  }

  /** Filas visibles (las de páginas en la papelera no se muestran), en orden, con sus valores guardados y las fechas automáticas. */
  protected async loadRows(dbId: string, props: Property[]): Promise<DbRow[]> {
    const rows = await this.db.query<{ page_id: string; title: string; locked: number; position: string; row_updated: number; page_created: number; page_updated: number }>(
      `SELECT r.page_id, p.title, p.locked, r.position, r.updated_at AS row_updated, p.created_at AS page_created, p.updated_at AS page_updated
         FROM db_rows r JOIN pages p ON p.id = r.page_id WHERE r.database_id = ? AND p.deleted_at IS NULL ORDER BY r.position`,
      [dbId],
    );
    const cells = await this.db.query<{ page_id: string; property_id: string; value: string }>("SELECT page_id, property_id, value FROM cell_values WHERE database_id = ?", [dbId]);
    const byPage = new Map<string, Record<string, CellValue | null>>();
    for (const c of cells) {
      const m = byPage.get(c.page_id) ?? {};
      m[c.property_id] = JSON.parse(c.value) as CellValue;
      byPage.set(c.page_id, m);
    }
    return rows.map((r) => {
      const values = byPage.get(r.page_id) ?? {};
      for (const p of props) {
        if (p.type === "created_time") values[p.id] = new Date(r.page_created).toISOString();
        if (p.type === "last_edited_time") values[p.id] = new Date(Math.max(r.row_updated, r.page_updated)).toISOString();
      }
      return { pageId: r.page_id, title: r.title, position: r.position, values, ...(r.locked === 1 ? { locked: true as const } : {}) };
    });
  }

  /** Filas visibles con todos sus valores: los guardados, las fechas automáticas y lo calculado (relaciones, rollups y fórmulas). */
  async getRows(dbId: string): Promise<DbRow[]> {
    const props = await this.listProperties(dbId);
    const rows = await this.loadRows(dbId, props);
    if (props.some((p) => p.type === "formula" || p.type === "rollup" || p.type === "relation")) await this.applyEngine(dbId, rows, new Map());
    return rows;
  }

  async databasesOf(pageId: string): Promise<{ id: string; name: string }[]> {
    return this.db.query<{ id: string; name: string }>("SELECT d.id AS id, COALESCE((SELECT title FROM pages WHERE id = d.page_id), d.name) AS name FROM db_rows r JOIN databases d ON d.id = r.database_id WHERE r.page_id = ? ORDER BY d.created_at, d.id", [pageId]);
  }

  /** Antes de eliminar una página: en qué bases está. Con más de una hay que advertir (RF-22). */
  async describePageRemoval(pageId: string): Promise<Result<{ databases: { id: string; name: string }[]; needsWarning: boolean }>> {
    const page = await this.pages.get(pageId);
    if (!page.ok) return page;
    const databases = await this.databasesOf(pageId);
    return ok({ databases, needsWarning: databases.length > 1 });
  }
}
