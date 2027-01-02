# Backlog

Lista de pendientes por hacer, ordenada por impacto. Origen: recomendaciones del 2026-11-27 («qué más necesitaría la aplicación para ser más completa»). Cuando un punto se empiece, pasa a una ficha en `odd/tasks/` y aquí se marca con su enlace.

## Para que sea confiable
- [x] B-1 Verificación real en escritorio: abrir la app con la CSP, probar respaldo a carpeta y a GitHub de punta a punta, y Drive/Dropbox con client ID propio (hoy solo con simuladores). _(verificación manual omitida por decisión del usuario, 2026-12-20)_
- [ ] B-2 Instalador de Windows y aviso de actualizaciones: publicar con `package.yml` (ver `release-readiness` T-4). Sin firma, Windows muestra advertencia.
- [ ] B-17 Auto-updater e instalador Windows personalizado (futura spec): agregar actualización automática en la app de escritorio (`tauri-plugin-updater`, firma criptográfica `.sig` + `latest.json` en GitHub Releases y aviso/descarga/instalación desde la UI) y personalizar el instalador `.exe` (NSIS) con los logos, ícono y gráficos de marca (`installerIcon`, `headerImage`, `sidebarImage` y pantallas personalizadas en español/inglés).
- [x] B-3 Cifrado opcional del respaldo con contraseña (hoy va en claro al destino). → spec `015-v-note-plataforma-y-flujo-ia` RF-16 a RF-18, T-052 a T-060 (AES-GCM + PBKDF2, contraseña en el llavero).
- [x] B-4 Historial de versiones por página: volver a una versión anterior del contenido. → spec `015-v-note-plataforma-y-flujo-ia` RF-12 a RF-15, T-040 a T-051 (panel «Versiones» en el menú de la página).

## Para estudiar programación
- [x] B-5 Bloques de código ejecutables (JS y Python) en un entorno aislado → ficha `study-features-2` T-8 (comprobado en WebKitGTK con `study.native`).
- [x] B-6 Ecuaciones en línea; importar Markdown con `$$` y ```` ```mermaid ````; exportar Mermaid como dibujo en HTML → ficha `study-features-2` T-1 a T-3.
- [x] B-7 Repaso más inteligente → fichas `study-features-2` (tarjetas con atajo Mod+Alt+G y estadísticas) y `backlog-b7-b11` T-1 (racha diaria, guardada como días en cada tarjeta).
- [x] B-8 Diagramas: plantillas de flujo, ER y UML; enlazar nodos del lienzo con páginas → ficha `study-features-2` T-6 y T-7 (sin retroenlaces: ver B-9).

## Para el uso diario
- [x] B-9 Búsqueda y navegación: filtros por etiqueta y fecha, búsqueda dentro de adjuntos PDF, retroenlaces visibles en cada página (incluidos los de formas del lienzo enlazadas). → ficha `backlog-b7-b11` T-2 a T-4.
- [x] B-10 Recortador web: guardar una página o fragmento desde el navegador a la captura rápida. → ficha `backlog-b7-b11` T-5 (marcador + pegar).
- [x] B-11 Adjuntos: previsualizar PDF e imágenes con anotaciones. → ficha `backlog-b7-b11` T-6.

## Calidad y mantenimiento
- [x] B-12 Accesibilidad: revisión con teclado y lector de pantalla. → ficha `quality-b12-b15` (sin prueba manual con lector de pantalla).
- [x] B-13 Rendimiento con espacios grandes: medir con miles de páginas. → ficha `quality-b12-b15`.
- [x] B-14 Pruebas e2e de escritorio en WebKitGTK (las actuales corren en Chrome); el arnés usa el binario de producción. → ficha `quality-b12-b15`.
- [x] B-16 `PageEditor`: tipar el límite de `cardsToInsert`/`insertBlocks` (sin `as never`; `typecheck` limpio).
- [x] B-15 Orden de código: mensajes en español dentro de `core` sin i18n; cancelación de `oauth_wait`; posible falso verde en `AppUnifiedBackup.test.tsx:61`. → ficha `quality-b12-b15`.

## Pendientes de fichas abiertas
- [x] `release-readiness` T-1: CSP comprobada en la app de escritorio.
- [ ] `study-features-2`: nueva revisión independiente del aislamiento de Python (L6).
- [ ] `release-readiness` T-4 y T-8: instaladores y donaciones (pospuestos por el usuario).
- [ ] Bloques de código: proyectos multiarchivo (un archivo importa a otro; requiere sistema de archivos virtual en los Workers de JS/Python). Ver `odd/tasks/bloques-de-codigo-archivo-fragmentado.md`.
- [x] Fixtures del corrector ortográfico (diccionario, campo «Cambiar por», animaciones, UI). Ver `docs/specs/018-v-note-fixtures/` y `odd/tasks/fixtures-corrector.md`.
- [x] Fixtures de copiar y pegar bloques (arrastre, asa, menú; cortar y duplicar). Ver `docs/specs/018-v-note-fixtures/` §2 y `odd/tasks/fixtures-copiar-pegar.md`.
- [x] Fixtures de encabezados: desfases de H1–H6, asa, selectores y espacio. Ver `docs/specs/018-v-note-fixtures/` §3 y `odd/tasks/fixtures-encabezados.md`.
- [x] Fixtures del bloque de código: menú de ejecución y selector de archivos de la página. Ver `docs/specs/018-v-note-fixtures/` §4 y `odd/tasks/fixtures-bloque-codigo.md`.
- [x] Exportar código a Markdown: un nombre de archivo con acento grave rompe la valla y se importa como párrafos; comillas, `\_` y `&amp;` alteran el nombre (`packages/modules/src/export/domain/markdown.ts`, `file=`). Anterior a la spec 018.
- [x] Fixtures de columnas: ancho entre columnas, restablecer, agregar/quitar e intercambiar. Ver `docs/specs/018-v-note-fixtures/` §5 y `odd/tasks/fixtures-columnas.md`. _(cerrada 2026-12-28; verificación manual en Windows omitida por decisión del usuario)_
- [x] Fixtures de sticky notes: grupos que encapsulan notas en el lienzo libre. Ver `docs/specs/018-v-note-fixtures/` §6 y `odd/tasks/fixtures-sticky-grupos.md`. _(cerrada 2026-12-28; verificación manual en Windows omitida por decisión del usuario)_
- [x] Fixtures de opciones de página: no se puede cambiar el color al crear colores propios (Windows). Ver `docs/specs/018-v-note-fixtures/` §7 y `odd/tasks/fixtures-colores-propios.md`. _(cerrada 2026-12-28; verificación manual en Windows omitida por decisión del usuario)_
- [x] Fixtures de sincronización: conflictos falsos entre Windows y Linux, combinar por bloque y pantalla de revisión. Ver `docs/specs/018-v-note-fixtures/` §8 y `odd/tasks/fixtures-sincronizacion.md`. _(cerrada 2026-12-28; verificación manual en Windows omitida por decisión del usuario)_
- [ ] Spec 021, versión móvil Android (aprobada 2027-01-01, fase 0 en curso). Ver `docs/specs/021-v-note-movil/` y `odd/tasks/version-movil-android.md`.
