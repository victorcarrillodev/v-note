#!/usr/bin/env bash
# Instala o actualiza v-note en Linux (solo tu usuario, sin sudo): AppImage + entrada del menú + ícono + comando.
# Uso:  bun run install:linux              compila el AppImage y lo instala (o actualiza)
#       bun run install:linux -- --sin-compilar   instala el último de dist-installers/
#       bash scripts/install-linux.sh ruta/al.AppImage   instala ese archivo
# Para desinstalar: bash scripts/install-linux.sh --desinstalar
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NAME="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).name)' "$ROOT/brand.config.json")"
APP_ID="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).appId)' "$ROOT/brand.config.json")"
DATA="${XDG_DATA_HOME:-$HOME/.local/share}"
DEST="$DATA/$NAME"
BIN="$HOME/.local/bin/$NAME"
DESKTOP="$DATA/applications/$APP_ID.desktop"
ICON="$DATA/icons/hicolor/512x512/apps/$NAME.png"

if [[ "${1:-}" == "--desinstalar" ]]; then
  rm -rf "$DEST" "$BIN" "$DESKTOP" "$ICON"
  command -v update-desktop-database >/dev/null && update-desktop-database "$DATA/applications" 2>/dev/null || true
  echo "$NAME desinstalada. Tus notas no se tocan (viven en tu carpeta de datos)."
  exit 0
fi

SRC=""
if [[ "${1:-}" == *.AppImage ]]; then SRC="$1"
else
  if [[ "${1:-}" != "--sin-compilar" ]]; then
    (cd "$ROOT" && bun run installer)
  fi
  SRC="$(ls -t "$ROOT"/dist-installers/*.AppImage 2>/dev/null | head -1 || true)"
fi
[[ -n "$SRC" && -f "$SRC" ]] || { echo "No hay AppImage. Ejecuta sin --sin-compilar para generarlo." >&2; exit 1; }

mkdir -p "$DEST" "$(dirname "$BIN")" "$(dirname "$DESKTOP")" "$(dirname "$ICON")"
# Copia a un archivo temporal y renombra: actualizar con la app abierta no la rompe.
install -m 755 "$SRC" "$DEST/$NAME.AppImage.new"
mv -f "$DEST/$NAME.AppImage.new" "$DEST/$NAME.AppImage"
install -m 644 "$ROOT/apps/desktop/src-tauri/icons/icon.png" "$ICON"

# Sin libfuse2 el AppImage no monta: se extrae al vuelo (arranque algo más lento).
ENVP=""
if ! ldconfig -p 2>/dev/null | grep -q "libfuse.so.2"; then ENVP="env APPIMAGE_EXTRACT_AND_RUN=1 "; fi

ln -sf "$DEST/$NAME.AppImage" "$BIN"
cat > "$DESKTOP" <<DESK
[Desktop Entry]
Type=Application
Name=$NAME
Comment=Notas y apuntes
Exec=${ENVP}$DEST/$NAME.AppImage %U
Icon=$NAME
Terminal=false
Categories=Office;Utility;
StartupWMClass=$NAME
DESK
command -v update-desktop-database >/dev/null && update-desktop-database "$DATA/applications" 2>/dev/null || true

echo "Instalada: $DEST/$NAME.AppImage"
echo "Ábrela desde el menú de aplicaciones o con el comando '$NAME' (asegúrate de tener ~/.local/bin en el PATH)."
