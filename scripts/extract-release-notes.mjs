import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Extrae las notas de la versión `version` desde `<pkgDir>/CHANGELOG.md`. */
export function extractNotes(pkgDir, version) {
  const changelogPath = join(pkgDir, "CHANGELOG.md");
  if (!existsSync(changelogPath)) {
    return `Release ${version}`;
  }
  const content = readFileSync(changelogPath, "utf8");
  const lines = content.split(/\r?\n/);
  const headingPrefix = `## ${version}`;
  const start = lines.findIndex((l) => l.trim() === headingPrefix || l.trim().startsWith(`${headingPrefix} `));
  if (start === -1) return `Release ${version}`;

  const body = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (lines[i].startsWith("## ")) break;
    body.push(lines[i]);
  }
  const trimmed = body.join("\n").trim();
  return trimmed || `Release ${version}`;
}

if (import.meta.main || process.argv[1]?.endsWith("extract-release-notes.mjs")) {
  const [pkgDir, version] = process.argv.slice(2);
  if (!pkgDir || !version) {
    console.error("Uso: node scripts/extract-release-notes.mjs <pkgDir> <version>");
    process.exit(1);
  }
  console.log(extractNotes(pkgDir, version));
}
