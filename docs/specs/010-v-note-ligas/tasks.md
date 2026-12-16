# Tareas — Spec 010 Ligas

- [x] **T-001** Dominio: `LinkForm`, `LinkRef`, `isPublicHttps`, `embedFor` con pruebas (RF-6, RF-11)
- [x] **T-002** Dominio: `parseMetadata` (og/twitter/title, tope de tamaño, texto plano) con pruebas (RF-8)
- [x] **T-003** Puerto `LinkMetadataFetcher` + `resolvePreview` con ajuste apagado/encendido y fallo → manual (RF-5, RF-4)
- [x] **T-004** Adaptador Tauri (HTTP nativo, límites, redirecciones, anti-SSRF) + prueba Rust (RF-6)
- [x] **T-005** Web sin adaptador: no puede leer otros sitios (CORS); `resolvePreview(…, null)` deja la tarjeta en modo manual. El cableado del fetcher de escritorio en `apps/desktop` entra con T-007
- [x] **T-006** Ajuste «Obtener vista previa de ligas» (apagado por defecto) con i18n (RF-5)
- [x] **T-007** Bloque tarjeta con imagen/título/descripción editables + migración del `linkCard` actual (RF-2, RF-4)
- [x] **T-008** Inline «mención de liga» con título renombrable (al cerrar el popover o pulsar Enter) (RF-2)
- [x] **T-009** Bloque embed con `sandbox`, lista permitida y retroceso a tarjeta + `frame-src` en la CSP (RF-2, RF-11)
- [x] **T-010** Menú «Pegar como» (RF-1)
- [x] **T-011** Menú flotante de liga: cambiar forma, copiar, abrir, quitar (RF-2)
- [x] **T-012** Slash «Liga / Tarjeta / Embed» (RF-3)
- [x] **T-013** Exportación HTML/Markdown y respaldo de imágenes de vista previa (`collectAssetUrls` + `blocksToHtml` + `gc.ts`) (RF-7, RF-9)
- [x] **T-014** Accesibilidad y E2E en Chrome (`tests-e2e/weblinks.e2e.test.ts`, 3/3 pasando: pegar, cambiar forma, persistir) (RF-10)
- [x] **T-015** Verificación manual en Tauri (metadatos reales, embed, sin conexión)
