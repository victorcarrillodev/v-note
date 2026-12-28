import { appError, err, ok, type Result } from "@vnote/shared";
import type { Clock } from "@vnote/shared";
import { newId } from "@vnote/shared";
import { migrate } from "@vnote/modules/content";
import { migrations } from "@vnote/modules/content";
import type { SqlExecutor, SqlStore } from "@vnote/modules/content";
import { parseCustomAccent, type CustomAccent } from "@vnote/modules/content";
import type { AppConfigStore, WorkspaceStorage } from "../ports/ports";

export type Workspace = { id: string; name: string; location: string; isCaptureDefault: boolean; color?: CustomAccent };
type Registry = { version: 1; workspaces: Workspace[] };
const REGISTRY_VERSION = 1;

/**
 * Tablas efímeras estrictamente locales que nunca viajan en `serializeWorkspace`:
 * escribir en ellas (p. ej. `page_visits` al abrir una página) no marca el espacio como modificado (RF-98).
 */
const LOCAL_ONLY_WRITE_RE =
  /^\s*(?:(?:INSERT(?:\s+OR\s+\w+)?|REPLACE)\s+INTO|UPDATE(?:\s+OR\s+\w+)?|DELETE\s+FROM)\s+["`[]?(page_visits|backup_runs|asset_text|quick_capture_draft|page_snapshots)["`\]]?(?:\s|\(|$)/i;

function isLocalOnlyWrite(sql: string): boolean {
  if (sql.includes(";")) {
    const parts = sql.split(";").map((s) => s.trim()).filter(Boolean);
    return parts.length > 0 && parts.every((part) => LOCAL_ONLY_WRITE_RE.test(part));
  }
  return LOCAL_ONLY_WRITE_RE.test(sql);
}

/** Envuelve un almacén para avisar en cada escritura sincronizable (exec o transacción); las lecturas y tablas locales no avisan. */
function notifyingStore(store: SqlStore, notify: () => void): SqlStore {
  return {
    exec: async (sql, params) => {
      await store.exec(sql, params);
      if (!isLocalOnlyWrite(sql)) notify();
    },
    query: (sql, params) => store.query(sql, params),
    transaction: async <T,>(fn: (tx: SqlExecutor) => Promise<T>) => {
      let wroteSynced = false;
      const r = await store.transaction(async (tx) =>
        fn({
          exec: async (sql, params) => {
            await tx.exec(sql, params);
            if (!isLocalOnlyWrite(sql)) wroteSynced = true;
          },
          query: (sql, params) => tx.query(sql, params),
        }),
      );
      if (wroteSynced) notify();
      return r;
    },
    close: () => store.close(),
  };
}

export class WorkspaceManager {
  private open_ = new Map<string, SqlStore>();
  private opening = new Map<string, Promise<Result<{ workspace: Workspace; store: SqlStore }>>>();
  private writeListeners = new Set<(workspaceId: string) => void>();
  private deleteListeners = new Set<(e: { workspaceId: string; deletedAt: number }) => void>();
  private silentDepth = 0;
  constructor(private config: AppConfigStore, private storage: WorkspaceStorage, private clock: Clock) {}

  /** Suscribe un aviso que recibe el id del espacio cada vez que se escribe en su base (para el respaldo continuo). */
  onWrite(cb: (workspaceId: string) => void): () => void {
    this.writeListeners.add(cb);
    return () => void this.writeListeners.delete(cb);
  }

  /** Ejecuta operaciones originadas por sincronización o restauración remota sin emitir eco en `onWrite`. */
  async withoutWriteNotification<T>(fn: () => Promise<T>): Promise<T> {
    this.silentDepth++;
    try {
      return await fn();
    } finally {
      this.silentDepth--;
    }
  }

  /** Suscribe un aviso cuando se elimina definitivamente un espacio (para registrar lápidas de sincronización). */
  onDelete(cb: (e: { workspaceId: string; deletedAt: number }) => void): () => void {
    this.deleteListeners.add(cb);
    return () => void this.deleteListeners.delete(cb);
  }

  private track(id: string, store: SqlStore): SqlStore {
    return notifyingStore(store, () => {
      if (this.silentDepth === 0) this.writeListeners.forEach((l) => l(id));
    });
  }

  private async load(): Promise<Result<Registry>> {
    const text = await this.config.read();
    if (text === null) return ok({ version: REGISTRY_VERSION, workspaces: [] });
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return err(appError("STORAGE", "El registro de espacios de trabajo está dañado; no se modificó"));
    }
    const reg = parsed as Partial<Registry>;
    if (typeof reg.version === "number" && reg.version > REGISTRY_VERSION) {
      return err(appError("UNSUPPORTED_VERSION", "El registro de espacios es de una versión más nueva", { found: reg.version, supported: REGISTRY_VERSION }));
    }
    if (!Array.isArray(reg.workspaces)) return err(appError("STORAGE", "El registro de espacios de trabajo es inválido; no se modificó"));
    return ok({ version: REGISTRY_VERSION, workspaces: reg.workspaces });
  }

  private save(reg: Registry): Promise<void> {
    return this.config.write(JSON.stringify(reg, null, 2));
  }

  async list(): Promise<Result<Workspace[]>> {
    const r = await this.load();
    return r.ok ? ok(r.value.workspaces) : r;
  }

  async create(input: { name: string; location?: string; id?: string; color?: CustomAccent }): Promise<Result<Workspace>> {
    const name = input.name.trim();
    if (name === "") return err(appError("INVALID", "El nombre del espacio de trabajo no puede estar vacío"));
    let parsedColor: CustomAccent | undefined;
    if (input.color !== undefined) {
      const c = parseCustomAccent(input.color);
      if (!c) return err(appError("INVALID", "El color del espacio de trabajo no es válido"));
      parsedColor = c;
    }
    let customId: string | undefined;
    if (input.id !== undefined) {
      customId = input.id.trim();
      if (customId === "") return err(appError("INVALID", "El identificador del espacio de trabajo no puede estar vacío"));
    }
    const reg = await this.load();
    if (!reg.ok) return reg;
    if (customId !== undefined && reg.value.workspaces.some((w) => w.id === customId)) {
      return err(appError("CONFLICT", "Ya existe otro espacio de trabajo con ese identificador", { id: customId }));
    }
    const id = customId ?? newId();
    const location = input.location ?? this.storage.defaultLocation(id);
    const norm = (l: string) => l.replace(/[\\/]+$/, "");
    if (reg.value.workspaces.some((w) => norm(w.location) === norm(location))) return err(appError("CONFLICT", "Esa carpeta ya la usa otro espacio de trabajo", { location }));
    const store = await this.storage.open(location);
    const migrated = await migrate(store, migrations);
    if (!migrated.ok) { await store.close(); return migrated; }
    const ws: Workspace = {
      id,
      name,
      location,
      isCaptureDefault: reg.value.workspaces.length === 0,
      ...(parsedColor ? { color: parsedColor } : {}),
    };
    reg.value.workspaces.push(ws);
    await this.save(reg.value);
    this.open_.set(id, this.track(id, store));
    return ok(ws);
  }

  async rename(id: string, name: string): Promise<Result<Workspace>> {
    if (name.trim() === "") return err(appError("INVALID", "El nombre del espacio de trabajo no puede estar vacío"));
    const reg = await this.load();
    if (!reg.ok) return reg;
    const ws = reg.value.workspaces.find((w) => w.id === id);
    if (!ws) return err(appError("NOT_FOUND", "El espacio de trabajo no existe", { id }));
    ws.name = name.trim();
    await this.save(reg.value);
    return ok(ws);
  }

  /** Abre (o reutiliza) la base de un espacio. Si su ubicación no está disponible, avisa y NO crea una base vacía. */
  async open(id: string): Promise<Result<{ workspace: Workspace; store: SqlStore }>> {
    const reg = await this.load();
    if (!reg.ok) return reg;
    const ws = reg.value.workspaces.find((w) => w.id === id);
    if (!ws) return err(appError("NOT_FOUND", "El espacio de trabajo no existe", { id }));
    const cached = this.open_.get(id);
    if (cached) return ok({ workspace: ws, store: cached });
    const inflight = this.opening.get(id);
    if (inflight) return inflight;
    const task = (async (): Promise<Result<{ workspace: Workspace; store: SqlStore }>> => {
      if (!(await this.storage.exists(ws.location))) {
        return err(appError("STORAGE", "La ubicación de datos de este espacio no está disponible", { location: ws.location, reason: "UNAVAILABLE" }));
      }
      const store = await this.storage.open(ws.location);
      const migrated = await migrate(store, migrations);
      if (!migrated.ok) { await store.close(); return migrated; }
      const tracked = this.track(id, store);
      this.open_.set(id, tracked);
      return ok({ workspace: ws, store: tracked });
    })().finally(() => {
      this.opening.delete(id);
    });
    this.opening.set(id, task);
    return task;
  }

  /** Cierra la base abierta de un espacio (la siguiente apertura la reabre desde su ubicación). */
  async closeWorkspace(id: string): Promise<void> {
    const inflight = this.opening.get(id);
    if (inflight) await inflight.catch(() => {});
    const store = this.open_.get(id);
    if (store) { await store.close(); this.open_.delete(id); }
  }

  /** Cambia la ubicación registrada de un espacio. Lanza si no puede guardar el registro (el llamador revierte). */
  async relocate(id: string, location: string): Promise<void> {
    const reg = await this.load();
    if (!reg.ok) throw new Error(reg.error.message);
    const ws = reg.value.workspaces.find((w) => w.id === id);
    if (!ws) throw new Error("El espacio de trabajo no existe");
    await this.closeWorkspace(id);
    ws.location = location;
    await this.save(reg.value);
  }

  async setCaptureDefault(id: string): Promise<Result<Workspace>> {
    const reg = await this.load();
    if (!reg.ok) return reg;
    const target = reg.value.workspaces.find((w) => w.id === id);
    if (!target) return err(appError("NOT_FOUND", "El espacio de trabajo no existe", { id }));
    for (const w of reg.value.workspaces) w.isCaptureDefault = w.id === id;
    await this.save(reg.value);
    return ok(target);
  }

  async setColor(id: string, color: CustomAccent | undefined): Promise<Result<Workspace>> {
    const reg = await this.load();
    if (!reg.ok) return reg;
    const ws = reg.value.workspaces.find((w) => w.id === id);
    if (!ws) return err(appError("NOT_FOUND", "El espacio de trabajo no existe", { id }));
    if (color === undefined) {
      delete ws.color;
    } else {
      const parsed = parseCustomAccent(color);
      if (!parsed) return err(appError("INVALID", "El color del espacio de trabajo no es válido"));
      ws.color = parsed;
    }
    await this.save(reg.value);
    return ok(ws);
  }

  async captureDefault(): Promise<Result<Workspace | null>> {
    const l = await this.list();
    return l.ok ? ok(l.value.find((w) => w.isCaptureDefault) ?? null) : l;
  }

  /**
   * Datos que la interfaz muestra antes de confirmar una eliminación (CL-29). Solo lee: no migra ni deja abierta una base que
   * no lo estaba. Si no se puede leer el respaldo (carpeta no disponible o base ilegible), `backupUnknown` lo avisa.
   */
  async prepareDelete(id: string): Promise<Result<{ name: string; lastBackupAt: number | null; hasNoBackup: boolean; backupUnknown?: true }>> {
    const reg = await this.load();
    if (!reg.ok) return reg;
    const ws = reg.value.workspaces.find((w) => w.id === id);
    if (!ws) return err(appError("NOT_FOUND", "El espacio de trabajo no existe", { id }));
    const unknown = ok({ name: ws.name, lastBackupAt: null, hasNoBackup: false, backupUnknown: true as const });
    let store = this.open_.get(id);
    const temporary = !store;
    if (!store) {
      try {
        if (!(await this.storage.exists(ws.location))) return unknown;
        store = await this.storage.open(ws.location);
      } catch { return unknown; }
    }
    try {
      const rows = await store.query<{ value: string }>("SELECT value FROM meta WHERE key = 'last_backup_at'");
      const lastBackupAt = rows[0] ? Number(rows[0].value) : null;
      return ok({ name: ws.name, lastBackupAt, hasNoBackup: lastBackupAt === null });
    } catch { return unknown; } finally { if (temporary) await store.close().catch(() => {}); }
  }

  /** Elimina un espacio y sus datos. Exige escribir el nombre exacto (constitución, art. 5). */
  async delete(id: string, opts: { typedName: string }): Promise<Result<void>> {
    const reg = await this.load();
    if (!reg.ok) return reg;
    const ws = reg.value.workspaces.find((w) => w.id === id);
    if (!ws) return err(appError("NOT_FOUND", "El espacio de trabajo no existe", { id }));
    if (opts.typedName !== ws.name) return err(appError("NEEDS_CONFIRMATION", "Debes escribir el nombre exacto del espacio para eliminarlo", { id }));
    await this.closeWorkspace(id);
    try { await this.storage.remove(ws.location); } catch (e) {
      return err(appError("STORAGE", "No se pudieron borrar los datos del espacio; no se eliminó", { id, reason: e instanceof Error ? e.message : String(e) }));
    }
    reg.value.workspaces = reg.value.workspaces.filter((w) => w.id !== id);
    await this.save(reg.value);
    const deletedAt = this.clock.now();
    this.deleteListeners.forEach((l) => l({ workspaceId: id, deletedAt }));
    return ok(undefined);
  }
}
