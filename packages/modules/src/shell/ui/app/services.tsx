import { createContext, useContext, type ReactNode } from "react";
import { create } from "zustand";
import { OpenExternalProvider } from "@vnote/shared/design";
import type { RunnerApi } from "@vnote/modules/runner/ui";
import type { Notifier } from "@vnote/modules/reminders/ui";
import type { ExportRuntime } from "@vnote/modules/editor/ui";
import type { UnsplashRuntime } from "@vnote/modules/unsplash/ui";
import type { AssistantRuntime } from "@vnote/modules/assistant/ui";
import type { Keychain, Clock } from "@vnote/shared";
import type { InstanceLock, SqlStore } from "@vnote/modules/content";
import type { AssetStore } from "@vnote/modules/content";
import type { Workspace, WorkspaceManager } from "@vnote/modules/workspaces";
import type { UpdateInfo, GlobalShortcutService, SystemInfoPort } from "@vnote/modules/settings";
import type { FetchLike, FolderSyncPort, OAuthPort, BackupService, RestoreSource, RollbackStore, SyncStateStore, WindowClosePort } from "@vnote/modules/backup";

/** Servicios del núcleo y de la plataforma que la interfaz necesita; se inyectan desde cada cascarón (web o escritorio). */
/** Lo que cada cascarón aporta para el respaldo y la restauración (llavero, red, adjuntos y el tic periódico). */
export type BackupRuntime = {
  platform: "desktop" | "web";
  assetsFor(location: string): AssetStore;
  createService(ws: Workspace, store: SqlStore): BackupService;
  createRestoreSource(): RestoreSource;
  /** Suscripción al tic periódico (cada minuto): dispara los respaldos programados. */
  onTick(cb: () => void): () => void;
};

/** Respaldo unificado: lo que cada cascarón aporta (llavero, red y, solo en escritorio, carpeta nativa y retorno de OAuth). */
export type UnifiedBackupRuntime = {
  keychain: Keychain;
  fetch: FetchLike;
  folderPort?: (path: string) => FolderSyncPort;
  /** Diálogo nativo que además AUTORIZA esa carpeta para el respaldo (escritorio). */
  pickFolder?: () => Promise<string | null>;
  /** Al abrir la app: vuelve a autorizar la carpeta elegida antes. */
  restoreFolder?: (path: string) => Promise<boolean>;
  oauth?: OAuthPort;
  /** Abre la URL de verificación (p. ej. GitHub Device Flow) en el navegador del sistema. */
  openAuthUrl?: (url: string) => void;
  /** Almacén local persistente del estado base de sincronización bidireccional. */
  syncState?: SyncStateStore;
  /** Almacén local de puntos de seguridad previos a restauraciones destructivas. */
  rollback?: RollbackStore;
  /** Nombre legible del equipo/plataforma para etiquetar conflictos y versiones (inyectado desde la capa de plataforma). */
  deviceName?: string;
};

/** Recordatorios (RF-11): el notificador de la plataforma y el tic periódico que dispara la revisión. */
export type RemindersRuntime = {
  notifier: Notifier;
  onTick(cb: () => void): () => void;
  /** Hora local flotante actual (AAAA-MM-DDTHH:mm); por defecto, la del reloj del equipo. */
  nowLocal?: () => string;
};

export type AppServices = {
  workspaces: WorkspaceManager;
  clock: Clock;
  backup?: BackupRuntime;
  unifiedBackup?: UnifiedBackupRuntime;
  /** Ejecutor de código de los bloques (JavaScript y Python). Sin indicar, la aplicación crea el suyo; `null` lo desactiva. */
  codeRunner?: RunnerApi | null;
  /** Fotos de portada de Unsplash (RF-2.4, RF-9): el llavero y el `fetch` de cada cascarón. Sin él, la función no existe. */
  unsplash?: UnsplashRuntime;
  /** Asistente opcional (spec 015, RF-25): el `fetch` y el llavero de cada cascarón. Sin él, o sin proveedor elegido, no hay acciones. */
  assistant?: AssistantRuntime;
  reminders?: RemindersRuntime;
  /** Puerto de ciclo de vida de cierre de ventana/pestaña para sincronizar cambios pendientes (RF-104). */
  windowClose?: WindowClosePort;
  /** Solo en escritorio: abre una carpeta en el explorador de archivos del sistema. */
  /** Solo en la web: garantiza un único editor por espacio entre pestañas (CL-22). */
  instanceLock?: InstanceLock;
  revealLocation?: (location: string) => void;
  /** Solo en escritorio: abre una dirección permitida en el navegador (en la ventana de Tauri, `target="_blank"` no hace nada). */
  openExternal?: (url: string) => void;
  /** Solo en escritorio: diálogo nativo para elegir una carpeta (RF-25); null si se cancela. */
  pickFolder?: () => Promise<string | null>;
  /** Exportar páginas a HTML/PDF (RF-24): de dónde salen los adjuntos de un espacio y cómo entrega cada plataforma el resultado. */
  exporter?: { assetsFor(location: string): AssetStore; runtime: ExportRuntime };
  /** Solo en escritorio: busca una versión nueva y abre su página de descarga (RF-19). */
  updates?: { check: () => Promise<UpdateInfo>; openDownload: (url: string) => void };
  /** «Informe del sistema» en Ajustes (spec 015, RF-10): cada plataforma da su diagnóstico. */
  systemInfo?: SystemInfoPort;
  /** Solo en escritorio: atajo global de captura rápida y la orden que un atajo del sistema puede ejecutar. */
  globalShortcut?: { service: GlobalShortcutService; command: string };
  /** Solo en escritorio: avisa cuando otra ventana (la de captura) guardó una nota en un espacio. */
  /** Solo en escritorio: la ventana de recordatorio pidió abrir una tarea (espacio y página). */
  onOpenTask?: (cb: (e: { workspaceId: string; pageId: string }) => void) => () => void;
  onCaptured?: (cb: (workspaceId: string) => void) => () => void;
};

const Ctx = createContext<AppServices | null>(null);

export function AppServicesProvider({ services, children }: { services: AppServices; children: ReactNode }) {
  return <Ctx.Provider value={services}><OpenExternalProvider open={services.openExternal}>{children}</OpenExternalProvider></Ctx.Provider>;
}

export function useServices(): AppServices {
  const s = useContext(Ctx);
  if (!s) throw new Error("useServices debe usarse dentro de un AppServicesProvider");
  return s;
}

/** Estado SOLO de interfaz (qué está abierto). Los datos viven en el núcleo, no aquí. */
type UiState = {
  workspaceId: string | null;
  openPageId: string | null;
  openWorkspace: (id: string | null) => void;
  openPage: (id: string | null) => void;
  reset: () => void;
};

export const useUiStore = create<UiState>((set) => ({
  workspaceId: null,
  openPageId: null,
  openWorkspace: (id) => set({ workspaceId: id, openPageId: null }),
  openPage: (id) => set({ openPageId: id }),
  reset: () => set({ workspaceId: null, openPageId: null }),
}));
