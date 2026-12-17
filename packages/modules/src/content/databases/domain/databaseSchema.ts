import { appError, err, ok, type Result } from "@vnote/shared";
import { newId } from "@vnote/shared";
import { positionBetween } from "../../pages/domain/positions";
import { tryAddDefinition } from "../../formulas/domain/dependencies";
import { parse } from "../../formulas/domain/parser";
import { referencedNames } from "../../formulas/domain/dependencies";
import { PROPERTY_TYPES, defaultConfig, type PropertyConfig, type PropertyType } from "./values";

import { DatabaseQueries, notFound, rewriteReference, type DatabaseInfo, type Property, type PropRow, type RollupFunction, ROLLUP_FUNCTIONS } from "./databaseQueries";

// Esquema de bases de datos: bases, propiedades, relaciones, rollups y fórmulas (spec 013, T-011: movido sin cambios desde databaseService.ts).
export class DatabaseSchema extends DatabaseQueries {

  /** Sin `hostPageId` es una página completa (se crea la página); con él, vive dentro de esa nota. */
  async createDatabase(input: { name?: string; hostPageId?: string | null; parentId?: string | null; pageKind?: "database" | "board" }): Promise<Result<DatabaseInfo>> {
    const name = (input.name ?? "").trim();
    const now = this.clock.now();
    const id = newId();
    let pageId: string | null = null;
    if (input.hostPageId) {
      const host = await this.pages.get(input.hostPageId);
      if (!host.ok) return host;
    } else {
      const page = await this.pageSvc.create({ parentId: input.parentId ?? null, title: name, kind: input.pageKind ?? "database" });
      if (!page.ok) return page;
      pageId = page.value.id;
    }
    try {
      await this.db.transaction(async (tx) => {
        await tx.exec("INSERT INTO databases(id, name, page_id, host_page_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", [id, name, pageId, input.hostPageId ?? null, now, now]);
        await tx.exec("INSERT INTO views(id, database_id, name, type, position, config) VALUES (?, ?, 'Tabla', 'table', ?, '{}')", [newId(), id, positionBetween(null, null)]);
      });
    } catch (e) {
      if (pageId) await this.pages.deletePermanently(pageId, { confirm: true });
      return err(appError("STORAGE", "No se pudo crear la base de datos", { cause: String(e) }));
    }
    return this.getDatabase(id);
  }

  async addProperty(dbId: string, input: { name: string; type: PropertyType; config?: PropertyConfig }): Promise<Result<Property>> {
    const db = await this.getDatabase(dbId);
    if (!db.ok) return db;
    const name = input.name.trim();
    if (name === "") return err(appError("INVALID", "La propiedad necesita un nombre", { reason: "NAME" }));
    if (!PROPERTY_TYPES.includes(input.type)) return err(appError("INVALID", "Tipo de propiedad desconocido", { reason: "TYPE" }));
    if (await this.nameTaken(dbId, name)) return err(appError("CONFLICT", "Ya existe una propiedad con ese nombre", { reason: "DUPLICATE_NAME" }));
    const config = { ...defaultConfig(input.type), ...(input.config ?? {}) };
    const last = (await this.listProperties(dbId)).at(-1)?.position ?? null;
    const id = newId();
    await this.db.exec("INSERT INTO properties(id, database_id, name, type, position, config) VALUES (?, ?, ?, ?, ?, ?)", [id, dbId, name, input.type, positionBetween(last, null), JSON.stringify(config)]);
    // Las filas existentes de estado arrancan en la primera opción
    if (input.type === "status") {
      const first = config.options?.[0]?.id;
      if (first) await this.db.exec("INSERT INTO cell_values(database_id, page_id, property_id, value) SELECT database_id, page_id, ?, ? FROM db_rows WHERE database_id = ?", [id, JSON.stringify(first), dbId]);
    }
    return this.getProperty(id);
  }

  async renameProperty(id: string, name: string): Promise<Result<Property>> {
    const p = await this.getProperty(id);
    if (!p.ok) return p;
    const n = name.trim();
    if (n === "") return err(appError("INVALID", "La propiedad necesita un nombre", { reason: "NAME" }));
    if (await this.nameTaken(p.value.databaseId, n, id)) return err(appError("CONFLICT", "Ya existe una propiedad con ese nombre", { reason: "DUPLICATE_NAME" }));
    const oldName = p.value.name;
    await this.db.transaction(async (tx) => {
      await tx.exec("UPDATE properties SET name = ? WHERE id = ?", [n, id]);
      // Las fórmulas de la misma base que citan el nombre antiguo pasan a citar el nuevo
      const formulas = await tx.query<PropRow>("SELECT * FROM properties WHERE database_id = ? AND type = 'formula'", [p.value.databaseId]);
      for (const f of formulas) {
        const cfg = JSON.parse(f.config) as PropertyConfig;
        const expr = String(cfg.expression ?? "");
        const next = rewriteReference(expr, oldName, n);
        if (next !== expr) await tx.exec("UPDATE properties SET config = ? WHERE id = ?", [JSON.stringify({ ...cfg, expression: next }), f.id]);
      }
    });
    return this.getProperty(id);
  }

  /** `afterId`: undefined = al final, null = al inicio, id = justo después de esa propiedad. */
  async moveProperty(id: string, afterId?: string | null): Promise<Result<Property>> {
    const p = await this.getProperty(id);
    if (!p.ok) return p;
    const others = (await this.listProperties(p.value.databaseId)).filter((x) => x.id !== id);
    let before: string | null, after: string | null;
    if (afterId === undefined) { before = others.at(-1)?.position ?? null; after = null; }
    else if (afterId === null) { before = null; after = others[0]?.position ?? null; }
    else {
      const i = others.findIndex((x) => x.id === afterId);
      if (i === -1) return notFound("La propiedad de referencia", afterId);
      before = others[i]!.position; after = others[i + 1]?.position ?? null;
    }
    await this.db.exec("UPDATE properties SET position = ? WHERE id = ?", [positionBetween(before, after), id]);
    return this.getProperty(id);
  }

  async deleteProperty(id: string): Promise<Result<void>> {
    const p = await this.getProperty(id);
    if (!p.ok) return p;
    // Una relación es una pareja de propiedades: se borran las dos (los vínculos y valores se van en cascada)
    const paired = p.value.type === "relation" ? (p.value.config.pairedPropertyId as string | undefined) : undefined;
    await this.db.transaction(async (tx) => {
      await tx.exec("DELETE FROM properties WHERE id = ?", [id]);
      if (paired && paired !== id) await tx.exec("DELETE FROM properties WHERE id = ?", [paired]);
    });
    return ok(undefined);
  }

  /** Cambia las opciones de una selección; los valores que usaban una opción eliminada se limpian. */
  async updatePropertyConfig(id: string, config: PropertyConfig): Promise<Result<Property>> {
    const p = await this.getProperty(id);
    if (!p.ok) return p;
    if (config.options) {
      const ids = config.options.map((o) => o.id);
      if (new Set(ids).size !== ids.length || config.options.some((o) => !o.id || o.name.trim() === "")) {
        return err(appError("INVALID", "Las opciones necesitan un id único y un nombre", { reason: "OPTIONS" }));
      }
    }
    const next = { ...p.value.config, ...config };
    await this.db.transaction(async (tx) => {
      await tx.exec("UPDATE properties SET config = ? WHERE id = ?", [JSON.stringify(next), id]);
      if (next.options && (p.value.type === "select" || p.value.type === "status" || p.value.type === "multi_select")) {
        const valid = new Set(next.options.map((o) => o.id));
        const cells = await tx.query<{ database_id: string; page_id: string; value: string }>("SELECT database_id, page_id, value FROM cell_values WHERE property_id = ?", [id]);
        for (const c of cells) {
          const v = JSON.parse(c.value) as string | string[];
          const keep = Array.isArray(v) ? v.filter((x) => valid.has(x)) : valid.has(v) ? v : null;
          const empty = keep === null || (Array.isArray(keep) && keep.length === 0);
          if (empty) await tx.exec("DELETE FROM cell_values WHERE database_id = ? AND page_id = ? AND property_id = ?", [c.database_id, c.page_id, id]);
          else if (Array.isArray(v) && Array.isArray(keep) && keep.length !== v.length) await tx.exec("UPDATE cell_values SET value = ? WHERE database_id = ? AND page_id = ? AND property_id = ?", [JSON.stringify(keep), c.database_id, c.page_id, id]);
        }
      }
    });
    return this.getProperty(id);
  }

  // ---- Relaciones y rollups ----

  /** Crea una relación bidireccional: una propiedad en esta base y su pareja en la base destino (que puede ser la misma). */
  async addRelation(dbId: string, input: { name: string; targetDatabaseId: string; pairedName: string }): Promise<Result<{ property: Property; paired: Property }>> {
    const target = await this.getDatabase(input.targetDatabaseId);
    if (!target.ok) return target;
    const a = await this.addProperty(dbId, { name: input.name, type: "relation", config: { targetDatabaseId: input.targetDatabaseId } });
    if (!a.ok) return a;
    const b = await this.addProperty(input.targetDatabaseId, { name: input.pairedName, type: "relation", config: { targetDatabaseId: dbId, pairedPropertyId: a.value.id } });
    if (!b.ok) { await this.db.exec("DELETE FROM properties WHERE id = ?", [a.value.id]); return b; }
    await this.db.exec("UPDATE properties SET config = ? WHERE id = ?", [JSON.stringify({ ...a.value.config, pairedPropertyId: b.value.id }), a.value.id]);
    const [pa, pb] = [await this.getProperty(a.value.id), await this.getProperty(b.value.id)];
    return pa.ok && pb.ok ? ok({ property: pa.value, paired: pb.value }) : err(appError("STORAGE", "No se pudo crear la relación"));
  }

  /** Rollup: calcula sobre las filas relacionadas. Contar no necesita propiedad; el resto exige una propiedad numérica de la base relacionada. */
  async addRollup(dbId: string, input: { name: string; relationPropertyId: string; targetPropertyId?: string; fn: RollupFunction }): Promise<Result<Property>> {
    if (!ROLLUP_FUNCTIONS.includes(input.fn)) return err(appError("INVALID", "Función de rollup desconocida", { reason: "FUNCTION" }));
    const rel = await this.getProperty(input.relationPropertyId);
    if (!rel.ok) return rel;
    if (rel.value.type !== "relation" || rel.value.databaseId !== dbId) return err(appError("INVALID", "El rollup necesita una relación de esta base de datos", { reason: "RELATION" }));
    if (input.fn !== "count") {
      if (!input.targetPropertyId) return err(appError("INVALID", "Elige la propiedad que se va a calcular", { reason: "TARGET" }));
      const t = await this.getProperty(input.targetPropertyId);
      if (!t.ok) return t;
      if (t.value.databaseId !== rel.value.config.targetDatabaseId) return err(appError("INVALID", "La propiedad no pertenece a la base relacionada", { reason: "TARGET" }));
      if (t.value.type !== "number" && t.value.type !== "formula" && t.value.type !== "rollup") return err(appError("INVALID", "Solo se puede calcular sobre propiedades numéricas, fórmulas o rollups", { reason: "TARGET_TYPE" }));
    }
    const cfg = { relationPropertyId: input.relationPropertyId, fn: input.fn, ...(input.targetPropertyId ? { targetPropertyId: input.targetPropertyId } : {}) };
    const cyc = tryAddDefinition(await this.allDefs(), { id: "(nuevo)", name: input.name.trim(), databaseId: dbId, type: "rollup", config: cfg });
    if (!cyc.ok) return err(appError("CYCLE", cyc.error.message, { reason: "CYCLE" }));
    return this.addProperty(dbId, { name: input.name, type: "rollup", config: { relationPropertyId: input.relationPropertyId, fn: input.fn, ...(input.targetPropertyId ? { targetPropertyId: input.targetPropertyId } : {}) } });
  }

  protected async checkFormula(dbId: string, expression: string, selfId?: string, name?: string): Promise<Result<void>> {
    const parsed = parse(expression);
    if (!parsed.ok) return err(appError("INVALID", parsed.error.message, { reason: "SYNTAX", pos: parsed.error.pos }));
    const props = await this.listProperties(dbId);
    for (const n of referencedNames(expression)) {
      if (!props.some((x) => x.name === n)) return err(appError("INVALID", `No existe la propiedad «${n}» en esta base de datos`, { reason: "UNKNOWN_PROPERTY", name: n }));
    }
    const defs = await this.allDefs();
    const self = selfId ? defs.find((d) => d.id === selfId) : undefined;
    const cyc = tryAddDefinition(defs, { id: selfId ?? "(nuevo)", name: name ?? self?.name ?? "(nuevo)", databaseId: dbId, type: "formula", config: { expression } });
    return cyc.ok ? ok(undefined) : err(appError("CYCLE", cyc.error.message, { reason: "CYCLE" }));
  }

  /**
   * Vista previa de una fórmula antes de guardarla: valida (sintaxis, propiedades, ciclos) y la evalúa sobre la primera fila.
   * Devuelve `value: undefined` si la base no tiene filas (solo se validó).
   */
  async previewFormula(dbId: string, expression: string): Promise<Result<{ value: unknown; hasRow: boolean }>> {
    const checked = await this.checkFormula(dbId, expression);
    if (!checked.ok) return checked;
    const props = await this.listProperties(dbId);
    const rows = await this.loadRows(dbId, props);
    if (rows.length === 0) return ok({ value: undefined, hasRow: false });
    const engineRows = await this.engineValues(dbId, rows, new Map(), { id: "__preview", name: "__preview", databaseId: dbId, type: "formula", config: { expression } });
    return ok({ value: engineRows.get(rows[0]!.pageId), hasRow: true });
  }

  /** Propiedad calculada con una fórmula. Se rechaza al definirla si tiene errores de sintaxis, cita propiedades que no existen o crea una referencia circular. */
  async addFormula(dbId: string, input: { name: string; expression: string }): Promise<Result<Property>> {
    const d = await this.getDatabase(dbId);
    if (!d.ok) return d;
    const checked = await this.checkFormula(dbId, input.expression, undefined, input.name.trim());
    if (!checked.ok) return checked;
    return this.addProperty(dbId, { name: input.name, type: "formula", config: { expression: input.expression } });
  }

  async updateFormula(propId: string, expression: string): Promise<Result<Property>> {
    const p = await this.getProperty(propId);
    if (!p.ok) return p;
    if (p.value.type !== "formula") return err(appError("INVALID", "La propiedad no es una fórmula", { reason: "NOT_FORMULA" }));
    const checked = await this.checkFormula(p.value.databaseId, expression, propId);
    if (!checked.ok) return checked;
    await this.db.exec("UPDATE properties SET config = ? WHERE id = ?", [JSON.stringify({ ...p.value.config, expression }), propId]);
    return this.getProperty(propId);
  }
}
