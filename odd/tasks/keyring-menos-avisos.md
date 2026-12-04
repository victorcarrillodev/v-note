---
feature: keyring-menos-avisos
status: in-progress
created: 2026-12-03
updated: 2026-12-03
authorized-by: usuario / 2026-12-03 / implementar reducir avisos de llavero y configuración extra, paso por paso con verificación primero por tests; recomendación A+B+E (sin Paso 5 consolidación, sin Paso 6 Linux keyutils, sin Paso 8 enmienda constitucional)
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
- S1: me parece bien, hazlo paso por paso con verificaciones primero por tests

## Tareas
- [x] T-1 (S1) route=inline commit=- Paso 1: `TauriKeychain` adaptador con caché write-through en memoria por account + invalidación + no escritura si valor idéntico; contrato `Keychain` intacto; pruebas RED→GREEN `tauriKeychain.test.ts`. Risk: ítem 2 (secretos/llavero) e ítem 3 (contrato `Keychain`).
- [x] T-2 (S1) route=inline commit=- Paso 2: `OAuthTokenStore.isConnected` try/catch→false; sin `keychain.set` si no hay `refreshToken` nuevo (ya); no romper `getAccessToken`/`clear`; pruebas RED→GREEN `oauthPkce.test.ts`. Risk: ítem 2 e ítem 3.
- [x] T-3 (S1) route=inline commit=- Paso 3: `UnifiedBackupPanel` leer keychain una vez, no `keychain.get` disperso para `github:backup`, `.catch`, efecto no dependiente de `cfg` completo, reutilizar `OAuthTokenStore`, estado connected actualizado; pruebas RED→GREEN `UnifiedBackupPanel.test.tsx`. Risk: ítem 3 (contrato `UnifiedBackupPanel`).
- [x] T-4 (S1) route=inline commit=- Paso 4: `App`/`UnifiedBackupController` no recrear `unified` por cualquier preferences; `configuredDestination` estable; `destinationChanged` solo al cambiar destino/credenciales; no re-leer keyring si no cambia; pruebas RED→GREEN `unifiedBackupController.test.ts` + App. Risk: ítem 3 + ítem 4 (recreación/concurrencia).
- [x] T-5 (S1) route=inline commit=- Paso 7: verificar `resolveOAuthClientId` + `oauthDefaults` (`VITE_*_CLIENT_ID`); no secretos; prueba; no añadir flags nuevos. Risk: none.

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-1 | `bun x vitest run packages/adapters-tauri/src/tauriKeychain.test.ts` | 10/10 verde (RED→GREEN) | 2026-12-03 |
| T-2 | `bun x vitest run packages/core/src/backup/oauthPkce.test.ts` | 13/13 verde (re-verificado, sin RED original registrado) | 2026-12-04 |
| T-3 | RED: `bunx vitest run UnifiedBackupPanel.test.tsx` (lecturas de llavero 6 vs 2 esperadas); GREEN tras el cambio; luego `bun run typecheck` + `bun run test` | RED por la razón correcta; GREEN 11/11; typecheck limpio, 387 archivos / 3913 tests OK | 2026-12-04 |
| T-4 | RED→GREEN `UnifiedBackupPanel.test.tsx` (destinationChanged no se llama al activar continuo; sí al cambiar destino); `bun run typecheck` + `bun run test` | RED «called 1 times» → GREEN 12/12; 387 archivos / 3914 tests OK. `unified` no se recrea: sus deps (servicios, `configuredDestination`) son estables; el reinicio venía de `commit` | 2026-12-04 |
| T-5 | `destinationFactory.test.ts` (`resolveOAuthClientId`: Drive por defecto, propio con prioridad, Dropbox/GitHub vacíos); lectura de `brand.ts` | pasa; `oauthDefaults` solo usa `VITE_*_CLIENT_ID` y `brand.config.json` (IDs públicos, sin secretos) | 2026-12-04 |
| T-4 (corrección) | RED→GREEN `UnifiedBackupPanel.test.tsx`: cambiar el token de GitHub con el mismo repo debe llamar `destinationChanged` | RED «not called» → GREEN 13/13; el filtro de T-4 dejaba sin invalidar el destino al guardar/borrar credenciales (5 puntos corregidos) | 2026-12-04 |

## Log
- L1: me parece bien, hazlo paso por paso con verificaciones primero por tests
- L2: modo build autorizado; clasificación Seguimiento; alcance recomendado A+B+E (Pasos 1-4+7); sin commit; riesgo alto ítems 2 y 3.
