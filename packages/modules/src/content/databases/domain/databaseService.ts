import { appError, err, ok, type Result } from "@vnote/shared";
import { positionBetween } from "../../pages/domain/positions";
import { validateValue, type CellValue } from "./values";

import { notFound } from "./databaseQueries";
import { DatabaseSchema } from "./databaseSchema";

export { ROLLUP_FUNCTIONS } from "./databaseQueries";
export type { DatabaseInfo, DbRow, Property, RollupFunction } from "./databaseQueries";

/** Bases de datos: definición, propiedades, filas (que son páginas) y valores de celda. Cada fila pertenece a una o varias bases (CL-34). */
export class DatabaseService extends DatabaseSchema {

  /** Crea la página de la fila y la añade a la base. Si algún valor inicial es inválido no se crea nada. */
  async addRow(dbId: string, input: { title?: string; values?: Record<string, unknown> } = {}): Promise<Result<{ pageId: string }>> {
    const d = await this.getDatabase(dbId);
    if (!d.ok) return d;
    const props = await this.listProperties(dbId);
    const initial = new Map<string, CellValue>();
    for (const [propId, raw] of Object.entries(input.values ?? {})) {
      const p = props.find((x) => x.id === propId);
      if (!p) return notFound("La propiedad", propId);
      const v = validateValue(p.type, p.config, raw);
      if (!v.ok) return v;
      if (v.value !== null) initial.set(propId, v.value);
    }
    const page = await this.pageSvc.create({ parentId: d.value.pageId ?? d.value.hostPageId, title: input.title ?? "" });
    if (!page.ok) return page;
    const now = this.clock.now();
    const position = positionBetween(await this.lastRowPosition(dbId), null);
    try {
      await this.db.transaction(async (tx) => {
        await tx.exec("INSERT INTO db_rows(database_id, page_id, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?)", [dbId, page.value.id, position, now, now]);
        for (const p of props) {
          const v = initial.has(p.id) ? initial.get(p.id)! : p.type === "status" ? (p.config.options?.[0]?.id ?? null) : null;
          if (v !== null) await tx.exec("INSERT INTO cell_values(database_id, page_id, property_id, value) VALUES (?, ?, ?, ?)", [dbId, page.value.id, p.id, JSON.stringify(v)]);
        }
      });
    } catch (e) {
      await this.pages.deletePermanently(page.value.id, { confirm: true });
      return err(appError("STORAGE", "No se pudo crear la fila", { cause: String(e) }));
    }
    return ok({ pageId: page.value.id });
  }

  /** Coloca una fila en otra posición: `after` undefined = al final, null = al inicio, id = justo después de esa fila. */
  async placeRow(dbId: string, pageId: string, after?: string | null): Promise<Result<void>> {
    if (!(await this.isRowOf(dbId, pageId))) return notFound("La fila", pageId);
    const others = (await this.db.query<{ page_id: string; position: string }>("SELECT page_id, position FROM db_rows WHERE database_id = ? AND page_id != ? ORDER BY position", [dbId, pageId]));
    let before: string | null, next: string | null;
    if (after === undefined) { before = others.at(-1)?.position ?? null; next = null; }
    else if (after === null) { before = null; next = others[0]?.position ?? null; }
    else {
      const i = others.findIndex((x) => x.page_id === after);
      if (i === -1) return notFound("La fila de referencia", after);
      before = others[i]!.position; next = others[i + 1]?.position ?? null;
    }
    await this.db.exec("UPDATE db_rows SET position = ? WHERE database_id = ? AND page_id = ?", [positionBetween(before, next), dbId, pageId]);
    return ok(undefined);
  }

  /** Añade una página que ya existe a otra base (estado y propiedades propios en cada una). */
  async addExistingPage(dbId: string, pageId: string): Promise<Result<void>> {
    const d = await this.getDatabase(dbId);
    if (!d.ok) return d;
    const page = await this.pages.get(pageId);
    if (!page.ok) return page;
    if ((await this.db.query("SELECT 1 FROM db_rows WHERE database_id = ? AND page_id = ?", [dbId, pageId])).length > 0) {
      return err(appError("CONFLICT", "La página ya está en esta base de datos", { reason: "ALREADY_MEMBER" }));
    }
    const props = await this.listProperties(dbId);
    const now = this.clock.now();
    const position = positionBetween(await this.lastRowPosition(dbId), null);
    await this.db.transaction(async (tx) => {
      await tx.exec("INSERT INTO db_rows(database_id, page_id, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?)", [dbId, pageId, position, now, now]);
      for (const p of props) {
        if (p.type === "status" && p.config.options?.[0]) {
          await tx.exec("INSERT INTO cell_values(database_id, page_id, property_id, value) VALUES (?, ?, ?, ?)", [dbId, pageId, p.id, JSON.stringify(p.config.options[0].id)]);
        }
      }
    });
    return ok(undefined);
  }

  async removeFromDatabase(dbId: string, pageId: string): Promise<Result<void>> {
    const found = await this.db.query("SELECT 1 FROM db_rows WHERE database_id = ? AND page_id = ?", [dbId, pageId]);
    if (found.length === 0) return notFound("La fila", pageId);
    await this.db.transaction(async (tx) => {
      await tx.exec("DELETE FROM db_rows WHERE database_id = ? AND page_id = ?", [dbId, pageId]);
      // Los vínculos de esta fila (propios y los que apuntan a ella desde otras bases) dejan de existir
      await tx.exec("DELETE FROM relation_links WHERE property_id IN (SELECT id FROM properties WHERE database_id = ?) AND from_page_id = ?", [dbId, pageId]);
      await tx.exec("DELETE FROM relation_links WHERE to_page_id = ? AND property_id IN (SELECT id FROM properties WHERE type = 'relation' AND json_extract(config, '$.targetDatabaseId') = ?)", [pageId, dbId]);
    });
    return ok(undefined);
  }

  /** Vincula `fromPage` (fila de la base de la propiedad) con `toPage` (fila de la base destino); el vínculo se ve desde ambos lados. */
  async linkRows(propId: string, fromPage: string, toPage: string): Promise<Result<void>> {
    const p = await this.getProperty(propId);
    if (!p.ok) return p;
    if (p.value.type !== "relation") return err(appError("INVALID", "La propiedad no es una relación", { reason: "NOT_RELATION" }));
    const targetDb = p.value.config.targetDatabaseId as string;
    const paired = p.value.config.pairedPropertyId as string;
    if (!(await this.isRowOf(p.value.databaseId, fromPage))) return notFound("La fila de origen", fromPage);
    if (!(await this.isRowOf(targetDb, toPage))) return err(appError("INVALID", "La fila destino no pertenece a la base de datos relacionada", { reason: "WRONG_DATABASE" }));
    await this.db.transaction(async (tx) => {
      await tx.exec("INSERT OR IGNORE INTO relation_links(property_id, from_page_id, to_page_id) VALUES (?, ?, ?)", [propId, fromPage, toPage]);
      await tx.exec("INSERT OR IGNORE INTO relation_links(property_id, from_page_id, to_page_id) VALUES (?, ?, ?)", [paired, toPage, fromPage]);
    });
    return ok(undefined);
  }

  async unlinkRows(propId: string, fromPage: string, toPage: string): Promise<Result<void>> {
    const p = await this.getProperty(propId);
    if (!p.ok) return p;
    if (p.value.type !== "relation") return err(appError("INVALID", "La propiedad no es una relación", { reason: "NOT_RELATION" }));
    const paired = p.value.config.pairedPropertyId as string;
    await this.db.transaction(async (tx) => {
      await tx.exec("DELETE FROM relation_links WHERE property_id = ? AND from_page_id = ? AND to_page_id = ?", [propId, fromPage, toPage]);
      await tx.exec("DELETE FROM relation_links WHERE property_id = ? AND from_page_id = ? AND to_page_id = ?", [paired, toPage, fromPage]);
    });
    return ok(undefined);
  }

  async setCell(dbId: string, pageId: string, propId: string, raw: unknown): Promise<Result<CellValue | null>> {
    if ((await this.db.query("SELECT 1 FROM db_rows WHERE database_id = ? AND page_id = ?", [dbId, pageId])).length === 0) return notFound("La fila", pageId);
    const p = await this.getProperty(propId);
    if (!p.ok) return p;
    if (p.value.databaseId !== dbId) return err(appError("INVALID", "La propiedad no pertenece a esta base de datos", { reason: "FOREIGN_PROPERTY" }));
    const v = validateValue(p.value.type, p.value.config, raw);
    if (!v.ok) return v;
    await this.db.transaction(async (tx) => {
      if (v.value === null) await tx.exec("DELETE FROM cell_values WHERE database_id = ? AND page_id = ? AND property_id = ?", [dbId, pageId, propId]);
      else await tx.exec("INSERT OR REPLACE INTO cell_values(database_id, page_id, property_id, value) VALUES (?, ?, ?, ?)", [dbId, pageId, propId, JSON.stringify(v.value)]);
      await tx.exec("UPDATE db_rows SET updated_at = ? WHERE database_id = ? AND page_id = ?", [this.clock.now(), dbId, pageId]);
    });
    return ok(v.value);
  }
}
