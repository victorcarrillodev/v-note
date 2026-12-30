# Tarea ODD: Corrección del instalador `.exe` de Windows (bug 0 KB, WebView2, CI y verificación)

- **Clasificación:** Corrección acotada
- **Estado:** Completada en repo (verificación física del nuevo `.exe` pendiente en Windows / `windows-latest` de GitHub Actions)
- **Fecha:** 2026-12-30

## Diagnóstico confirmado

Al ejecutar `releases/0.5.2-beta.0/v-note_0.5.2-beta.0_x64-setup.exe` en Windows, el instalador reportaba **0 KB requeridos**, terminaba sin extraer `vnote-desktop.exe` y no abría la aplicación.

### Causa raíz principal (verificada en el binario)
1. **Incompatibilidad ABI `NSIS_MAX_STRLEN=8192` + `NSIS_CONFIG_LOG` vs stub `1024`:**
   - En Arch Linux, `/usr/sbin/makensis` (`nsis 3.13-2`) está compilado con `NSIS_MAX_STRLEN=8192` y `NSIS_CONFIG_LOG` (`sizeof(section) = 16408` bytes en x86-unicode).
   - Los stubs `x86-unicode` usados al cruzar desde Linux fueron compilados con `NSIS_MAX_STRLEN=1024` (`sizeof(section) = 2072` bytes, sin `NSIS_CONFIG_LOG`).
   - `Section 0` (`WebView2`, `0 KB`) quedó en offset `0` y `Section 1` (`Install`, `40258 KB`, con `vnote-desktop.exe`) en offset `16408`. El stub buscó `Section 1` en offset `2072` (relleno de ceros de `Section 0.name`), leyó `size_kb = 0`, `flags = 0`, `code_size = 0`, y jamás ejecutó la instalación.

### Causas secundarias encontradas
2. **`webviewInstallMode: "downloadBootstrapper"` roto con `NSISdl`:** `NSISdl.dll` solo usa HTTP (`WSOCK32.dll`, sin TLS/HTTPS) y falla al intentar descargar `https://go.microsoft.com/fwlink/p/?LinkId=2124703`.
3. **`--config` con JSON inline en Windows:** `scripts/build-installer.mjs` (`shell: true` en `win32`) y `.github/workflows/release.yml` (`args: --config '...'`) son frágiles / rompen las comillas del JSON en Windows.
4. **Íconos y metadatos faltantes en NSIS:** `installerIcon`, `uninstallerIcon`, `publisher` y `copyright` no estaban configurados (`setup.exe` y `uninstall.exe` salían con ícono genérico de NSIS).
5. **`docs/instaladores.md` desactualizado:** referenciaba `.github/workflows/package.yml` (ahora `release.yml`) y no advertía el desajuste de `NSIS_MAX_STRLEN`.

## Requisitos (RF)

- [x] **RF-1 (`tauri.conf.json`):** `webviewInstallMode` usa `embedBootstrapper`, `installMode` se mantiene en `"both"`, y `installerIcon` / `uninstallerIcon` apuntan a `"icons/icon.ico"`.
- [x] **RF-2 (`brand-overrides.mjs`, `build-installer.mjs`, `release.yml`):** `--config` se pasa mediante archivo JSON relativo sin espacios (`src-tauri/tauri.brand.conf.json`, limpiado al terminar) e incluye `bundle.publisher` y `bundle.copyright` derivados de `brand.config.json` (sin escribir el nombre de marca a mano).
- [x] **RF-3 (`scripts/verify-nsis.mjs` + integración en `build-installer.mjs` y `release.yml`):** verificador automático de instaladores NSIS que comprueba punteros LFS, PE, magia `NullsoftInst`, tamaño, CRC32, ícono, correspondencia de `NSIS_MAX_STRLEN` entre header y stub, sección `Install` seleccionada con `size_kb > 0` y ausencia de `NSISdl::download "https://"`, más pre-check de `makensis -HDRINFO` antes de cruzar a Windows.
- [x] **RF-4 (`docs/instaladores.md`):** referencias actualizadas a `release.yml` y documentado el requisito de `NSIS_MAX_STRLEN=1024` sin `NSIS_CONFIG_LOG` en Linux.

## Evidencia (2026-12-30)

| Comprobación | Resultado real observado |
|---|---|
| `bun run typecheck` | **0 errores** (`tsc -b`, exit 0) |
| `bun run test` | **637/638 archivos (6154/6155)** en corrida completa; 1 timeout por contención de CPU en `catalog.test.tsx`, que pasa **19/19** en ejecución aislada (**638/638, 6155/6155**) |
| `bunx vitest run tests/desktop-windows.test.ts tests/verify-nsis.test.ts tests/brand-hardcode.test.ts tests/architecture.test.ts tests/desktop-csp.test.ts` | **5/5 archivos, 29/29 pruebas en verde** (exit 0) |
| `node scripts/verify-nsis.mjs releases/0.5.2-beta.0/v-note_0.5.2-beta.0_x64-setup.exe` (antes) | **exit 1**, detecta exactamente ícono faltante, desajuste `NSIS_MAX_STRLEN` `8192` vs `1024` (0 KB) y `NSISdl` + `https://` |
| Compilación local de `makensis` 3.13 (`NSIS_MAX_STRLEN=1024`, `NSIS_CONFIG_LOG=no`, `TARGET_ARCH=x86`) + `bun run installer:windows` | Instalador recompilado (`30.10 MB`, `SubType = NSIS-3 Unicode`, `stride = 2072`, `Section 0 WebView2 = 1951 KB` con `MicrosoftEdgeWebview2Setup.exe`, `Section 1 Install = 40258 KB`, `icon.ico` embebido, `LegalCopyright` derivado de `brand.config.json`). `verify-nsis.mjs` → **OK (exit 0)** y `7z t` → **Everything is Ok** |
| Auditoría QA (`vnote-qa`) | **Aprobado** tras corregir 3 hallazgos de la primera revisión (`src-tauri/tauri.brand.conf.json` sin espacios, `requireDeepCheck`/CI en `verify-nsis.mjs` + impresión de warnings, `isCliEntrypoint` normalizado para Windows) |
| Líneas base protegidas | Sin cambios (`0` crecimiento en `architecture.legacy.json`, `coherence.baseline.json`, `looseValues.baseline.json`, `cssAllowlist.json`) |

## Pendiente en Windows físico
- Ejecutar `releases/0.5.2-beta.0/v-note_0.5.2-beta.0_x64-setup.exe` en un equipo Windows 10/11 real para confirmar visualmente el asistente (modo `both`, espacio requerido ~41 MB, extracción de `vnote-desktop.exe`, accesos directos, ícono y arranque de la app).
