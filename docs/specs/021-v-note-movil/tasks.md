# Tareas 021 — Versión móvil (Android)

## Fase 0 — Viabilidad
- [x] T-001 Instalar JDK 17, Android SDK/NDK y targets de Rust; documentarlo en `apps/mobile/src-tauri/README.md`. _(instalado 2027-01-01 en la carpeta personal)_
- [x] T-002 `tauri android init` en `apps/mobile`; APK de depuración abre en emulador (RF-1). _(2027-01-01: APK x86_64 abre en emulador API 36; arm64 compila, sin probar en teléfono)_
- [x] T-003 Extraer `crates/vnote-commands`; escritorio sin cambios (RNF-2); SQLite nativo en Android (RF-2). _(2027-01-01: en emulador crea el espacio en SQLite nativo y el texto persiste tras forzar cierre; escritorio verificado solo con pruebas)_
- [ ] T-004 Prueba de concepto: BlockNote con teclado, selección e IME en un teléfono real.
- [ ] T-005 Prueba de concepto: OAuth PKCE con enlace de app en Drive y Dropbox (RF-22).
- [ ] T-006 Decisión de continuar con la persona usuaria, con la evidencia de T-004 y T-005.

### Hallazgos en emulador (para fase 1 y 2)
- La cabecera queda bajo la barra de estado: faltan áreas seguras (RF-13, T-013).
- El teclado tapa el cursor (RF-11, T-021).
- Se muestran atajos de teclado y «Haz clic», propios de escritorio (RF-9, T-024).

## Fase 1 — Base
- [ ] T-010 Composición de `apps/mobile` sobre `platform-tauri`, quitando la copia de web.
- [ ] T-011 Keychain sobre Android Keystore, con contrato y error de clave invalidada (RF-3, RF-4).
- [ ] T-012 Guardado al pasar a segundo plano y `allowBackup=false` (RF-5, RF-6).
- [ ] T-013 Guía de estilo §8 y variantes compactas en `shared/design` (RF-7, RF-8, RF-13).
- [ ] T-014 Navegación de teléfono/tableta y botón Atrás (RF-7, RF-8, RF-12).
- [ ] T-015 Ocultar funciones sin capacidad en Android (spec §2).

## Fase 2 — Estudio
- [ ] T-020 Menús por pulsación larga y objetivos de 48 dp (RF-9, RF-10).
- [ ] T-021 Barra sobre el teclado (RF-11).
- [ ] T-022 Bloques, columnas, tablas y bases de datos en táctil (RF-14).
- [ ] T-023 Arrastre táctil con asa (RF-16).
- [ ] T-024 Resto de pantallas en compacto, importar y exportar (RF-17).
- [ ] T-025 «Compartir → v-note», acceso directo y adjuntos (RF-18, RF-19, RF-21).

## Fase 3 — Sincronización (requiere spec 019 cerrada)
- [ ] T-030 OAuth Android para Drive, Dropbox y GitHub (RF-22).
- [ ] T-031 Primer arranque «Traer mis notas» (RF-23, RF-24).
- [ ] T-032 Sincronización por ciclo de vida, red medida e interrupción (RF-25 a RF-27).
- [ ] T-033 Ida y vuelta escritorio ↔ Android por destino.

## Fase 4 — Paridad visual
- [ ] T-040 Gestos en diagramas, mapas, lienzo, notas y grafo (RF-15).
- [ ] T-041 Notificaciones programadas (RF-20).

## Fase 5 — Publicación
- [ ] T-050 Firma y APK en GitHub Releases (clave fuera del repo) (RF-1).
- [ ] T-051 Rendimiento, tamaño, TalkBack y permisos (RNF-3 a RNF-6).
- [ ] T-052 Verificación QA de todos los RF y manual de usuario.
