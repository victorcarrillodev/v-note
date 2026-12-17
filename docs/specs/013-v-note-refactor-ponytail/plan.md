# Plan — Spec 013 Refactor «ponytail»

Sin módulos ni dependencias nuevas. Cada tarea es un commit independiente y verde (`bun run typecheck` y `bun run test`), clasificada en ODD como **Acotado**.

- **Red de seguridad antes de tocar `backup`:** respaldar y restaurar un espacio real con Drive, GitHub y carpeta local, y guardar el manifiesto resultante; tras cada tarea de `backup`, el manifiesto debe salir idéntico byte a byte.
- **Borrado (RF-1..3):** `git rm -r packages/modules/sync`; correr `bunx knip`, revisar a mano cada hallazgo (los puertos y los `index.ts` públicos pueden parecer sin uso) y borrar. Para RF-3, rastrear en `App.tsx` desde dónde se monta `BackupPanel`.
- **Extracción (RF-4..9):** mover sin editar (cortar y pegar, más imports), confirmar en verde y solo entonces simplificar en un commit aparte. Así el diff de lógica queda revisable.
- **Unificación (RF-10..11):** `bunx jscpd packages/modules/src --min-lines 15`; unificar en el módulo dueño.
- **Tipado (RF-12..14):** reemplazar `any` por el tipo que ya da la plataforma o la librería (`unknown` más validación en las fronteras de confianza: respuestas HTTP, archivos importados, IPC de Tauri).

## Riesgos y mitigaciones
1. *`syncMerge` y `applyRemoteSync` pueden perder datos si se rompen:* solo se mueven, no se reescriben; sus pruebas no cambian; manifiesto byte a byte.
2. *`knip` da falsos positivos en puertos, contratos y `testSupport`:* revisión manual; nada se borra sin un `git grep` vacío.
3. *Partir `App.tsx` reordena efectos de React:* conservar el orden de los hooks y probar el primer arranque (`App.test.tsx`) y el E2E de bienvenida.
