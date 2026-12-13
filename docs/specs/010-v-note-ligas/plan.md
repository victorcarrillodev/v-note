# Plan — Spec 010 Ligas

Módulo nuevo `packages/modules/src/weblinks/` (domain TS puro, application, ports, ui, i18n, index.ts).

- **domain/**: `LinkForm = "text"|"mention"|"card"|"embed"`, `LinkRef {url,title,description,imageHash}`, `embedFor(url)` (lista permitida → URL de incrustación), `isPublicHttps(url)` (anti-SSRF), `parseMetadata(html)` (og:/twitter:/title, tope de tamaño; sin DOM: parser mínimo).
- **ports/**: `LinkMetadataFetcher { fetch(url): Promise<LinkMeta|null> }` (puerto de plataforma).
- **platform-tauri/src/links/** + crate `vnote-links` (ureq + rustls): comando `link_fetch`; el DNS se filtra a IP públicas en el propio resolvedor (el webview no puede por CORS); **platform-web/src/links/**: sin acceso cruzado → modo manual (o proxy configurado por el usuario, fuera de alcance).
- **application/**: `resolvePreview(url, settings, fetcher, assets)`: respeta el ajuste, descarga la imagen al almacén de adjuntos, devuelve `LinkRef`.
- **ui/**: bloque `linkCard` ampliado (props `form`, `title`, `description`, `image`), bloque `embed`, inline `linkMention`, `PasteAsMenu`, `LinkHoverMenu` (BlockNote `LinkToolbar` extendida). Migración: `linkCard` existente = forma «card».
- **settings**: clave `links.fetchPreview` (false), con texto que explica la petición.
- **export/backup**: ramas nuevas en `export/domain/html.ts` y `markdown.ts`; las imágenes ya viajan con los adjuntos.
- **CSP** (`tauri.conf.json`): `frame-src` con los hosts permitidos; `connect-src` no cambia (la lectura va por el plugin nativo, no por el webview).
- Riesgos: CSP y sandbox del iframe; SSRF en el lado nativo (resolver DNS y rechazar IP privadas tras redirecciones).
