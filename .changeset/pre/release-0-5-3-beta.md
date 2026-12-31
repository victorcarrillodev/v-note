---
"@vnote/desktop": patch
"@vnote/mobile": patch
"@vnote/web": patch
"@vnote/modules": patch
"@vnote/platform-tauri": patch
"@vnote/platform-web": patch
"@vnote/shared": patch
---

Release 0.5.3-beta.0:

- Pantalla de bienvenida editorial renovada a sangre completa: mitad izquierda de borde a borde con 5 videos dinámicos HD optimizados (`1080×1080 @ 30fps`, 30 s c/u, sin barra superpuesta) en selección aleatoria inicial y reproducción secuencial continua, y mitad derecha con logotipo protagonista (`52px`), títulos ampliados y sin etiqueta de privacidad redundante.
- Cada video abre las ventanas y funciones desde el primer cuadro (`0.0s`), rota entre 3 mundos de patrones geométricos y orgánicos (Bauhaus, Pop-Modern, Memphis, Chevron y Material 3) y muestra transiciones orgánicas claro ↔ oscuro.
- Carga más rápida y robusta: activos empaquetados mediante importación estática explícita, prioridad a MP4 H.264 `+faststart` con respaldo WebM VP9, póster WebP inmediato sin parpadeos y compatibilidad verificada en Windows (WebView2, respaldo sin códecs N/KN, `prefers-reduced-motion` y binarios en `.gitattributes`).
