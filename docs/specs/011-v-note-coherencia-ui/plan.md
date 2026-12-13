# Plan — Spec 011 Coherencia UI

Sin módulo nuevo: todo vive en `packages/shared/src/design` (sistema), `.claude/skills/vnote-ui` (guía operativa), `tests/` y `apps/web` (catálogo).

- **Skill `vnote-ui`**: `SKILL.md` corto + `references/componentes.md` generado por un script (`design/build-skill.ts`, mismo patrón que `build-guide.ts`) a partir de `index.ts` y de las firmas de cada componente, para que el mapa «necesito → uso» no caduque. Una prueba falla si el archivo generado difiere del commit.
- **Escáner**: `looseValues.ts` hoy cuenta ocurrencias por archivo contra `looseValues.baseline.json`. Se añaden reglas con el mismo contrato (conteo por archivo, línea base decreciente); las reglas viven en `design/coherence.ts` (una función por regla, con fixtures en `coherence.test.ts`), los archivos en `coherenceFiles.ts` y las líneas base en `coherence.baseline.json` / `cssAllowlist.json`.
- **Variables no definidas**: leer `tokens.css`, juntar `--x:` definidas, y comparar con todo `var(--x)` de `.tsx/.css`.
- **CSS permitido**: lista en `design/cssAllowlist.json` (solo puede encogerse salvo aprobación documentada en la guía, sección «Excepciones»).
- **Catálogo**: `shell/ui/catalog/Catalog` pasa a leer un registro `design/catalog.ts` (nombre → ejemplo con estados); la prueba de cobertura compara con los exports de `index.ts`.
- **Capturas**: reutilizar `tests-e2e/componentShots.e2e.test.ts`; guardar referencias en `tests-e2e/__shots__/` (claro/oscuro, 900/1280); tolerancia por píxeles definida en el plan de T-011.
- **Hook opcional**: `.claude/settings.json` `PostToolUse` → `bun run design:check <archivo>` (script que llama al escáner con un solo archivo).
- **Riesgos**: (1) el `baseline` inicial será grande; se genera automáticamente y se reduce por oleadas. (2) Falsos positivos de «input crudo» en componentes de edición dentro de bloques; se resuelven con una excepción escrita en la guía, no con un `ignore` silencioso. (3) Capturas frágiles por fuentes: fijar fuentes incluidas y reducir animaciones.
