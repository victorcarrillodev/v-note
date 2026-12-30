// Empaqueta el instalador de la plataforma actual y lo guarda en releases/<versión>/ (versionado con Git LFS).
// Uso: bun run installer [--windows]  (--windows: desde Linux, cruza a Windows con cargo-xwin + NSIS; solo .exe)
// Uso: bun run installer   (Linux: .deb/.AppImage[/.rpm]; Windows: .exe NSIS y .msi)
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { brandOverrides } from "./brand-overrides.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const envLocalPath = join(root, ".env.local");
const envLocal = existsSync(envLocalPath) ? readFileSync(envLocalPath, "utf8") : "";
const hasGoogleSecret = Boolean(process.env.VITE_GOOGLE_CLIENT_SECRET?.trim()) || /^VITE_GOOGLE_CLIENT_SECRET\s*=\s*\S+/m.test(envLocal);
if (!hasGoogleSecret) {
  const msg = "Falta VITE_GOOGLE_CLIENT_SECRET (en el entorno o en .env.local). Sin él, la conexión con Google Drive fallará en el instalador generado.";
  if (process.env.CI) { console.error(msg); process.exit(1); }
  console.warn(`ADVERTENCIA: ${msg}`);
}
const desktop = join(root, "apps/desktop");
const { version } = JSON.parse(readFileSync(join(desktop, "src-tauri/tauri.conf.json"), "utf8"));
const out = join(root, "releases", version);
const run = (cmd, args, cwd = root) => {
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit", shell: process.platform === "win32" });
  if (r.status !== 0) { console.error(`Falló: ${cmd} ${args.join(" ")}`); process.exit(r.status ?? 1); }
};

const has = (cmd) => spawnSync(process.platform === "win32" ? "where" : "which", [cmd], { stdio: "ignore" }).status === 0;
const cross = process.platform === "linux" && process.argv.includes("--windows");
const bundles = cross ? ["nsis"] : process.platform === "win32" ? ["nsis", "msi"]
  : process.platform === "linux" ? ["deb", "appimage", ...(has("rpmbuild") ? ["rpm"] : [])]
  : null;
if (cross) for (const t of ["makensis", "cargo-xwin", "clang", "lld"]) if (!has(t)) { console.error(`Falta ${t} para compilar a Windows desde Linux.`); process.exit(1); }
if (!bundles) { console.error("Plataforma no soportada (solo Linux y Windows)."); process.exit(1); }

run("bun", ["run", "tauri", "build", "--bundles", bundles.join(","), "--config", brandOverrides(), ...(cross ? ["--runner", "cargo-xwin", "--target", "x86_64-pc-windows-msvc"] : [])], desktop);

mkdirSync(out, { recursive: true });
const bundleDir = join(desktop, "src-tauri/target", cross ? "x86_64-pc-windows-msvc/release" : "release", "bundle");
const exts = [".deb", ".appimage", ".rpm", ".exe", ".msi"];
const found = [];
for (const sub of readdirSync(bundleDir)) {
  const dir = join(bundleDir, sub);
  if (!statSync(dir).isDirectory()) continue;
  for (const f of readdirSync(dir)) {
    // Solo la versión actual: bundle/ conserva instaladores de versiones viejas.
    if (f.includes(`_${version}_`) && exts.some((e) => f.toLowerCase().endsWith(e))) { cpSync(join(dir, f), join(out, f)); found.push(f); }
  }
}
if (!found.length) { console.error("No se generó ningún instalador."); process.exit(1); }
console.log(`\nInstaladores en releases/${version}/:\n${found.map((f) => "  " + f).join("\n")}`);
