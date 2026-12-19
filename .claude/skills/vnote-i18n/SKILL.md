---
name: vnote-i18n
description: Úsala SIEMPRE que agregues, cambies o borres un texto visible para la persona (etiquetas, botones, mensajes, errores, títulos) o crees la carpeta `i18n/` de un módulo. Explica dónde van las claves, cómo se registran en `shell/i18n` y qué pruebas exigen la paridad es-MX/en.
---

# vnote-i18n: textos en es-MX y en

Español de México es el idioma por defecto y el de respaldo (`DEFAULT_LANGUAGE = "es-MX"` en `packages/modules/src/shell/i18n/index.ts`). Ningún texto visible se escribe a mano en un componente.

## 1. Claves del módulo
- Crea `packages/modules/src/<modulo>/i18n/es-MX.ts` y `en.ts` con un objeto anidado bajo el nombre del módulo:
  ```ts
  export const weblinksEsMX = { weblinks: { open: "Abrir liga", … } };   // en.ts: weblinksEn
  ```
- Usa claves en inglés y en camelCase, agrupadas por pantalla o tema (`charts.types.bar`). Escribe los valores en español de México o en inglés, sin dejar ninguno vacío, sin códigos técnicos y sin `undefined`.
- Interpola con `{{var}}`: `t("x.count", { count })`.
- Exporta los dos objetos desde el `index.ts` del módulo: `export * from "./i18n/es-MX"; export * from "./i18n/en";`.
- En la UI: `const { t } = useTranslation();` (`react-i18next`).

## 2. Registro en `shell/i18n`
- Importa el objeto y espárcelo en `packages/modules/src/shell/i18n/es-MX.ts` (`...weblinksEsMX`) y en `en.ts` (`...weblinksEn`), desde `@vnote/modules/<modulo>`.
- `createI18n` (en `shell/i18n/index.ts`) arma `resources` con esos dos árboles. Si falta una clave en inglés, se muestra en español.

## 3. Textos fuera de React (`domain`/`application`)
- `domain` y `application` no pueden usar `react-i18next`. Sus mensajes se escriben en español y se traducen con `coreText()` de `@vnote/shared/i18n`, agregando el par `[es, en]` a `packages/shared/src/i18n/coreMessages.en.ts` (los `${…}` pasan a `{0}`, `{1}`…).

## 4. Pruebas
- **Por módulo:** `packages/modules/src/<modulo>/i18n/i18n.test.ts`, copiado de `charts/i18n/i18n.test.ts` o `weblinks/i18n/i18n.test.ts`:
  - `findMissingKeys(xEsMX, xEn)` (de `../../shell/i18n/keys`) debe dar `{ missingInB: [], missingInA: [] }`;
  - ningún valor está vacío;
  - `resources["es-MX"].translation` y `resources.en.translation` incluyen los textos (`toMatchObject`), para comprobar que el shell los registra.
- **Globales** (en `shell/i18n/`): `i18n.test.tsx` (paridad de todo el árbol, sin claves técnicas, respaldo a español) y `englishReview.test.ts` (sin palabras en español en inglés).
- El hook PostToolUse corre `shell/i18n/i18n.test.tsx` cada vez que editas un archivo bajo `i18n/`.

## Antes de cerrar
`bun run typecheck` y `bun run test`.
