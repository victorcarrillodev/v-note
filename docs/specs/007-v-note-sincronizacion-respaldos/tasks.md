# Tareas 007 — Sincronización entre equipos, respaldos y restauración

> Deriva de `spec.md` y `plan.md` de esta carpeta.
> **Granularidad:** cada tarea es pequeña y de un solo propósito (**10–20 min máx.**), ordenada por dependencias y trazada a sus RF/RNF/CL.
> **Regla estricta de TDD:** **toda tarea de código empieza por el test** (se escribe primero la prueba y se verifica que falla en rojo; luego se escribe la implementación mínima para pasarla a verde; por último se verifica `bun run typecheck` y `bun run test`).
> **Fases cerradas en orden:** no se empieza una fase hasta cerrar la anterior con `bun run typecheck`, `bun run test` y `tests/architecture.test.ts` en verde.
> **Total:** 84 tareas · Fase 0: 4 · Fase 1: 18 · Fase 2: 18 · Fase 3: 20 · Fase 4: 19 · Fase 5: 5
> **Estado:** implementada y verificada automáticamente (83 de 84 tareas hechas; pendiente solo T-083 verificación manual en dos equipos reales). Ver informe-cierre.md.

---

## FASE 0 — Documentación y línea base

*Requiere: aprobación de `spec.md`, `plan.md` y `tasks.md`.*

- [x] **T-001** Guardar `docs/specs/007-v-note-sincronizacion-respaldos/{spec,plan,tasks}.md` en el repositorio — *Cubre:* D-1 a D-9. **Hecho cuando:** los tres archivos existen y coinciden con los borradores aprobados.
- [x] **T-002** Actualizar `docs/backup-format.md` con manifiesto unificado `version: 4` (`maxFormatVersion`, `revision`, `tombstones`, `summary`) y política de `app/preferences.json` — *Cubre:* RF-1.5, RF-4.2, RF-4.3, RF-6.2. **Hecho cuando:** el formato v4 y la compatibilidad con v3 quedan documentados.
- [x] **T-003** Auditar las firmas y consumidores actuales de `BackupDestination`, `AppBackupService`, `UnifiedBackupController` y `WorkspaceManager` — *Cubre:* RNF-8. **Hecho cuando:** verificado que las extensiones no introducen ciclos ni rompen `tests/architecture.test.ts`.
- [x] **T-004** Ejecutar línea base `bun run typecheck` y `bun run test` — *Cubre:* RNF-8. **Hecho cuando:** ambos comandos pasan en verde antes del primer cambio de código.

---

## FASE 1 — Dominio puro de sincronización (`packages/modules/src/backup/domain/`)

### Manifiesto v4 y tipos de error

*Requiere: Fase 0.*

- [x] **T-005** **Test primero:** prueba en `destination.test.ts` que acepta `BackupErrorKind` `"UNSUPPORTED_VERSION"` y `"QUOTA_EXCEEDED"` → **Impl:** añadir ambos valores en `ports/http.ts` — *Cubre:* RF-8.3, RF-8.5. **Hecho cuando:** test y `typecheck` en verde.
- [x] **T-006** **Test primero:** prueba en `destination.test.ts` que lee y valida un `RemoteManifest` `version: 3` (legado) y uno `version: 4` (con `maxFormatVersion`, `revision`, `deviceId`, `deviceName`, `summary`, `tombstones`) → **Impl:** extender tipos en `domain/destination.ts` — *Cubre:* RF-1.5. **Hecho cuando:** test y `typecheck` en verde.
- [x] **T-007** **Test primero:** prueba de `validateRemoteManifest(manifest, supportedVersion)` que falla con `UNSUPPORTED_VERSION` si `maxFormatVersion > supportedVersion` y acepta `<= supportedVersion` o ausente → **Impl:** `validateRemoteManifest` en `domain/destination.ts` — *Cubre:* RF-8.5, CL-11. **Hecho cuando:** test en verde.
- [x] **T-008** **Test primero:** prueba de contrato de tipos para `BackupDestination.downloadFiles`, `expectedRevision` en `applyChanges`, `listRevisions?` y `downloadRevision?` → **Impl:** extender interfaz `BackupDestination` y tipo `RemoteRevision` en `domain/destination.ts` — *Cubre:* RF-1.4, RF-7.3, RF-8.7. **Hecho cuando:** `typecheck` y test en verde.

### Lápidas / Tombstones (`domain/tombstones.ts`)

*Requiere: manifiesto v4.*

- [x] **T-009** **Test primero:** `tombstones.test.ts` prueba `mergeTombstones(local, remote, nowMs)` uniendo sin duplicados, conservando la fecha más reciente y ordenando deterministamente → **Impl:** `mergeTombstones` en `domain/tombstones.ts` — *Cubre:* RF-6.2, RNF-5. **Hecho cuando:** test en verde.
- [x] **T-010** **Test primero:** `tombstones.test.ts` prueba poda determinista de lápidas con más de 90 días y conservación de las vigentes → **Impl:** regla de retención en `mergeTombstones` — *Cubre:* RF-6.5. **Hecho cuando:** test en verde.
- [x] **T-011** **Test primero:** `tombstones.test.ts` prueba `evaluateTombstone(...)`: devuelve `"delete"` si no hubo edición local posterior a base y `"preserve_conflict"` si hubo edición offline → **Impl:** `evaluateTombstone` en `domain/tombstones.ts` — *Cubre:* RF-6.3, RF-6.4, CL-6, CL-7. **Hecho cuando:** test en verde.

### Preferencias portables (`domain/portablePrefs.ts`)

*Requiere: manifiesto v4.*

- [x] **T-012** **Test primero:** `portablePrefs.test.ts` prueba `extractPortablePreferences()` incluyendo solo `theme`, `accent`, `lang`, `font`, `density`, `editorPrefs`, `unsplashEnabled` y rechazando tokens, `backup_unified`, rutas y estado de ventana → **Impl:** lista blanca y extractor en `domain/portablePrefs.ts` — *Cubre:* RF-4.2, RF-4.3, RNF-2. **Hecho cuando:** test en verde.
- [x] **T-013** **Test primero:** `portablePrefs.test.ts` prueba `mergePortablePreferences(local, remote)` (LWW por clave, desempate determinista por `deviceId` con relojes desfasados, lectura de JSON plano legado) → **Impl:** `mergePortablePreferences` y parser en `domain/portablePrefs.ts` — *Cubre:* RF-5.4, CL-4, RNF-5. **Hecho cuando:** test en verde.

### Motor de fusión a tres vías (`domain/syncMerge.ts`)

*Requiere: lápidas y preferencias portables.*

- [x] **T-014** **Test primero:** `syncMerge.test.ts` prueba clasificación básica a 3 vías: sin cambios, solo remoto (aplicar), solo local (subir), mismo SHA-256 en ambos lados (sin conflicto) → **Impl:** esqueleto `computeThreeWayMerge` en `domain/syncMerge.ts` — *Cubre:* RF-5.1, RF-5.5. **Hecho cuando:** test en verde.
- [x] **T-015** **Test primero:** `syncMerge.test.ts` prueba conflicto en página (`workspaces/<ws>/data/<id>.json`): gana `updatedAt` más reciente en `<id>` y se crea copia de conflicto con ID determinista nuevo, mismo padre y título `Título (conflicto - Equipo, fecha)` → **Impl:** resolución de conflictos de página en `syncMerge.ts` — *Cubre:* RF-5.2, CL-3. **Hecho cuando:** test en verde.
- [x] **T-016** **Test primero:** `syncMerge.test.ts` prueba fusión de `databases/<id>.json`: cambios en filas/propiedades distintas se fusionan sin conflicto; colisión en misma fila crea copia de conflicto → **Impl:** fusión de bases de datos en `syncMerge.ts` — *Cubre:* RF-5.3. **Hecho cuando:** test en verde.
- [x] **T-017** **Test primero:** `syncMerge.test.ts` prueba fusión de `app/workspaces.json` y `app/preferences.json` (LWW por metadato, unión de espacios nuevos, fusión de preferencias portables) → **Impl:** fusión de metadatos y preferencias en `syncMerge.ts` — *Cubre:* RF-4.2, RF-5.4. **Hecho cuando:** test en verde.
- [x] **T-018** **Test primero:** `syncMerge.test.ts` prueba lápidas de página y espacio: borrado limpio si no hubo edición local; recuperación como copia/espacio de conflicto si hubo edición offline → **Impl:** integración de lápidas en `syncMerge.ts` — *Cubre:* RF-6.3, RF-6.4, CL-6, CL-7. **Hecho cuando:** test en verde.
- [x] **T-019** **Test primero:** `syncMerge.test.ts` prueba archivo remoto corrupto/JSON truncado (se omite con entrada en `warnings`, el resto se fusiona sin error) y `maxFormatVersion` superior (devuelve error `UNSUPPORTED_VERSION`) → **Impl:** manejo tolerante y validación de versión en `syncMerge.ts` — *Cubre:* RF-8.4, RF-8.5, CL-11, CL-12. **Hecho cuando:** test en verde.

### Paquete de respaldo manual (`domain/snapshotPackage.ts`) y ajuste de test previo

*Requiere: manifiesto v4.*

- [x] **T-020** **Test primero:** `snapshotPackage.test.ts` prueba ida y vuelta `encodeSnapshotPackage` / `decodeSnapshotPackage` y rechazo ante checksum SHA-256 inválido o `formatVersion` superior → **Impl:** `domain/snapshotPackage.ts` — *Cubre:* RF-7.5, RF-7.6. **Hecho cuando:** test en verde.
- [x] **T-021** **Test primero:** actualizar `backup/ui/themeNotInBackup.test.ts` para comprobar que `serializeWorkspace` sigue sin tema ni preferencias mientras `extractPortablePreferences` sí incluye preferencias portables y nunca secretos → **Impl:** ajustar aserciones del test conforme a D-5 — *Cubre:* D-5, RF-4.2, RF-4.3. **Hecho cuando:** test en verde.
- [x] **T-022** Cierre de Fase 1: `bun run typecheck` y `bun run test` (incluyendo `tests/architecture.test.ts`) — *Cubre:* RNF-8. **Hecho cuando:** todo en verde.

---

## FASE 2 — Puertos de plataforma y adaptadores de destino

### Puertos locales y adaptadores (`platform-tauri` y `platform-web`)

*Requiere: Fase 1.*

- [x] **T-023** **Test primero:** suite de contrato `syncStateStore.contract.ts` (guardar, cargar, actualizar `baseManifest`, limpiar estado de destino conservando `deviceId`/`deviceName`) → **Impl:** puerto `ports/syncStatePort.ts` y `MemorySyncStateStore` en `testSupport/` — *Cubre:* RF-1.3, RF-5.1. **Hecho cuando:** contrato en verde sobre memoria.
- [x] **T-024** **Test primero:** suite de contrato `rollbackStore.contract.ts` (guardar snapshot, leer `latest()`, cargar por `id`, podar con `prune(keepLast)`) → **Impl:** puerto `ports/rollbackPort.ts` y `MemoryRollbackStore` en `testSupport/` — *Cubre:* RF-7.2. **Hecho cuando:** contrato en verde sobre memoria.
- [x] **T-025** **Test primero:** `tauriSyncStateStore.test.ts` ejecutando el contrato sobre fs simulado de Tauri (incluyendo escritura atómica temp + rename) → **Impl:** `packages/platform-tauri/src/backup/tauriSyncStateStore.ts` — *Cubre:* RNF-3, RNF-8. **Hecho cuando:** contrato en verde.
- [x] **T-026** **Test primero:** `tauriRollbackStore.test.ts` ejecutando el contrato sobre fs simulado de Tauri → **Impl:** `packages/platform-tauri/src/backup/tauriRollbackStore.ts` — *Cubre:* RF-7.2, RNF-8. **Hecho cuando:** contrato en verde.
- [x] **T-027** **Test primero:** `webSyncStateStore.test.ts` ejecutando el contrato (y degradación segura si el almacenamiento está bloqueado) → **Impl:** `packages/platform-web/src/backup/webSyncStateStore.ts` — *Cubre:* RNF-8. **Hecho cuando:** contrato en verde.
- [x] **T-028** **Test primero:** `webRollbackStore.test.ts` ejecutando el contrato en entorno web → **Impl:** `packages/platform-web/src/backup/webRollbackStore.ts` — *Cubre:* RF-7.2, RNF-8. **Hecho cuando:** contrato en verde.

### Adaptadores de destino (`packages/modules/src/backup/application/destinations/`)

*Requiere: Fase 1.*

- [x] **T-029** **Test primero:** `githubDestination.test.ts` prueba `downloadFiles(paths)` descargando solo los blobs solicitados del árbol HEAD → **Impl:** `downloadFiles` en `githubDestination.ts` — *Cubre:* RF-1.4, RNF-4. **Hecho cuando:** test en verde.
- [x] **T-030** **Test primero:** `githubDestination.test.ts` prueba `expectedRevision` distinto al HEAD (devuelve `REF_CONFLICT`) y mapeo de cuota/tamaño (`TOO_LARGE`, `QUOTA_EXCEEDED`) → **Impl:** validación de `expectedRevision` y mapeo de errores en `githubDestination.ts` y `githubClient.ts` — *Cubre:* RF-8.3, RF-8.6, RF-8.7, CL-9. **Hecho cuando:** test en verde.
- [x] **T-031** **Test primero:** `githubDestination.test.ts` prueba `listRevisions()` (commits recientes) y `downloadRevision(sha)` (árbol exacto de un commit pasado) → **Impl:** `listCommits` en `githubClient.ts` + `listRevisions`/`downloadRevision` en `githubDestination.ts` — *Cubre:* RF-7.3, CL-14. **Hecho cuando:** test en verde.
- [x] **T-032** **Test primero:** `googleDriveDestination.test.ts` prueba `downloadFiles(paths)` descargando solo los `remoteId` solicitados → **Impl:** `downloadFiles` en `googleDriveDestination.ts` — *Cubre:* RF-1.4, RNF-4. **Hecho cuando:** test en verde.
- [x] **T-033** **Test primero:** `googleDriveDestination.test.ts` prueba `expectedRevision` desactualizado (`REF_CONFLICT`) y `403 storageQuotaExceeded` (`QUOTA_EXCEEDED`) → **Impl:** chequeo de revisión previo a parchear manifiesto y mapeo de cuota en `googleDriveDestination.ts` — *Cubre:* RF-8.3, RF-8.7. **Hecho cuando:** test en verde.
- [x] **T-034** **Test primero:** `googleDriveDestination.test.ts` prueba `listRevisions()` y `downloadRevision(revId)` con degradación segura si una revisión fue purgada → **Impl:** soporte de revisiones en `googleDriveDestination.ts` — *Cubre:* RF-7.3. **Hecho cuando:** test en verde.
- [x] **T-035** **Test primero:** `dropboxDestination.test.ts` prueba `downloadFiles(paths)` descargando solo las rutas pedidas → **Impl:** `downloadFiles` en `dropboxDestination.ts` — *Cubre:* RF-1.4, RNF-4. **Hecho cuando:** test en verde.
- [x] **T-036** **Test primero:** `dropboxDestination.test.ts` prueba *optimistic locking* vía `rev` (`REF_CONFLICT`) y mapeo de `insufficient_space` (`QUOTA_EXCEEDED`) → **Impl:** modo `update` con `rev` y mapeo de error en `dropboxDestination.ts` — *Cubre:* RF-8.3, RF-8.7. **Hecho cuando:** test en verde.
- [x] **T-037** **Test primero:** `localFolderDestination.test.ts` prueba `downloadFiles(paths)` y `expectedRevision` desactualizado (`REF_CONFLICT`) → **Impl:** `downloadFiles` y chequeo de revisión en `localFolderDestination.ts` — *Cubre:* RF-1.4, RF-8.7. **Hecho cuando:** test en verde.

### Soporte en `WorkspaceManager`

*Requiere: Fase 1.*

- [x] **T-038** **Test primero:** `workspaceManager.test.ts` prueba creación de espacio conservando un `id` específico (`create({ name, id })`) y rechazo de ID duplicado → **Impl:** parámetro opcional `id` en `WorkspaceManager` — *Cubre:* RF-1.1, RF-3.3. **Hecho cuando:** test en verde.
- [x] **T-039** **Test primero:** `workspaceManager.test.ts` prueba que eliminar definitivamente un espacio emite notificación/registro de borrado con `workspaceId` y fecha → **Impl:** gancho/evento de eliminación definitiva en `WorkspaceManager` — *Cubre:* RF-6.2. **Hecho cuando:** test en verde.
- [x] **T-040** Cierre de Fase 2: `bun run typecheck` y `bun run test` — *Cubre:* RNF-8. **Hecho cuando:** todo en verde.

---

## FASE 3 — Casos de uso y motor bidireccional (`packages/modules/src/backup/application/`)

### Rollback y aplicación remota atómica

*Requiere: Fase 2.*

- [x] **T-041** **Test primero:** `rollbackService.test.ts` prueba `createSafetyRollback()` guardando el snapshot local actual y `restoreLatestRollback()` validando integridad antes de escribir → **Impl:** `application/rollbackService.ts` — *Cubre:* RF-7.2, RF-7.6. **Hecho cuando:** test en verde.
- [x] **T-042** **Test primero:** `applyRemoteSync.test.ts` prueba creación de espacios nuevos por ID exacto y actualización de metadatos de espacios existentes sin crear duplicados `(restaurado)` → **Impl:** aplicación de espacios en `application/applyRemoteSync.ts` — *Cubre:* RF-3.3, RNF-3. **Hecho cuando:** test en verde.
- [x] **T-043** **Test primero:** `applyRemoteSync.test.ts` prueba aplicación atómica en SQLite de páginas, bloques, bases de datos, etiquetas, tareas, notas de adjuntos y assets descargados → **Impl:** aplicación transaccional de entidades en `applyRemoteSync.ts` — *Cubre:* RF-3.3, RF-4.1, RNF-3, CL-10. **Hecho cuando:** test en verde.
- [x] **T-044** **Test primero:** `applyRemoteSync.test.ts` prueba aplicación de lápidas de páginas y espacios (devolviendo `activeWorkspaceDeleted: true` si el espacio abierto fue eliminado) → **Impl:** aplicación de borrados por lápida en `applyRemoteSync.ts` — *Cubre:* RF-6.3, CL-8. **Hecho cuando:** test en verde.
- [x] **T-045** **Test primero:** `applyRemoteSync.test.ts` prueba `ActiveEditorGuard`: si la página remota coincide con la página en edición activa, difiere la aplicación y resuelve al guardar/cerrar (limpio o con copia de conflicto) → **Impl:** guardia de edición activa en `applyRemoteSync.ts` — *Cubre:* RF-3.4, CL-5. **Hecho cuando:** test en verde.
- [x] **T-046** **Test primero:** `applyRemoteSync.test.ts` prueba aplicación de preferencias portables fusionadas disparando el callback `onPreferencesApplied` sin tocar claves locales → **Impl:** aplicación de preferencias en `applyRemoteSync.ts` — *Cubre:* RF-4.2, RF-4.4, CL-16. **Hecho cuando:** test en verde.

### Incorporación inicial (`syncOnboarding.ts`)

*Requiere: T-041 a T-046.*

- [x] **T-047** **Test primero:** `syncOnboarding.test.ts` prueba `inspectDestination(dest)` devolviendo `"empty"`, `"has_data"` (con resumen: espacios, páginas, fecha) o `"unsupported_version"`, y verifica **0 escrituras** en el destino → **Impl:** `inspectDestination` en `application/syncOnboarding.ts` — *Cubre:* RF-2.1, RF-2.2, RF-2.5, RF-8.5. **Hecho cuando:** test en verde.
- [x] **T-048** **Test primero:** `syncOnboarding.test.ts` prueba estrategia `"pull_replace"`: crea rollback automático, reemplaza espacios/preferencias locales y fija `baseManifest` → **Impl:** rama `"pull_replace"` en `resolveInitialSync` — *Cubre:* RF-2.3, RF-2.4, RF-7.2, CL-1. **Hecho cuando:** test en verde.
- [x] **T-049** **Test primero:** `syncOnboarding.test.ts` prueba estrategias `"merge"` (fusión sin pérdida con `base = null` y subida), `"push_overwrite"` (sobrescribe remoto) y `"start_fresh"` (pausa sin tocar ni local ni remoto) → **Impl:** ramas restantes en `resolveInitialSync` — *Cubre:* RF-2.4, RF-2.6, CL-2. **Hecho cuando:** test en verde.

### `AppBackupService` v4 y `UnifiedBackupController` bidireccional

*Requiere: T-041 a T-049.*

- [x] **T-050** **Test primero:** `appBackupService.test.ts` prueba construcción de manifiesto v4 (`maxFormatVersion`, `revision`, `deviceId`, `deviceName`, `summary`, `tombstones`, `app/preferences.json` portable) y omisión con aviso de adjuntos que superen `maxAssetBytes` → **Impl:** actualizar `appBackupService.ts` — *Cubre:* RF-1.5, RF-4.2, RF-8.6, CL-13. **Hecho cuando:** test en verde.
- [x] **T-051** **Test primero:** `unifiedBackupController.test.ts` prueba ciclo bidireccional completo (`readManifest` → `downloadFiles` → `computeThreeWayMerge` → `applyRemoteSync` → `applyChanges`) con mutex *single-flight* → **Impl:** `runBidirectionalSync()` en `unifiedBackupController.ts` — *Cubre:* RF-3.1, RF-3.5. **Hecho cuando:** test en verde.
- [x] **T-052** **Test primero:** `unifiedBackupController.test.ts` prueba reintento automático ante `REF_CONFLICT` (hasta 3 intentos releyendo y fusionando sin pisar al otro equipo) → **Impl:** bucle de *optimistic locking* en `unifiedBackupController.ts` — *Cubre:* RF-8.7, CL-9. **Hecho cuando:** test en verde.
- [x] **T-053** **Test primero:** `unifiedBackupController.test.ts` prueba disparadores `onAppStart`, `onWindowFocus` (con enfriamiento de 30 s), `notifyChange` / `notifyPreferencesChange` (*debounce*) y sondeo periódico ligero (solo `readManifest`) con `FakeClock` → **Impl:** planificador de eventos y sondeo en `unifiedBackupController.ts` — *Cubre:* RF-3.1, RF-3.2, RNF-4. **Hecho cuando:** test en verde.
- [x] **T-054** **Test primero:** `unifiedBackupController.test.ts` prueba transiciones de error: `OFFLINE`/`RATE_LIMIT`/`SERVER` → `offline_pending` con *backoff* exponencial y `Retry-After`; `AUTH` → `paused_auth`; `QUOTA_EXCEEDED` → `paused_quota`; `UNSUPPORTED_VERSION` → `paused_version` sin sobrescribir remoto → **Impl:** máquina de estados de error en `unifiedBackupController.ts` — *Cubre:* RF-3.6, RF-8.1 a RF-8.5, CL-11. **Hecho cuando:** test en verde.
- [x] **T-055** **Test primero:** `revisionAndSnapshot.test.ts` prueba `listRemoteRevisions()`, `restoreFromRevision()` (crea rollback + opción propagar al remoto o pausar sync) → **Impl:** casos de uso de historial en `application/restoreFlows.ts` o `application/revisionRestore.ts` — *Cubre:* RF-7.3, RF-7.4, CL-14. **Hecho cuando:** test en verde.
- [x] **T-056** **Test primero:** `revisionAndSnapshot.test.ts` prueba `exportManualSnapshot()` e `importManualSnapshot()` creando rollback previo y sin alterar ni desconectar la cuenta activa → **Impl:** casos de uso de snapshot manual — *Cubre:* RF-7.5, RF-7.6, CL-15. **Hecho cuando:** test en verde.

### Suite de integración multi-equipo (`twoDeviceSync.integration.test.ts`)

*Requiere: T-050 a T-056.*

- [x] **T-057** **Test primero (integración):** Equipo A sube espacios, páginas, bases, etiquetas, tareas y tema *Bosque*; Equipo B limpio conecta, recibe resumen y trae todo; cambios posteriores en A llegan a B (incluyendo cambio de idioma/tema) — *Cubre:* CL-1, CL-2, CL-16. **Hecho cuando:** suite en verde.
- [x] **T-058** **Test primero (integración):** Equipo A y Equipo B editan misma página offline (con relojes desfasados), reconectan → copia de conflicto visible sin pérdida; edición activa protegida; subida simultánea con `REF_CONFLICT` resuelta sin pisar — *Cubre:* CL-3, CL-4, CL-5, CL-9. **Hecho cuando:** suite en verde.
- [x] **T-059** **Test primero (integración):** lápidas sin resurrección tras desconexión prolongada, edición offline vs. borrado (gana conservación), borrado del espacio activo, `formatVersion` superior, archivo corrupto, rollback y snapshot manual — *Cubre:* CL-6, CL-7, CL-8, CL-11, CL-12, CL-14, CL-15. **Hecho cuando:** suite en verde.
- [x] **T-060** Cierre de Fase 3: `bun run typecheck` y `bun run test` — *Cubre:* RNF-8. **Hecho cuando:** todo en verde.

---

## FASE 4 — Interfaz de usuario, i18n y cableado en Shell

### Diccionarios i18n (`packages/modules/src/backup/i18n/`)

*Requiere: Fase 3.*

- [x] **T-061** **Test primero:** prueba de paridad de claves en `es-MX.ts` y `en.ts` para todos los textos nuevos (incorporación, estados, conflictos, historial, rollback, snapshot, errores) → **Impl:** añadir claves en `es-MX.ts` y `en.ts` — *Cubre:* RNF-7. **Hecho cuando:** test en verde.

### Componentes UI de sincronización (`packages/modules/src/backup/ui/`)

*Requiere: T-061.*

- [x] **T-062** **Test primero:** `SyncOnboardingDialog.test.tsx` prueba equipo vacío (acción principal «Traer datos de mi cuenta» + secundaria «Empezar desde cero») y accesibilidad por teclado/ARIA → **Impl:** modo equipo vacío en `SyncOnboardingDialog.tsx` — *Cubre:* RF-2.2, RF-2.3, RNF-6. **Hecho cuando:** test en verde.
- [x] **T-063** **Test primero:** `SyncOnboardingDialog.test.tsx` prueba equipo con datos locales (3 opciones, confirmación doble al elegir «Subir lo local», cancelación sin efectos) → **Impl:** modo datos locales y confirmación doble en `SyncOnboardingDialog.tsx` — *Cubre:* RF-2.4, RF-2.6, RNF-6. **Hecho cuando:** test en verde.
- [x] **T-064** **Test primero:** `SyncStatusBadge.test.tsx` prueba todos los estados (`disconnected`, `ok`, `syncing`, `offline_pending`, `conflict`, `paused_auth`, `paused_quota`, `paused_version`, `error`) verificando icono + texto (nunca solo color) y acción directa → **Impl:** `SyncStatusBadge.tsx` — *Cubre:* RF-3.6, RNF-6. **Hecho cuando:** test en verde.
- [x] **T-065** **Test primero:** `ConflictNotice.test.tsx` prueba listado de copias de conflicto, clic para abrir página original/copia y acción de descartar → **Impl:** `ConflictNotice.tsx` — *Cubre:* RF-5.2, RNF-6. **Hecho cuando:** test en verde.
- [x] **T-066** **Test primero:** `RevisionHistoryDialog.test.tsx` prueba listado de revisiones, confirmación explícita, aviso de rollback y selección entre propagar o pausar sync → **Impl:** `RevisionHistoryDialog.tsx` — *Cubre:* RF-7.3, RF-7.4, RNF-6. **Hecho cuando:** test en verde.

### Integración incremental en `UnifiedBackupPanel.tsx`

*Requiere: T-062 a T-066.*

- [x] **T-067** **Test primero:** `UnifiedBackupPanel.test.tsx` prueba campo editable de «Nombre de este equipo» guardado en `SyncStateStore` → **Impl:** sección de nombre de dispositivo en `UnifiedBackupPanel.tsx` — *Cubre:* RF-1.3. **Hecho cuando:** test en verde.
- [x] **T-068** **Test primero:** `UnifiedBackupPanel.test.tsx` prueba que al conectar Drive/GitHub/Dropbox/carpeta se ejecuta `inspectDestination` y abre `SyncOnboardingDialog` cuando hay datos remotos → **Impl:** flujo de conexión con inspección previa en `UnifiedBackupPanel.tsx` — *Cubre:* RF-2.1, RF-2.2. **Hecho cuando:** test en verde.
- [x] **T-069** **Test primero:** `UnifiedBackupPanel.test.tsx` prueba botón «Historial de versiones» (visible solo cuando el destino soporta `listRevisions`) abriendo `RevisionHistoryDialog` → **Impl:** botón y diálogo de historial en `UnifiedBackupPanel.tsx` — *Cubre:* RF-7.3. **Hecho cuando:** test en verde.
- [x] **T-070** **Test primero:** `UnifiedBackupPanel.test.tsx` prueba sección de «Respaldo manual (Exportar / Importar paquete)» y botón «Revertir última restauración (rollback)» cuando existe un punto de seguridad → **Impl:** controles de snapshot manual y rollback en `UnifiedBackupPanel.tsx` — *Cubre:* RF-7.2, RF-7.5. **Hecho cuando:** test en verde.

### Cableado en Shell y aplicaciones (`shell/ui/app/`, `apps/*`)

*Requiere: T-067 a T-070.*

- [x] **T-071** **Test primero:** `services.test.tsx` prueba inyección de `syncState` y `rollback` en `UnifiedBackupRuntime` → **Impl:** extender `services.tsx` e inyectar implementaciones de `platform-tauri` en `apps/desktop` y `platform-web` en `apps/web` — *Cubre:* RNF-8. **Hecho cuando:** `typecheck` y test en verde.
- [x] **T-072** **Test primero:** `AppUnifiedBackup.test.tsx` prueba que cambiar tema/idioma/apariencia notifica al controlador y que un cambio remoto de preferencias se aplica en caliente (incluyendo evento `storage` para ventanas secundarias) → **Impl:** cableado de preferencias portables en `App.tsx` — *Cubre:* RF-4.2, RF-4.4, CL-16. **Hecho cuando:** test en verde.
- [x] **T-073** **Test primero:** `AppUnifiedBackup.test.tsx` prueba disparo automático en arranque, `window.focus` y evento `online`, y respeto al guardia de edición activa del editor → **Impl:** ciclo de vida de sincronización y guardia de editor en `App.tsx` — *Cubre:* RF-3.1, RF-3.4, CL-5. **Hecho cuando:** test en verde.
- [x] **T-074** **Test primero:** `AppUnifiedBackup.test.tsx` prueba refresco en vivo del árbol de espacios/páginas tras sync remoto y cambio limpio de espacio si el espacio activo fue borrado remotamente → **Impl:** suscripción de recarga en `App.tsx` — *Cubre:* RF-3.3, CL-8. **Hecho cuando:** test en verde.
- [x] **T-075** **Test primero:** `AppUnifiedBackup.test.tsx` prueba renderizado de `SyncStatusBadge` y `ConflictNotice` en el shell → **Impl:** montar ambos componentes en `App.tsx` — *Cubre:* RF-3.6, RF-5.2. **Hecho cuando:** test en verde.
- [x] **T-076** **Test primero:** `AppPalette.test.tsx` prueba existencia y ejecución del comando «Sincronizar ahora» en la paleta de comandos → **Impl:** registrar comando en la paleta del shell — *Cubre:* RF-3.2. **Hecho cuando:** test en verde.
- [x] **T-077** **Test primero:** `a11yQuality.test.tsx` prueba contrastes, foco por teclado y etiquetas ARIA en `SyncOnboardingDialog`, `SyncStatusBadge` y `ConflictNotice` → **Impl:** ajustes de accesibilidad si algún control falla — *Cubre:* RNF-6. **Hecho cuando:** test en verde.
- [x] **T-078** Verificar exportación pública en `packages/modules/src/backup/index.ts` y `packages/modules/src/backup/ui/index.ts` sin exponer internos — *Cubre:* RNF-8. **Hecho cuando:** `tests/architecture.test.ts` pasa sin advertencias.
- [x] **T-079** Cierre de Fase 4: `bun run typecheck` y `bun run test` — *Cubre:* RNF-6, RNF-7, RNF-8. **Hecho cuando:** todo en verde.

---

## FASE 5 — Verificación integral y cierre

*Requiere: Fase 4.*

- [x] **T-080** **Test primero (E2E):** añadir prueba Playwright de conexión inicial con datos remotos previos y elección de «Traer datos de mi cuenta» → **Impl:** ajustar hooks/selectores de prueba si falta alguno — *Cubre:* RF-2.2, RF-2.3, CL-1. **Hecho cuando:** `bun run test:e2e` pasa.
- [x] **T-081** **Test primero (E2E):** añadir prueba Playwright de sincronización bidireccional con cambio de preferencias portables y aviso de copia de conflicto → **Impl:** asegurar estabilidad del flujo E2E — *Cubre:* RF-3.3, RF-4.4, RF-5.2. **Hecho cuando:** `bun run test:e2e` pasa.
- [x] **T-082** Ejecutar verificación completa: `bun run typecheck`, `bun run test` y `bun run test:e2e` — *Cubre:* Criterios de finalización 1–7. **Hecho cuando:** cero errores y cero pruebas omitidas de la Spec 007.
- [ ] **T-083** Ejecutar checklist de verificación manual con dos instalaciones reales (conexión inicial, sync continuo, conflicto offline, restauración con rollback y snapshot manual) — *Cubre:* Plan de verificación manual. **Hecho cuando:** resultados anotados.
- [x] **T-084** Redactar `docs/specs/007-v-note-sincronizacion-respaldos/informe-cierre.md` y actualizar estado de `spec.md` y `tasks.md` — *Cubre:* ODD cierre con evidencia observada. **Hecho cuando:** informe escrito con comandos y resultados reales.
