# Plan de Implementación — Spec 007: Sincronización entre equipos, respaldos y restauración

## Descripción del objetivo

Evolucionar el sistema actual de respaldo unificado unidireccional (`packages/modules/src/backup`) a un sistema completo de **sincronización bidireccional entre equipos, respaldos unificados y restauración segura** sobre los cuatro destinos existentes (**Google Drive, GitHub, Dropbox y carpeta local**), cumpliendo todos los requisitos de la Especificación 007 (`spec-007-sincronizacion-respaldos.md`).

Al completar este plan:
1. Al conectar un equipo nuevo o no sincronizado a un destino con datos previos, la app inspecciona sin escribir y presenta el diálogo de incorporación (*Traer de la nube*, *Fusionar ambos* o *Subir lo local*, según haya datos locales).
2. Los cambios en espacios, páginas, bloques, diagramas, bases de datos, etiquetas, tareas, papelera, adjuntos y **preferencias portables** (tema, acento, idioma, tipografía, densidad, editor, Unsplash) se sincronizan bidireccionalmente en automático (arranque, foco, edición con *debounce*, sondeo ligero y botón manual) y se reflejan en caliente sin reiniciar ni interrumpir la edición activa.
3. Los conflictos se resuelven sin pérdida (fusión a tres vías con copia de conflicto visible para páginas; LWW determinista para preferencias/metadatos) y los borrados se propagan mediante lápidas (*tombstones*) donde edición offline vence a borrado.
4. Toda restauración destructiva crea un punto de seguridad local (*rollback*); GitHub y Drive exponen historial de versiones donde esté disponible; y se puede exportar/importar un paquete de respaldo manual local sin desconectar la cuenta.

---

## Revisión requerida por el usuario

> [!IMPORTANT]
> **Cambio respecto a la Spec 006 (D-6) y `themeNotInBackup.test.ts`:**
> De acuerdo con D-5 de la Spec 007, las preferencias portables (`theme`, `accent`, `lang`, `font`, `density`, preferencias del editor y `unsplashEnabled`) pasarán a sincronizarse en `app/preferences.json` dentro del respaldo unificado. La serialización individual de un espacio (`serializeWorkspace`) seguirá sin incluir preferencias, y actualizaremos `themeNotInBackup.test.ts` para verificar que: (1) `serializeWorkspace` sigue limpio, (2) `app/preferences.json` solo incluye la lista blanca portable y (3) nunca viajan tokens, credenciales ni rutas locales.

> [!IMPORTANT]
> **Ubicación de la documentación oficial en el repositorio:**
> Al aprobar este plan, el primer paso será guardar la Spec 007 en `docs/specs/007-v-note-sincronizacion-respaldos/spec.md` y este plan en `docs/specs/007-v-note-sincronizacion-respaldos/plan.md`, además de actualizar `docs/backup-format.md` con el manifiesto v4 y las lápidas.

> [!NOTE]
> **Sin nuevas dependencias externas:**
> Todo el motor de sincronización, fusión a tres vías, lápidas, paquetes manuales y rollback se implementará en TypeScript puro sobre Web Crypto y los puertos existentes (`FetchLike`, `FolderSyncPort`, `Keychain`, `SqlStore`, `AssetStore`), respetando la Constitución (Regla 1).

---

## Arquitectura y flujo de sincronización

```mermaid
flowchart TD
    T["Disparador (Arranque / Foco / Edición / Sondeo / Manual)"] --> M["Mutex single-flight en UnifiedSyncController"]
    M --> R["1. readManifest() ligero"]
    R --> V{"formatVersion remoto > soportado?"}
    V -- Sí --> PauseVer["Pausar sync + aviso Actualizar app (RF-8.5)"]
    V -- No --> Diff{"¿Cambios remotos vs baseManifest?"}
    Diff -- Sí --> DL["2. downloadFiles(rutas cambiadas)"]
    Diff -- No --> LocalCheck{"¿Cambios locales?"}
    DL --> Merge["3. computeThreeWayMerge(base, local, remote)"]
    Merge --> Guard{"¿Página abierta en edición activa?"}
    Guard -- Sí --> Defer["Diferir aplicación hasta guardar/pausa (RF-3.4)"]
    Guard -- No --> Apply["4. applyRemoteChanges() atómico en SQLite + UI + Preferencias"]
    Apply --> UploadNeeded{"¿Hay cambios locales o copias de conflicto por subir?"}
    LocalCheck -- Sí --> UploadNeeded
    LocalCheck -- No --> Done["Estado: Al día"]
    UploadNeeded -- No --> SaveBase["Guardar nuevo baseManifest local"] --> Done
    UploadNeeded -- Sí --> Push["5. applyChanges(expectedRevision = remote.revision)"]
    Push --> Lock{"¿REF_CONFLICT (otro equipo subió antes)?"}
    Lock -- Sí --> Retry["Reintentar ciclo (máx. 3 veces, RF-8.7)"] --> R
    Lock -- No --> SaveBase
```

```mermaid
flowchart LR
    subgraph Modules["packages/modules/src/backup"]
        Domain["domain/\ndestination.ts (v4)\ntombstones.ts\nsyncMerge.ts\nportablePrefs.ts\nsnapshotPackage.ts"]
        App["application/\nsyncOnboarding.ts\napplyRemoteSync.ts\nrollbackService.ts\nunifiedSyncController.ts\ndestinations/*"]
        Ports["ports/\nhttp.ts\nsyncStatePort.ts\nrollbackPort.ts"]
        UI["ui/\nSyncStatusBadge.tsx\nSyncOnboardingDialog.tsx\nConflictNotice.tsx\nRevisionHistoryDialog.tsx\nUnifiedBackupPanel.tsx"]
    end
    subgraph Platforms["packages/platform-tauri & platform-web"]
        PT["platform-tauri/src/backup/\ntauriRollbackStore.ts\ntauriSyncStateStore.ts"]
        PW["platform-web/src/backup/\nwebRollbackStore.ts\nwebSyncStateStore.ts"]
    end
    subgraph Shell["packages/modules/src/shell"]
        SH["shell/ui/app/App.tsx\nservices.tsx\nuseSyncLifecycle.ts"]
    end

    App --> Domain
    App --> Ports
    UI --> App
    UI --> Domain
    PT -.implementa.-> Ports
    PW -.implementa.-> Ports
    SH --> UI
    SH --> App
```

---

## Cambios propuestos

### 1. Documentación de la Spec y Formato

#### [NEW] [spec.md](file:///home/vic/Escritorio/proyectos/personal/v-note/docs/specs/007-v-note-sincronizacion-respaldos/spec.md)
Guardar la Especificación 007 aprobada (desde el borrador en el artefacto).

#### [NEW] [plan.md](file:///home/vic/Escritorio/proyectos/personal/v-note/docs/specs/007-v-note-sincronizacion-respaldos/plan.md)
Guardar este plan técnico aprobado.

#### [MODIFY] [backup-format.md](file:///home/vic/Escritorio/proyectos/personal/v-note/docs/backup-format.md)
Documentar el manifiesto unificado `version: 4`, el campo `maxFormatVersion`, `revision`, `tombstones`, `summary` y la nueva política de `app/preferences.json` (preferencias portables con marca de tiempo por clave, excluyendo credenciales y estado de ventana).

---

### 2. Dominio de sincronización (`packages/modules/src/backup/domain/`)

#### [MODIFY] [destination.ts](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/backup/domain/destination.ts)
Ampliar los tipos del manifiesto (compatible hacia atrás con `version: 3`) y el puerto `BackupDestination`:
```ts
export type Tombstone = {
  kind: "page" | "workspace";
  id: string;
  workspaceId?: string;
  deletedAt: number;
  deviceId: string;
};

export type RemoteManifest = {
  version: 3 | 4;
  /** Mayor formatVersion de espacio presente en el destino; permite pausar equipos viejos sin descargar todo. */
  maxFormatVersion?: number;
  /** Identificador de revisión para optimistic locking (hash/commit/rev). */
  revision?: string;
  updatedAt: number;
  deviceId?: string;
  deviceName?: string;
  summary?: { workspaceCount: number; pageCount: number };
  tombstones?: Tombstone[];
  files: Record<string, ManifestEntry>;
};

export type RemoteRevision = {
  id: string;
  createdAt: number;
  label: string;
  deviceName?: string;
};
```
Extender `BackupDestination`:
- `downloadFiles(paths: string[], opts?: { signal?: AbortSignal }): Promise<DestResult<Map<string, Uint8Array>>>`
- `applyChanges(ops: { put: FileChange[]; remove: string[]; nextManifest: RemoteManifest; expectedRevision?: string | null }, opts?: { signal?: AbortSignal }): Promise<DestResult<SyncReceipt>>`
- Opcionales para historial nativo (RF-7.3):
  - `listRevisions?(opts?: { limit?: number; signal?: AbortSignal }): Promise<DestResult<RemoteRevision[]>>`
  - `downloadRevision?(revisionId: string, opts?: { signal?: AbortSignal }): Promise<DestResult<Map<string, Uint8Array>>>`

#### [MODIFY] [http.ts](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/backup/ports/http.ts)
Agregar `"UNSUPPORTED_VERSION"` y `"QUOTA_EXCEEDED"` a `BackupErrorKind` para distinguir con precisión cuota llena y versión de formato superior (RF-8.3, RF-8.5).

#### [NEW] `packages/modules/src/backup/domain/tombstones.ts` (+ `tombstones.test.ts`)
Reglas puras para lápidas (RF-6):
- `mergeTombstones(local, remote, nowMs, retentionDays = 90)`: unión determinista por `(kind, id)` conservando la fecha más reciente y podando entradas vencidas de forma segura.
- `isDeletedByTombstone(tombstones, kind, id, entityUpdatedAt)`: determina si la entidad fue borrada y detecta el caso **edición offline vs. borrado** para activar preservación (RF-6.4).

#### [NEW] `packages/modules/src/backup/domain/portablePrefs.ts` (+ `portablePrefs.test.ts`)
Lista blanca estricta de preferencias portables (RF-4.2, RF-4.3):
- Claves permitidas: `theme`, `accent`, `lang`, `font`, `density`, `editorPrefs`, `unsplashEnabled`.
- Formato versionado en `app/preferences.json`:
  ```ts
  export type PortablePrefEntry = { value: unknown; updatedAt: number; deviceId: string };
  export type PortablePreferencesPayload = { version: 2; entries: Record<string, PortablePrefEntry> };
  ```
- `extractPortablePreferences(...)`: filtra estrictamente la lista blanca (nunca tokens, `backup_unified`, rutas locales ni estado de ventana).
- `mergePortablePreferences(local, remote)`: LWW por clave con desempate determinista por `deviceId` (CL-4).
- Compatibilidad de lectura con `app/preferences.json` plano anterior.

#### [NEW] `packages/modules/src/backup/domain/syncMerge.ts` (+ `syncMerge.test.ts`)
Motor puro de **fusión a tres vías** (`computeThreeWayMerge`):
- Valida `remote.maxFormatVersion <= SUPPORTED_FORMAT_VERSION` (RF-8.5).
- Clasifica cada ruta entre `baseManifest`, `localFiles` y `remoteManifest`:
  - Sin cambios en ambos → nada.
  - Solo cambió remoto → descargar y aplicar localmente.
  - Solo cambió local → marcar para subida.
  - Cambió en ambos con mismo SHA-256 → sin conflicto (RF-5.5).
  - Cambió en ambos con distinto SHA-256:
    - Página (`workspaces/<ws>/data/<pageId>.json`): conserva la de mayor `updatedAt` en `<pageId>`, genera `ConflictCopy` con nuevo ID determinista y título `<título> (conflicto - <deviceName>, <YYYY-MM-DD HH:mm>)` en el mismo padre/espacio (RF-5.2).
    - Base de datos (`databases/<id>.json`): fusiona propiedades/vistas/filas distintas cuando no colisionan; colisión en misma fila delega en copia de conflicto (RF-5.3).
    - Preferencias (`app/preferences.json`): fusiona con `mergePortablePreferences` (RF-5.4).
    - Metadatos de espacio (`app/workspaces.json`): LWW por campo + unión de espacios nuevos + respeto a lápidas de espacio (conservando ediciones offline si hubo borrado remoto, RF-6.4).
- Archivo remoto corrupto/JSON inválido: lo registra en `warnings` y continúa sin abortar (RF-8.4).

#### [NEW] `packages/modules/src/backup/domain/snapshotPackage.ts` (+ `snapshotPackage.test.ts`)
Serialización y validación de paquete de respaldo manual portable (JSON/bundle determinista con manifiesto, checksums y adjuntos en base64 o carpeta) para exportar/importar sin tocar la cuenta conectada (RF-7.5).

---

### 3. Puertos y adaptadores de plataforma

#### [NEW] `packages/modules/src/backup/ports/syncStatePort.ts`
Puerto para persistir el estado local de sincronización (solo local, jamás sincronizado):
```ts
export type LocalSyncState = {
  deviceId: string;
  deviceName: string;
  destinationFingerprint: string | null;
  baseManifest: RemoteManifest | null;
  tombstones: Tombstone[];
  pendingConflicts: ConflictRecord[];
  lastSyncAt: number | null;
};

export interface SyncStateStore {
  load(): Promise<LocalSyncState | null>;
  save(state: LocalSyncState): Promise<void>;
  clearDestinationState(): Promise<void>;
}
```

#### [NEW] `packages/modules/src/backup/ports/rollbackPort.ts`
Puerto para crear, listar y leer puntos de seguridad locales (*rollback*) antes de restauraciones destructivas (RF-7.2):
```ts
export type RollbackMeta = { id: string; createdAt: number; reason: string; workspaceCount: number; pageCount: number };

export interface RollbackStore {
  save(meta: RollbackMeta, files: Map<string, Uint8Array>): Promise<void>;
  latest(): Promise<RollbackMeta | null>;
  load(id: string): Promise<Map<string, Uint8Array> | null>;
  prune(keepLast: number): Promise<void>;
}
```

#### [NEW] `packages/platform-tauri/src/backup/tauriSyncStateStore.ts` & `tauriRollbackStore.ts`
Implementaciones nativas en el directorio de datos de la app (Tauri fs, atómicas por archivo temporal + rename, con pruebas unitarias).

#### [NEW] `packages/platform-web/src/backup/webSyncStateStore.ts` & `webRollbackStore.ts`
Implementaciones para web sobre IndexedDB / OPFS (con fallback seguro en modo privado), con pruebas unitarias.

---

### 4. Adaptadores de destino (`packages/modules/src/backup/application/destinations/`)

#### [MODIFY] [githubDestination.ts](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/backup/application/destinations/githubDestination.ts) & [githubClient.ts](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/backup/application/destinations/githubClient.ts)
- Implementar `downloadFiles(paths)` leyendo solo los blobs solicitados del árbol HEAD.
- Verificar `expectedRevision` contra el SHA del HEAD actual antes de crear commit (y seguir usando `updateRef` sin force → `REF_CONFLICT`).
- Implementar `listRevisions` (commits recientes de la rama) y `downloadRevision(commitSha)` para restauración a punto anterior (RF-7.3).
- Mapear errores de cuota/tamaño (`TOO_LARGE`, `QUOTA_EXCEEDED`).

#### [MODIFY] [googleDriveDestination.ts](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/backup/application/destinations/googleDriveDestination.ts)
- Implementar `downloadFiles(paths)` descargando solo los `remoteId` solicitados en paralelo controlado.
- En `applyChanges`: validar `expectedRevision` releyendo el `revision` actual del manifiesto antes de escribir; devolver `REF_CONFLICT` si cambió.
- Implementar `listRevisions` / `downloadRevision` cuando el historial de revisiones de Drive esté disponible (degradando limpiamente si un archivo antiguo fue purgado por Drive).
- Mapear error `403 storageQuotaExceeded` a `QUOTA_EXCEEDED`.

#### [MODIFY] [dropboxDestination.ts](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/backup/application/destinations/dropboxDestination.ts)
- Implementar `downloadFiles(paths)`.
- Usar revisión de Dropbox (`rev`) en `backup-manifest.json` para *optimistic locking* (`REF_CONFLICT` si cambió).
- Mapear `insufficient_space` a `QUOTA_EXCEEDED`.

#### [MODIFY] [localFolderDestination.ts](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/backup/application/destinations/localFolderDestination.ts)
- Implementar `downloadFiles(paths)`.
- Verificar `expectedRevision` antes de escribir el nuevo manifiesto y devolver `REF_CONFLICT` si otro proceso (p. ej. cliente de sincronización de escritorio) actualizó la carpeta mientras se preparaba la subida.

---

### 5. Casos de uso de aplicación (`packages/modules/src/backup/application/`)

#### [NEW] `packages/modules/src/backup/application/syncOnboarding.ts` (+ `syncOnboarding.test.ts`)
- `inspectDestination(dest)`: solo lectura (`checkConnection` + `readManifest`), devuelve `{ kind: "empty" | "has_data" | "unsupported_version", summary, manifest }`.
- `resolveInitialSync(strategy: "pull_replace" | "merge" | "push_overwrite" | "start_fresh", ...)`:
  - `"pull_replace"`: guarda rollback local automático (RF-7.2) → descarga y reemplaza espacios locales por ID + aplica preferencias portables → fija `baseManifest`.
  - `"merge"`: ejecuta `computeThreeWayMerge` con `base = null` → aplica cambios remotos sin pérdida → sube resultado fusionado.
  - `"push_overwrite"`: sube estado local como nueva revisión remota y fija `baseManifest`.
  - `"start_fresh"`: deja sincronización pausada sin escribir nada en remoto ni local.

#### [NEW] `packages/modules/src/backup/application/applyRemoteSync.ts` (+ `applyRemoteSync.test.ts`)
- Aplica un `MergePlan` en SQLite de forma atómica por espacio:
  - Crea espacios nuevos conservando su `id` exacto (requiere verificar/extender `WorkspaceManager` para soportar `createWithId` si no existe).
  - Actualiza o inserta páginas, bloques, bases de datos, etiquetas, tareas, notas de adjuntos y estilos dentro de una transacción.
  - Respeta el guardia de edición activa (`ActiveEditorGuard`: si la página está siendo editada con cambios sin guardar, la pospone en memoria para aplicarla al guardar/cerrar o generar copia de conflicto, RF-3.4).
  - Elimina páginas/espacios marcados por lápida (y avisa al shell si el espacio eliminado era el activo, CL-8).
  - Aplica preferencias portables y notifica a la UI para repintar en caliente (RF-4.4).

#### [NEW] `packages/modules/src/backup/application/rollbackService.ts` (+ `rollbackService.test.ts`)
- Orquesta la creación del punto de seguridad local antes de restauraciones destructivas y la reversión completa (`restoreFromRollback`) con validación previa.

#### [MODIFY] [appBackupService.ts](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/backup/application/appBackupService.ts)
- Incluir `portablePreferences` (via `extractPortablePreferences`), `tombstones`, `deviceId`, `deviceName`, `maxFormatVersion` y `summary` al construir el snapshot y el `RemoteManifest` v4.
- Exponer `buildLocalState()` reutilizable por el ciclo bidireccional y por el snapshot manual.

#### [MODIFY] [unifiedBackupController.ts](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/backup/application/unifiedBackupController.ts)
Evolucionar el controlador a **sincronización bidireccional completa**:
- Estados enriquecidos: `disconnected | idle | syncing | ok | offline_pending | conflict | retrying | paused_auth | paused_quota | paused_version | error`.
- Ciclo completo `runBidirectionalSync()` con:
  1. Single-flight mutex (RF-3.5).
  2. `readManifest()` ligero → detección de `UNSUPPORTED_VERSION`.
  3. Descarga incremental (`downloadFiles`) solo de rutas nuevas/modificadas en remoto.
  4. `computeThreeWayMerge` + `applyRemoteSync` (con guardia de edición activa).
  5. Subida incremental con `expectedRevision` y hasta 3 reintentos ante `REF_CONFLICT` (RF-8.7).
  6. Persistencia de nuevo `baseManifest` y registro de conflictos en `SyncStateStore`.
- Disparadores (RF-3.1):
  - `onAppStart()`
  - `onWindowFocus()` (con enfriamiento mínimo, p. ej. 30 s)
  - `notifyChange(workspaceId)` y `notifyPreferencesChange()` (con *debounce*)
  - Sondeo periódico configurable (por defecto 150 s mientras la ventana esté visible)
  - `syncNow()` manual
- *Backoff* exponencial en errores transitorios (`OFFLINE`, `RATE_LIMIT`, `SERVER`) y pausa limpia en `AUTH`, `QUOTA_EXCEEDED`, `UNSUPPORTED_VERSION`.

#### [MODIFY] [workspaceManager.ts](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/workspaces/application/workspaceManager.ts)
Verificar/añadir soporte para crear un espacio con `id` específico (`id?: string`) y registrar lápida al eliminar definitivamente un espacio, manteniendo compatibilidad total con los adaptadores de plataforma.

---

### 6. Interfaz de usuario y cableado (`packages/modules/src/backup/ui/`, `packages/modules/src/shell/ui/`)

#### [NEW] `packages/modules/src/backup/ui/SyncOnboardingDialog.tsx` (+ test)
Diálogo accesible (teclado + lector de pantalla) que aparece al conectar una cuenta con datos existentes: muestra resumen (espacios, páginas, última actualización, proveedor) y las opciones según si el equipo está vacío o tiene contenido local, con confirmación doble para «Subir lo local (sobrescribir la nube)» (RF-2).

#### [NEW] `packages/modules/src/backup/ui/SyncStatusBadge.tsx` (+ test)
Indicador compacto en la barra lateral/cabecera con icono + texto (nunca solo color, RF-3.6) mostrando estado, hora de última sincronización, número de conflictos o acción directa («Reconectar», «Actualizar app», «Sincronizar ahora»).

#### [NEW] `packages/modules/src/backup/ui/ConflictNotice.tsx` (+ test)
Aviso no intrusivo y lista de copias de conflicto recientes con botón para abrir la página original y la copia de conflicto y marcar como resuelto (RF-5.2).

#### [NEW] `packages/modules/src/backup/ui/RevisionHistoryDialog.tsx` (+ test)
Selector de puntos anteriores en el tiempo para proveedores con historial (GitHub / Drive), con confirmación explícita, creación automática de rollback y elección de propagar al remoto o pausar sync para revisar (RF-7.3, RF-7.4).

#### [MODIFY] [UnifiedBackupPanel.tsx](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/backup/ui/UnifiedBackupPanel.tsx)
Integrar:
- Nombre editable del dispositivo (RF-1.3).
- Flujo de inspección previa + `SyncOnboardingDialog` al conectar cualquier destino (Drive, GitHub, Dropbox, carpeta local).
- Botón «Sincronizar ahora», historial de versiones (cuando el destino lo soporte), sección de **Respaldo manual (Exportar / Importar paquete)** y botón **Revertir última restauración (rollback)** cuando exista uno (RF-7.2, RF-7.5).

#### [MODIFY] [App.tsx](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/shell/ui/app/App.tsx) & [services.tsx](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/shell/ui/app/services.tsx)
- Conectar `preferences` portables en `AppBackupService` y `UnifiedBackupController` (notificar cambios al cambiar tema/idioma/apariencia y aplicar cambios remotos en caliente).
- Conectar eventos de ciclo de vida (`focus`, `online`, visibilidad de documento) y el guardia de edición activa del editor.
- Recargar lista de espacios y página abierta cuando lleguen cambios remotos (incluyendo cambio limpio de espacio si el activo fue eliminado remotamente, CL-8).
- Montar `SyncStatusBadge` y `ConflictNotice` en el shell y comando «Sincronizar ahora» en la paleta de comandos.

#### [MODIFY] [es-MX.ts](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/backup/i18n/es-MX.ts) & [en.ts](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/backup/i18n/en.ts)
Añadir todos los textos nuevos en español de México e inglés (RNF-7).

#### [MODIFY] [themeNotInBackup.test.ts](file:///home/vic/Escritorio/proyectos/personal/v-note/packages/modules/src/backup/ui/themeNotInBackup.test.ts)
Actualizar el test para reflejar D-5 de la Spec 007: `serializeWorkspace` sigue sin incluir tema ni preferencias, mientras `extractPortablePreferences` incluye el tema/preferencias portables y excluye cualquier secreto/token/estado de ventana.

---

## Fases de ejecución sugeridas (ODD incremental)

| Fase | Entregables | Verificación |
|---|---|---|
| **Fase 0** | Guardar `docs/specs/007-v-note-sincronizacion-respaldos/{spec,plan}.md` y actualizar `docs/backup-format.md`. | Revisión documental. |
| **Fase 1** | Dominio puro: `destination.ts` (v4), `tombstones.ts`, `portablePrefs.ts`, `syncMerge.ts`, `snapshotPackage.ts`. | Pruebas unitarias exhaustivas de fusión a 3 vías, conflictos, lápidas, LWW, `formatVersion` superior y archivos corruptos. |
| **Fase 2** | Puertos (`SyncStateStore`, `RollbackStore`) + implementaciones en `platform-tauri` y `platform-web` + soporte `downloadFiles`, `expectedRevision` y `listRevisions`/`downloadRevision` en los 4 destinos. | Pruebas de contrato de destinos y pruebas de `REF_CONFLICT`, `QUOTA_EXCEEDED`, `AUTH`. |
| **Fase 3** | Casos de uso: `syncOnboarding.ts`, `applyRemoteSync.ts`, `rollbackService.ts`, actualización de `AppBackupService` y `UnifiedBackupController` bidireccional. | Pruebas de integración simulando **2 máquinas virtuales** (Equipo A y Equipo B) contra un destino compartido en memoria cubriendo CL-1 a CL-16. |
| **Fase 4** | UI e i18n: `SyncOnboardingDialog`, `SyncStatusBadge`, `ConflictNotice`, `RevisionHistoryDialog`, snapshot manual/rollback en `UnifiedBackupPanel` y cableado en `shell/ui/app/App.tsx`. | Pruebas de componentes (RTL/Vitest) + accesibilidad + i18n `es-MX`/`en`. |
| **Fase 5** | Verificación final: `bun run typecheck`, `bun run test`, `tests/architecture.test.ts` y pruebas E2E de flujos principales. | Todo en verde con evidencia observada. |

---

## Plan de verificación

### Pruebas automatizadas
```bash
bun run typecheck
bun run test
```
Suites clave nuevas/ampliadas:
- `syncMerge.test.ts`: fusión a 3 vías, copia de conflicto, LWW con relojes desfasados, edición vs. borrado, `formatVersion` superior, archivo corrupto, adjunto excedido.
- `tombstones.test.ts`: propagación sin resurrección, compactación determinista a 90 días.
- `portablePrefs.test.ts`: lista blanca portable, rechazo absoluto de tokens/secretos/rutas locales.
- `twoDeviceSync.integration.test.ts`: simulación completa de **Equipo A ↔ Destino compartido ↔ Equipo B** (instalación limpia, equipo con datos locales, edición offline concurrente, borrado de página y espacio, cambio de tema/idioma en caliente, escritura simultánea con `REF_CONFLICT`, rollback y snapshot manual).
- `tests/architecture.test.ts`: verifica cero violaciones de fronteras de módulos y cero imports de React/DOM/Tauri en `domain/` y `application/`.

### Verificación manual
1. **Dos instalaciones con la misma cuenta de Google Drive (o GitHub):**
   - En Equipo A: crear un espacio, 2 páginas con bloques/diagramas, cambiar tema a *Bosque* y sincronizar.
   - En Equipo B (instalación limpia): conectar la misma cuenta → comprobar que aparece el diálogo con resumen remoto → elegir *«Traer datos de mi cuenta»* → verificar que aparecen el espacio, las páginas y el tema *Bosque*.
2. **Sincronización continua:**
   - Editar una página y cambiar un ajuste en Equipo A → esperar el ciclo automático (o pulsar *«Sincronizar ahora»*) en Equipo B → verificar que se refleja sin reiniciar.
3. **Conflicto offline:**
   - Desconectar red en Equipo B, editar la misma página en A y B, reconectar B → verificar que aparece la copia de conflicto con nombre de dispositivo y fecha + aviso visible, sin perder texto.
4. **Restauración y rollback:**
   - Restaurar un commit anterior en GitHub → verificar que se crea rollback local y que *«Revertir última restauración»* devuelve el estado anterior íntegro.
   - Exportar snapshot manual local e importarlo sin desconectar la cuenta de Drive/GitHub.
