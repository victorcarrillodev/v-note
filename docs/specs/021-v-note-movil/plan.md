# Plan 021 — Versión móvil (Android)

## Punto de partida
- `apps/mobile` es una copia atrasada de `apps/web` (`MemoryKeychain`, sin persistencia ni guardado al salir); no hay `src-tauri`.
- `platform-tauri/src/os/android` solo tiene README.
- La guía de estilo §8 declara «sin diseño móvil» bajo 900 px: hay que actualizarla.
- El equipo no tiene JDK, Android SDK/NDK ni targets de Rust para Android.

## Decisiones
1. **Contenedor:** `apps/mobile/src-tauri` propio (como fija `docs/architecture.md`). Los comandos comunes (`db`, `assets`, `app_fs` parcial, `ai`) pasan de `apps/desktop/src-tauri` a un crate `vnote-commands` que usan ambos. No se copia código.
2. **Adaptadores:** `apps/mobile` usa `platform-tauri`; lo específico va en `platform-tauri/src/os/android`. No se crea `platform-mobile`.
3. **Capacidades:** lo que Android no tiene (carpeta local, lenguajes nativos, AnkiConnect, MCP, atajo global) no se inyecta y la UI no lo ofrece.
4. **Nativo propio (Kotlin, en un plugin local):** Keystore, recibir «Compartir», botón Atrás si Tauri no lo expone, tipo de red.
5. **Dependencias nuevas:** solo `tauri-plugin-deep-link` (retorno OAuth); notificaciones y diálogo ya están. Cualquier otra se justifica aquí antes de agregarse.
6. **Diseño:** variante compacta dentro de `shared/design` (hoja inferior, pantalla completa, barra de teclado), activada por ancho y `pointer: coarse`.
7. **OAuth:** nuevo adaptador del puerto actual; GitHub conserva token/flujo de dispositivo. Los client ID de Android los debe registrar la persona dueña del proyecto.

## Fases
| Fase | Resultado instalable | RF |
|---|---|---|
| 0. Viabilidad | APK que abre, edita y guarda; decisión sobre editor y OAuth | 1, 2 |
| 1. Base | Datos, Keystore, ciclo de vida, navegación adaptable | 3–8, 12, 13 |
| 2. Estudio | Editor táctil, búsqueda, tareas, tarjetas, captura | 9–11, 14, 16–19, 21 |
| 3. Sincronización | Conectar, traer y sincronizar (requiere spec 019) | 22–27 |
| 4. Paridad visual | Diagramas, lienzo, notas adhesivas, grafo, recordatorios | 15, 20 |
| 5. Publicación | APK firmado en GitHub Releases, rendimiento y accesibilidad | 1, RNF-3–6 |

## Verificación
Vitest para dominio y adaptadores (contratos de puertos), Playwright con viewport y táctil de teléfono/tableta, y prueba manual en emulador y equipos reales.
