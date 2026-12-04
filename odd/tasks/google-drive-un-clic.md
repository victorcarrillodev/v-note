---
feature: google-drive-un-clic
status: in-progress
created: 2026-12-04
updated: 2026-12-04
authorized-by: usuario / 2026-12-04 / client ID de Google incluido por defecto en la app (opción 2: solo "Conectar", sin pedir ID); entregó el Client ID tras la propuesta
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
- S1: quiero que mejoremos el respaldo, quiero que se pueda hacer sin necesidad de el id oauth,sino mas bien con unos clicks en drive

## Tareas
- [x] T-1 (S1) route=inline commit=- Client ID de Google por defecto en `brand.config.json` (público, sin secreto) con `VITE_GOOGLE_CLIENT_ID` y el ID propio del usuario con prioridad; `resolveOAuthClientId("google-drive")` lo devuelve sin config. Risk: ítem 3 (cambia lo que consumen destinationFactory y UnifiedBackupPanel).
- [x] T-2 (S1) route=inline commit=- Comprobar el intercambio de tokens con Google (¿exige `client_secret` en cliente de escritorio?) y, si lo exige, cablear secreto opcional. Risk: ítem 2 (credenciales OAuth).

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-1 | `bun run typecheck` y `bun run test` (incluye `resolveOAuthClientId` en destinationFactory.test.ts) | typecheck sin errores; 387 archivos / 3912 tests OK | 2026-12-04 |
| T-2 | RED→GREEN `destinationFactory.test.ts` (`resolveOAuthClientSecret`); POST real a oauth2.googleapis.com/token con el secreto de `.env.local`; `bun run typecheck` + `bun run test` | RED «not a function» → GREEN; Google responde `invalid_grant: Malformed auth code` (antes `client_secret is missing`); 387 archivos / 3918 tests OK | 2026-12-04 |

## Log
- L1: quiero que mejoremos el respaldo, quiero que se pueda hacer sin necesidad de el id oauth,sino mas bien con unos clicks en drive
- L2: usuario entrega Client ID `281238101722-nflictfk3vjddbl72p6u8gd3f3h0edtq.apps.googleusercontent.com` (cliente de escritorio, scope drive.file).
- L3: comprobación T-2: POST a oauth2.googleapis.com/token con ese client_id sin secreto → `invalid_request: client_secret is missing.` Google exige el secreto aunque sea cliente de escritorio con PKCE. `oauthPkce.ts` ya admite `clientSecret` opcional; falta que el usuario entregue el secreto y decidir dónde vive (AGENTS.md prohíbe credenciales en el repo).
- L4: usuario entrega el client secret por el chat; se guarda solo en `.env.local` (ignorado por git, añadido a `.gitignore`) como `VITE_GOOGLE_CLIENT_SECRET`; solo aplica con el Client ID de la app, no con uno propio.
- L5: hallazgo: Vite cargaba `.env*` desde `apps/desktop`, no desde la raíz, y el secreto no llegaba a la app de escritorio. Corregido con `envDir` (RED→GREEN `apps/desktop/src/viteEnv.test.ts`). `package.yml` inyecta `secrets.GOOGLE_CLIENT_SECRET` y falla si falta. La web no recibe el secreto (no tiene Drive).
