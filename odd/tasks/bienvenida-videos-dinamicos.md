# Tarea ODD: Bienvenida editorial a sangre completa y 5 videos HD optimizados (30 s)

- **Clasificación:** Seguimiento
- **Fecha:** 2026-12-30
- **Objetivo:** Renovar la pantalla de bienvenida con diseño dividido a sangre completa (lado izquierdo con video de borde a borde en `top`/`bottom`/`left`; lado derecho sin etiqueta «Privado y sin conexión», logotipo protagonista de `52px`, título principal de `48px` con `--text-page-title-size` y tarjetas más amplias) y 5 videos HD optimizados (`1080×1080 @ 30fps`, 30 s c/u, bucle continuo, 3.5–5.2 MB c/u) con arranque instantáneo de ventana y funciones desde `t = 0.0s`, rotación de **3 patrones de fondo distintos por video** (cambio cada ~10 s) y transiciones claro ↔ oscuro, usando importaciones estáticas explícitas (`*?url`) y MP4 `+faststart` prioritario con respaldo WebM VP9 y blindaje Windows (WebView2/Tauri/Git).

## Activos y archivos principales
1. **5 videos HD optimizados (30 s, `1080×1080 @ 30fps`, 3 patrones/video, apertura inmediata) + pósters WebP (`packages/modules/src/settings/ui/identity/videos/`):**
   - `welcome-1-bauhaus-codigo.{mp4,webm,-poster.webp}` (4.3 MB) — Bauhaus → Material 3 → Chevron; código Python, LaTeX, listas y exportación.
   - `welcome-2-pop-diagramas.{mp4,webm,-poster.webp}` (5.2 MB) — Pop-Modern → Memphis → Bauhaus; diagramas, grafo, notas adhesivas y mapa mental.
   - `welcome-3-memphis-estudio.{mp4,webm,-poster.webp}` (3.5 MB) — Memphis → Chevron → Material 3; Kanban con arrastre, flashcards 3D y calendario de racha.
   - `welcome-4-chevron-datos.{mp4,webm,-poster.webp}` (4.6 MB) — Chevron → Bauhaus → Pop-Modern; bases de datos/fórmulas, gráficas en vivo y búsqueda `Ctrl+K`.
   - `welcome-5-material-temas.{mp4,webm,-poster.webp}` (4.4 MB) — Material 3 → Pop-Modern → Memphis; temas/acentos en vivo, respaldo cifrado AES-256 y corrector bilingüe.
2. **Interfaz, lista de reproducción e i18n:**
   - `packages/modules/src/settings/ui/identity/welcomeVideos.ts` + `.test.ts` (importaciones estáticas explícitas de los 15 archivos, sin depender de `import.meta.glob`)
   - `packages/modules/src/settings/ui/identity/WelcomePreview.tsx` + `.test.tsx` (MP4 `+faststart` primero + WebM respaldo, póster persistente sin parpadeos, precarga del póster siguiente, recuperación automática al elegir un clip y prevención de falsos fallos `MEDIA_ERR_ABORTED`)
   - `packages/modules/src/settings/ui/identity/WelcomeScreen.tsx` + `.test.tsx`
   - `packages/modules/src/settings/ui/identity/Logo.tsx`
   - `packages/modules/src/settings/i18n/{es-MX,en}.ts`
3. **Blindaje Windows / empaquetado:**
   - `.gitattributes` (`*.mp4`, `*.webm`, `*.webp` binarios)
   - `apps/web/vite.config.ts` (`webp` precacheado en PWA)
   - `tests/desktop-windows.test.ts`, `tests/line-endings.test.ts`

## Criterio de cierre verificable
- [x] Los 5 videos (`1080×1080`, 30.0 s, 3.5–5.2 MB, H.264 `yuv420p` `+faststart` y VP9 `yuv420p`) y sus 5 pósters `.webp` están empaquetados localmente por importación estática e inspeccionados visualmente (sin retraso inicial y con 3 patrones rotativos por video).
- [x] `WelcomePreview` arranca aleatoriamente en uno de los 5 videos y encadena los 5 en secuencia continua al terminar cada uno, priorizando MP4 `+faststart` con respaldo WebM, póster instantáneo detrás del video, reintento al seleccionar cualquier indicador y soporte WebView2 / `prefers-reduced-motion`.
- [x] `WelcomeScreen` muestra el video a sangre completa a la izquierda (`top`/`bottom`/`left`), quita «Privado y sin conexión», agranda el logotipo (`52px` + `--text-h1-size`) y sube el título principal a `--text-page-title-size` (`48px`).
- [x] `bun run typecheck`, pruebas unitarias/integración (bienvenida, Windows/WebView2, CSP, binarios Git, arquitectura, coherencia UI e i18n) y builds de producción de `apps/desktop` y `apps/web` pasan en verde.
