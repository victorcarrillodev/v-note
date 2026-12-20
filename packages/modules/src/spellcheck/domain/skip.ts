// S9 + Spec 016 (T-009): fragmentos técnicos que no se revisan (URLs, emails, @menciones,
// código inline, rutas Unix/Windows, comandos CLI sin backticks, flags, extensiones, versiones, hex, IPs, siglas).
import { tokenize, type Token } from "./tokenize";

const CLI_BINARIES =
  "git|npm|npx|pnpm|yarn|bun|bunx|node|deno|cargo|rustc|rustup|go|python3?|pip3?|uv|pytest|poetry|" +
  "docker|podman|kubectl|helm|terraform|ansible|ssh|scp|rsync|curl|wget|tar|unzip|grep|rg|find|sed|awk|" +
  "cat|ls|cd|pwd|mkdir|rm|cp|mv|chmod|chown|ln|touch|echo|export|env|source|which|kill|ps|top|htop|" +
  "systemctl|journalctl|service|apt|apt-get|dpkg|pacman|yay|dnf|yum|brew|winget|choco|scoop|flatpak|snap|" +
  "make|cmake|gcc|clang|java|javac|mvn|gradle|dotnet|gh|glab|vercel|netlify|supabase|prisma|tauri|vite|vitest|playwright|eslint|tsc";

const CLI_FLAG_BINARIES =
  "git|npm|npx|pnpm|yarn|bun|bunx|node|deno|cargo|rustc|rustup|go|python3?|pip3?|uv|" +
  "docker|podman|kubectl|helm|terraform|ssh|scp|rsync|curl|wget|tar|grep|rg|find|sed|awk|" +
  "ls|cd|mkdir|rm|cp|mv|chmod|chown|systemctl|journalctl|apt|apt-get|pacman|dnf|brew|" +
  "make|cmake|gh|tauri|vite|vitest|playwright|tsc";

const CLI_SUBCOMMANDS =
  "install|ci|add|remove|uninstall|update|upgrade|run|test|typecheck|lint|build|dev|start|stop|restart|reload|" +
  "status|enable|disable|init|create|clone|pull|push|fetch|merge|rebase|checkout|switch|branch|commit|stash|" +
  "reset|diff|log|tag|remote|worktree|cherry-pick|bisect|exec|logs|ps|images|compose|get|describe|apply|delete|" +
  "rollout|port-forward|check|clippy|fmt|bench|doc|publish|clean|search|list|info|outdated|audit|login|logout|" +
  "auth|pr|issue|repo";

const FILE_EXTS =
  "tsx?|jsx?|mjs|cjs|jsonc?|ya?ml|toml|rs|py|go|rb|php|java|kt|swift|c|cc|cpp|h|hpp|cs|sql|sqlite3?|db|" +
  "sh|bash|zsh|ps1|bat|cmd|md|mdx|html?|s?css|less|vue|svelte|astro|wasm|proto|graphql|gql|dockerfile|lock|" +
  "env|ini|cfg|conf|xml|csv|tsv|log|txt|pdf|png|jpe?g|gif|webp|svg|ico|zip|tar|gz|tgz|bz2|xz|7z|deb|rpm|" +
  "apk|dmg|msi|exe|appimage";

const PROTECTED: RegExp[] = [
  /`[^`]*`/g,
  /\b(?:https?:\/\/|wss?:\/\/|ftp:\/\/|file:\/\/|www\.)[^\s<>"')\]]+/gi,
  /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g,
  /@[\w.-]+/g,
  // Rutas Unix y relativas
  /(?:^|(?<=[\s("«“'\[=:]))(?:~\/|\.\.?\/|\/[\w.-]+\/)[\w./-]*/gm,
  /(?:^|(?<=[\s("«“'\[=:]))\/(?:etc|tmp|var|usr|bin|sbin|opt|dev|proc|sys|home|root|mnt|srv|lib|boot)\b[\w./-]*/gm,
  // Rutas Windows
  /\b[A-Za-z]:\\[^\s<>"')\].,;!?]*/g,
  /\\\\[\w.-]+\\[^\s<>"')\].,;!?]*/g,
  // Extensiones sueltas (nunca precedidas por letra para no romper «fin.Luego»)
  /(?:^|(?<=[\s("«“'\[/]))\.[a-zA-Z][\w.]{0,12}\b/g,
  // Nombres de archivo con extensión técnica conocida
  new RegExp(`\\b[\\w][\\w.-]*\\.(?:${FILE_EXTS})\\b`, "gi"),
  // Flags CLI
  /(?:^|(?<=[\s("«“'\[]))--?[a-zA-Z][\w-]*/g,
  // Versiones, IPs y hex
  /\bv?\d+\.\d+(?:\.\d+)*(?:-[\w.]+)?(?:\+[\w.]+)?\b/gi,
  /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d+)?\b/g,
  /(?:^|(?<=[\s("«“'\[]))(?:[0-9a-fA-F]{1,4}:){2,7}[0-9a-fA-F]{0,4}\b|::1\b/g,
  /\b0x[0-9a-fA-F_]+\b/g,
  /(?:^|(?<=[\s("«“'\[:]))#[0-9a-fA-F]{3,8}\b/g,
  // Comandos sin backticks (R10)
  new RegExp(`^[ \\t]*[$>][ \\t]+(?:sudo[ \\t]+)?(?:${CLI_BINARIES})\\b[^\\n]*`, "gm"),
  new RegExp(`\\b(?:${CLI_FLAG_BINARIES})(?:[ \\t]+--?[a-zA-Z0-9][\\w-]*)+(?:[ \\t]+(?:--?[\\w-]+|[\\w./:@=-]*[\\d/_.-][\\w./:@=-]*))*`, "g"),
  new RegExp(`\\b(?:sudo[ \\t]+)?(?:git|npm|npx|pnpm|yarn|bun|cargo|rustup|go|pip3?|uv|poetry|docker|podman|kubectl|helm|terraform|systemctl|apt|apt-get|pacman|dnf|brew|winget|choco|gh|tauri|vitest|playwright)[ \\t]+(?:${CLI_SUBCOMMANDS})\\b(?:[ \\t]+(?:--?[\\w-]+|[\\w./:@=-]*[\\d/_.-][\\w./:@=-]*))*`, "g"),
];

export function protectedSpans(text: string): Array<[number, number]> {
  return PROTECTED.flatMap((re) =>
    Array.from(text.matchAll(re), (m): [number, number] => [m.index, m.index + m[0].length]),
  );
}

export function overlapsProtected(
  start: number,
  end: number,
  spans: ReadonlyArray<readonly [number, number]>,
): boolean {
  return spans.some(([s, e]) => start < e && s < end);
}

export function shouldSkip(word: string): boolean {
  return word.length < 2
    || /[\p{N}_]/u.test(word)        // dígitos o snake_case
    || /\p{Ll}\p{Lu}/u.test(word)    // camelCase / CamelCase / iPhone
    || /^\p{Lu}{2,6}$/u.test(word);  // siglas cortas de hasta 6 letras
}

export function checkableWords(text: string): Token[] {
  const spans = protectedSpans(text);
  return tokenize(text).filter((t) => !shouldSkip(t.text) && !overlapsProtected(t.start, t.end, spans));
}
