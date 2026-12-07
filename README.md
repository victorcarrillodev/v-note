# Notas de estudio para programación

El nombre del producto se define en `brand.config.json`.

Notas de estudio enfocadas en programación: bloques, bases de datos, diagramas, mapas y enlaces entre páginas. Funciona sin internet; los datos viven en SQLite local.

## Requisitos
- [Bun](https://bun.sh)
- Para la app de escritorio: Rust y las [dependencias de Tauri 2](https://tauri.app/start/prerequisites/)

## Desarrollo
Desde la raíz:

```bash
bun install
```

La app web se levanta desde `apps/web` y la de escritorio desde `apps/desktop`:

```bash
cd apps/web && bun run dev
cd apps/desktop && bun run tauri dev
```

## Pruebas
```bash
bun run typecheck
bun run test
bun run test:e2e
```

## Instalación

El proyecto aún no publica instaladores oficiales: se generan con `bun run installer` (Linux) o con el flujo `package` de GitHub Actions (Linux y Windows). Los instaladores detectan si ya hay una versión instalada y la actualizan; tus notas no se tocan.

### Linux (AppImage, solo tu usuario, sin `sudo`)

```bash
sudo pacman -S --needed webkit2gtk-4.1 libayatana-appindicator librsvg patchelf openssl dbus base-devel   # Arch/Manjaro (una vez)
bun run install:linux                       # compila e instala; si ya estaba instalada, la actualiza
bun run install:linux -- --sin-compilar     # instala el último AppImage de dist-installers/
bash scripts/install-linux.sh --desinstalar # desinstala (las notas se conservan)
```

El script indica si **instala** o **actualiza** (y de qué versión a cuál). Deja el comando de terminal, la entrada del menú y el ícono. En Debian/Ubuntu/Fedora también sirven el `.deb` y el `.rpm` (`sudo dpkg -i` / `sudo rpm -i`); instalar uno sobre otro lo actualiza.

### Windows (`.exe` o `.msi`)

1. Descarga el instalador del flujo `package` (GitHub → *Actions* → *package* → artefacto `instaladores-windows-latest`).
2. Ejecuta el archivo `*-setup.exe` (o el `.msi`). Si ya hay una versión instalada, el instalador la detecta y la **actualiza** en su sitio; si no, hace una instalación nueva.
3. Los instaladores no están firmados: SmartScreen avisará; elige *Más información → Ejecutar de todas formas*.

Desinstalar: *Configuración → Aplicaciones* (las notas se conservan).

Requisitos, ícono en la barra de tareas y detalles en [docs/instaladores.md](docs/instaladores.md).

## Documentación
- [Manual de uso](docs/manual/README.md)
- [Formato del respaldo](docs/backup-format.md)
- [Constitución del proyecto](docs/constitution.md)
- [Política de firma de código](docs/code-signing-policy.md)

## Licencia
[MIT](LICENSE). El proyecto está en desarrollo y todavía no publica instaladores oficiales.
