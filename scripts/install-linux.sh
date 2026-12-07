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
ICON_DIR="$DATA/icons/hicolor"
SIZES=(32 64 128 256 512)

if [[ "${1:-}" == "--desinstalar" ]]; then
  rm -rf "$DEST" "$BIN" "$DESKTOP"
  for z in "${SIZES[@]}"; do rm -f "$ICON_DIR/${z}x${z}/apps/$APP_ID.png"; done
  command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -f -t "$ICON_DIR" 2>/dev/null || true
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

# ¿Instalación nueva o actualización? Se decide por el AppImage ya instalado y la versión de tauri.conf.json.
NEW_VER="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).version)' "$ROOT/apps/desktop/src-tauri/tauri.conf.json")"
VER_FILE="$DEST/version"
if [[ -f "$DEST/$NAME.AppImage" ]]; then
  OLD_VER="$(cat "$VER_FILE" 2>/dev/null || echo desconocida)"
  MODE="actualizar"
  echo "Se encontró $NAME instalada (versión $OLD_VER). Actualizando a $NEW_VER..."
else
  MODE="instalar"
  echo "No hay $NAME instalada. Instalando la versión $NEW_VER..."
fi
# La app es de instancia única: si está abierta, la copia nueva no arrancaría hasta cerrarla.
if pgrep -x vnote-desktop >/dev/null 2>&1; then echo "Aviso: $NAME está abierta; ciérrala para usar la versión nueva."; fi

mkdir -p "$DEST" "$(dirname "$BIN")" "$(dirname "$DESKTOP")"
# Copia a un archivo temporal y renombra: actualizar con la app abierta no la rompe.
install -m 755 "$SRC" "$DEST/$NAME.AppImage.new"
mv -f "$DEST/$NAME.AppImage.new" "$DEST/$NAME.AppImage"
echo "$NEW_VER" > "$VER_FILE"
# Ícono en varios tamaños con el nombre del identificador (el entorno busca por ese nombre y elige el tamaño).
ICON_SRC="$ROOT/apps/desktop/src-tauri/icons/icon.png"
for z in "${SIZES[@]}"; do
  mkdir -p "$ICON_DIR/${z}x${z}/apps"
  if command -v magick >/dev/null; then magick "$ICON_SRC" -resize "${z}x${z}" "$ICON_DIR/${z}x${z}/apps/$APP_ID.png"
  elif command -v convert >/dev/null; then convert "$ICON_SRC" -resize "${z}x${z}" "$ICON_DIR/${z}x${z}/apps/$APP_ID.png"
  else install -m 644 "$ICON_SRC" "$ICON_DIR/${z}x${z}/apps/$APP_ID.png"; fi
done
command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -f -t "$ICON_DIR" 2>/dev/null || true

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
Icon=$APP_ID
Terminal=false
Categories=Office;
StartupWMClass=$APP_ID
DESK
command -v desktop-file-validate >/dev/null && desktop-file-validate "$DESKTOP" || echo "Aviso: la entrada del menú tiene observaciones (arriba)."
command -v update-desktop-database >/dev/null && update-desktop-database "$DATA/applications" 2>/dev/null || true

[[ "$MODE" == "actualizar" ]] && echo "Actualizada a $NEW_VER: $DEST/$NAME.AppImage" || echo "Instalada ($NEW_VER): $DEST/$NAME.AppImage"
echo "Si la barra de tareas aún muestra un ícono genérico: cierra la app por completo, ábrela desde el menú de aplicaciones y, si persiste, cierra sesión y vuelve a entrar (el entorno guarda en caché la lista de aplicaciones)."
echo "Ábrela desde el menú de aplicaciones o con el comando '$NAME' (asegúrate de tener ~/.local/bin en el PATH)."
