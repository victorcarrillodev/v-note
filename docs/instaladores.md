# Instaladores (Linux y Windows)

El nombre del producto sale de `brand.config.json`; los scripts lo pasan a Tauri con `--config`, así que `tauri.conf.json` no lo lleva escrito.

## Generarlos en GitHub Actions (método recomendado)

Workflow: `.github/workflows/package.yml` (Linux y Windows en paralelo).

1. **A mano:** GitHub → *Actions* → *package* → *Run workflow*; o `gh workflow run package.yml`.
2. **Con versión:** `git tag v0.1.0 && git push origin v0.1.0` (cualquier tag `v*`).
3. Al terminar, bajar los artefactos de la ejecución: `gh run download <id>` (o desde la web).

| Artefacto | Contenido |
| --- | --- |
| `instaladores-ubuntu-latest` | `.deb`, `.AppImage`, `.rpm` |
| `instaladores-windows-latest` | `*-setup.exe` (NSIS, es/en) y `.msi` |

Antes de cada versión, subir `version` en `apps/desktop/src-tauri/tauri.conf.json` (y en `package.json` de `apps/desktop`).

## Generarlos en local

- **Linux:** `bun run installer` → `dist-installers/` (`.deb`, `.AppImage`, `.rpm` si hay `rpmbuild`). Para instalarlo en el sistema, ver la sección siguiente. `dist-installers/` está en `.gitignore` y el AppImage supera los 100 MB de GitHub: se distribuye por Actions o releases, no en el repositorio.
- **Windows (en Windows):** `bun run installer` → `.exe` NSIS y `.msi` en `dist-installers/`.
- **Windows desde Linux:** no funciona con el `nsis` de AUR (es de 64 bits y el plugin de Tauri es de 32): `Plugin not found ... SemverCompare`. Usar Actions.

## Instalar en Linux (AppImage, solo tu usuario)

Script: `scripts/install-linux.sh`, atajo `bun run install:linux`. No usa `sudo`.

Requisitos del sistema (una vez). En Arch/Manjaro:

```bash
sudo pacman -S --needed webkit2gtk-4.1 libayatana-appindicator librsvg patchelf openssl dbus base-devel
```

En Debian/Ubuntu: `libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev patchelf libdbus-1-dev libssl-dev`. Además hacen falta Rust (`cargo`) y Bun.

| Qué quieres | Comando |
| --- | --- |
| Compilar e instalar (o actualizar) | `bun run install:linux` |
| Instalar el último AppImage ya generado en `dist-installers/` | `bun run install:linux -- --sin-compilar` |
| Instalar un AppImage concreto | `bash scripts/install-linux.sh ruta/al.AppImage` |
| Desinstalar | `bash scripts/install-linux.sh --desinstalar` |

Qué deja instalado:

- `~/.local/share/<nombre>/<nombre>.AppImage` (el nombre sale de `brand.config.json`).
- El comando `<nombre>` en `~/.local/bin` (debe estar en el `PATH`).
- La entrada del menú de aplicaciones (`~/.local/share/applications/<appId>.desktop`) y su ícono.

Actualizar: tras un `git pull`, repetir `bun run install:linux`. Reemplaza el archivo sin romper la app si está abierta. Si falta `libfuse2`, el lanzador extrae el AppImage al vuelo (arranque algo más lento). Desinstalar no toca las notas: viven en la carpeta de datos del usuario.

Para ver errores al abrir, ejecutar `<nombre>` desde una terminal.

### Ícono en la barra de tareas (Linux)

El entorno empareja la ventana con su entrada del menú por el identificador de la aplicación (`appId` de `brand.config.json`, hoy `dev.vnote.app`). Tres piezas tienen que coincidir, y las tres están ya configuradas:

1. `"enableGTKAppId": true` en `apps/desktop/src-tauri/tauri.conf.json`: sin él la ventana se llama como el binario (`vnote-desktop`) y sale el ícono genérico.
2. El archivo del menú se llama `<appId>.desktop` y lleva `StartupWMClass=<appId>` (el script y `apps/desktop/src-tauri/linux/app.desktop`, que usan `.deb` y `.rpm`).
3. El ícono está instalado con el nombre `<appId>` en varios tamaños (el script lo hace).

Si aun así sale genérico: cierra la app por completo (es de instancia única; una copia vieja abierta bloquea a la nueva), ábrela desde el menú y, si persiste, cierra sesión y vuelve a entrar, porque el entorno guarda en caché la lista de aplicaciones. En Windows el ícono sale de `icons/icon.ico`, incrustado en el instalador.

Alternativa con paquete del sistema (Debian/Ubuntu/Fedora): `bun run installer` y luego `sudo dpkg -i dist-installers/*.deb` o `sudo rpm -i dist-installers/*.rpm`. En Arch/Manjaro usar el AppImage.

## Notas

- Los instaladores no están firmados: Windows SmartScreen avisará al instalar.
- El build de Linux en CI necesita `libwebkit2gtk-4.1-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`, `patchelf`, `libdbus-1-dev`, `libssl-dev` y `rpm` para el `.rpm` (ya instalados en el workflow).
