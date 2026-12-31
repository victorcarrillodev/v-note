---
"@vnote/desktop": patch
"@vnote/mobile": patch
"@vnote/web": patch
"@vnote/modules": patch
"@vnote/platform-tauri": patch
"@vnote/platform-web": patch
"@vnote/shared": patch
---

Release 0.5.2-beta.0:

- Lanzador minimalista al inicio (cuando no hay página abierta en el espacio): encabezado del espacio, buscador rápido centrado con atajo (`Ctrl+K` / `⌘K`), acciones de creación rápida (*Nueva página*, *Nueva base de datos*, *Nuevo tablero*, *Sticky note* y *Captura rápida*), lista de hasta 6 páginas recientes con tiempo relativo y pie discreto de atajos multiplataforma.
- Compatibilidad Windows verificada: atajos en formato `Ctrl+…` (sin `⌘`), protección contra falsos disparos con `AltGr` en teclado español, pruebas unitarias y E2E en Chromium/Blink.
- Paridad completa i18n (`es-MX` / `en`) y coherencia visual con `@vnote/shared/design`.
