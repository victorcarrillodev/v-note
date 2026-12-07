---
feature: windows-consola-y-oauth
status: in-progress
created: 2026-12-07
updated: 2026-12-07
authorized-by: usuario / 2026-12-07 / corregir, commit, push y regenerar instaladores de Windows
delivery: ask-on-risk
test-runner: bun run typecheck && bun run test
---
## Specs
- S1: en Windows la app no debe abrir un cmd junto a la ventana.
- S2: en Windows, conectar Google Drive debe abrir el navegador.

## Tareas
- [x] T-1 (S1) route=inline `windows_subsystem = "windows"` y `CREATE_NO_WINDOW` en los procesos del ejecutor.
- [x] T-2 (S2) route=inline abrir URL con `rundll32 url.dll,FileProtocolHandler` en lugar de `explorer`.

## Evidencia
| Tarea | Comando / comprobación | Resultado observado | Fecha |
|---|---|---|---|
| T-1, T-2 | RED→GREEN `tests/desktop-windows.test.ts`; `bun run typecheck`, `bun run test`, `cargo test --workspace` | typecheck sin errores; 394 archivos / 3966 tests OK; falta probar en un Windows real | 2026-12-07 |
