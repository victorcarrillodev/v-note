// T-010 (Spec 016): vocabulario técnico integrado (CS, redes, SO, BD, cloud, matemáticas)
// y reconocedor morfológico de Spanglish técnico conjugado (-ear, -ar, -izar).
import { normalizeWord } from "./wordList";
import { editDistance } from "./rankSuggestions";

export const TECH_TERMS: ReadonlySet<string> = new Set([
  // Ingeniería de software y programación
  "backend", "frontend", "fullstack", "middleware", "microservice", "microservices", "monorepo",
  "repository", "repositories", "repo", "repos", "commit", "commits", "branch", "branches",
  "merge", "merges", "rebase", "cherry", "stash", "diff", "diffs", "pull", "push", "fork", "forks",
  "clone", "webhook", "webhooks", "endpoint", "endpoints", "payload", "payloads", "schema", "schemas",
  "runtime", "compiler", "编译器", "transpiler", "bundler", "linter", "formatter", "debugger",
  "breakpoint", "breakpoints", "stacktrace", "traceback", "heap", "stack", "queue", "deque", "trie",
  "hashmap", "hashtable", "bitmask", "regex", "regexp", "parser", "lexer", "tokenizer", "bytecode",
  "opcode", "callback", "callbacks", "promise", "promises", "async", "await", "closure", "closures",
  "currying", "memoization", "immutable", "mutability", "concurrency", "deadlock", "livelock",
  "mutex", "semaphore", "spinlock", "coroutine", "coroutines", "goroutine", "goroutines",
  "refactor", "refactoring", "boilerplate", "scaffolding", "hotfix", "rollback", "rollout",
  "deploy", "deployment", "deployments", "staging", "release", "releases", "changelog", "roadmap",
  "backlog", "sprint", "scrum", "kanban", "workaround", "tradeoff", "benchmark", "benchmarks",
  "profiler", "profiling", "telemetry", "observability", "logging", "logger", "tracing",
  "sandbox", "sandboxing", "polyfill", "polyfills", "hydration", "rendering", "rerender",
  "memo", "dropdown", "tooltip", "modal", "sidebar", "toolbar", "navbar", "checkbox", "toggle",
  "placeholder", "tooltip", "pagination", "debounce", "throttle", "throttling", "serialization",
  "deserialization", "authentication", "authorization", "configuration", "validation", "migration",
  "migrations", "pagination", "middleware", "plugin", "plugins", "addon", "addons", "adapter",
  "adapters", "port", "ports", "interface", "interfaces", "enum", "enums", "struct", "structs",
  "tuple", "tuples", "boolean", "booleans", "integer", "integers", "float", "double", "bigint",
  "varchar", "nvarchar", "nullable", "readonly", "const", "constexpr", "lambda", "lambdas",
  "decorator", "decorators", "annotation", "annotations", "metadata", "reflection", "generics",
  "mixin", "mixins", "singleton", "factory", "observer", "strategy", "facade", "proxy", "gateway",
  "broker", "worker", "workers", "serviceworker", "webworker", "websocket", "websockets",
  "longpolling", "streaming", "buffering", "batching", "caching", "cache", "caches", "cached",
  "invalidation", "eviction", "ttl", "lru", "lfu", "fifo", "lifo",
  // Frameworks, lenguajes y herramientas
  "typescript", "javascript", "ecmascript", "nodejs", "bun", "deno", "python", "golang", "rust",
  "kotlin", "swift", "scala", "elixir", "clojure", "haskell", "ocaml", "erlang", "julia", "matlab",
  "react", "reactjs", "nextjs", "nuxtjs", "vuejs", "angular", "svelte", "sveltekit", "solidjs",
  "astro", "remix", "vite", "vitest", "webpack", "esbuild", "rollup", "turbopack", "playwright",
  "cypress", "jest", "storybook", "tailwind", "tailwindcss", "sass", "scss", "postcss", "mantine",
  "radix", "shadcn", "zustand", "redux", "mobx", "tanstack", "blocknote", "prosemirror", "tiptap",
  "codemirror", "monaco", "tauri", "electron", "flutter", "capacitor", "prisma", "drizzle",
  "sequelize", "typeorm", "mongoose", "sqlalchemy", "hibernate", "django", "fastapi", "flask",
  "express", "fastify", "nestjs", "springboot", "laravel", "symfony", "rubyonrails", "phoenix",
  "graphql", "apollo", "trpc", "swagger", "openapi", "postman", "insomnia", "eslint", "prettier",
  "biome", "husky", "lint", "linter", "linters", "linting", "nspell", "hunspell", "harper",
  "languagetool", "wasm", "webassembly", "emscripten", "pyodide", "quickjs", "latex", "katex",
  "mathjax", "mermaid", "markdown", "mdx", "yaml", "toml", "json", "jsonl", "jsonc", "xml", "csv",
  "tsv", "svg", "webgl", "webgpu", "canvas", "ffmpeg", "imagemagick", "github", "gitlab", "bitbucket",
  "jira", "linear", "notion", "obsidian", "figma", "vscode", "neovim", "vim", "emacs", "tmux",
  "zsh", "bash", "powershell", "systemd", "crontab", "homebrew", "apt", "pacman", "winget",
  // Sistemas operativos y arquitectura
  "kernel", "syscalls", "syscall", "userspace", "kernelspace", "bootloader", "firmware", "uefi",
  "bios", "hypervisor", "virtualization", "container", "containers", "containerization", "cgroup",
  "cgroups", "namespace", "namespaces", "inode", "inodes", "symlink", "symlinks", "hardlink",
  "mountpoint", "filesystem", "filesystems", "ext4", "btrfs", "zfs", "ntfs", "apfs", "tmpfs",
  "swap", "paging", "segmentation", "thrashing", "scheduler", "preemptive", "thread", "threads",
  "multithreading", "multiprocessing", "pipeline", "pipelining", "superscalar", "branching",
  "microarchitecture", "registers", "endianness", "alignment", "allocator", "malloc", "calloc",
  "realloc", "deallocator", "garbage", "refcount", "ownership", "borrow", "lifetime", "lifetimes",
  "ubuntu", "debian", "fedora", "archlinux", "alpine", "nixos", "linux", "macos", "windows",
  "android", "ios", "wayland", "xorg", "webkit", "webkitgtk", "chromium", "webview",
  // Redes y seguridad
  "localhost", "loopback", "subnet", "subnets", "subnetting", "netmask", "cidr", "ipv4", "ipv6",
  "router", "routers", "routing", "switch", "switches", "firewall", "firewalls", "iptables",
  "nftables", "nat", "vlan", "vlans", "vpn", "wireguard", "openvpn", "proxy", "proxies", "reverse",
  "loadbalancer", "nginx", "caddy", "traefik", "haproxy", "cloudflare", "dns", "dhcp", "http",
  "https", "http2", "http3", "quic", "tcp", "udp", "icmp", "arp", "bgp", "ospf", "tls", "ssl",
  "mtls", "ssh", "sftp", "ftp", "smtp", "imap", "pop3", "ldap", "saml", "oauth", "openid", "oidc",
  "jwt", "jwks", "csrf", "xsrf", "xss", "ssrf", "sqli", "idor", "cors", "csp", "hsts", "rbac",
  "abac", "mfa", "totp", "passkey", "passkeys", "webauthn", "bcrypt", "scrypt", "argon2", "pbkdf2",
  "sha256", "sha512", "hmac", "aes", "rsa", "ecdsa", "ed25519", "x509", "pem", "keystore",
  "keyring", "keychain", "ciphertext", "plaintext", "nonce", "salt", "entropy", "checksum",
  "checksums", "digest", "fingerprint", "phishing", "malware", "ransomware", "exploit", "payload",
  "pentest", "pentesting", "fuzzing", "sandbox", "zero", "ratelimit", "backoff", "idempotent",
  "idempotency", "heartbeat", "keepalive", "handshake", "latency", "throughput", "bandwidth",
  "jitter", "packet", "packets", "socket", "sockets", "datagram", "multicast", "unicast", "anycast",
  // Bases de datos y almacenamiento
  "sql", "nosql", "postgresql", "postgres", "mysql", "mariadb", "sqlite", "oracle", "mssql",
  "mongodb", "mongo", "redis", "memcached", "cassandra", "dynamodb", "firestore", "supabase",
  "planetscale", "neon", "cockroachdb", "clickhouse", "duckdb", "elasticsearch", "opensearch",
  "meilisearch", "algolia", "pinecone", "qdrant", "weaviate", "milvus", "neo4j", "influxdb",
  "timescaledb", "indexeddb", "localstorage", "sessionstorage", "opfs", "bucket", "buckets",
  "blob", "blobs", "shard", "shards", "sharding", "replica", "replicas", "replication", "failover",
  "quorum", "acid", "mvcc", "wal", "checkpoint", "checkpoints", "btree", "lsm", "fulltext",
  "fts5", "upsert", "upserts", "subquery", "subqueries", "join", "joins", "inner", "outer",
  "groupby", "orderby", "having", "distinct", "truncate", "vacuum", "explain", "analyze",
  "deadlock", "lock", "locks", "transaction", "transactions", "rollback", "savepoint", "cursor",
  "cursors", "trigger", "triggers", "stored", "view", "views", "materialized", "index", "indexes",
  "dataset", "datasets", "dataframe", "dataframes", "parquet", "avro", "protobuf", "grpc",
  "etl", "elt", "oltp", "olap", "warehouse", "lakehouse", "datamart", "normalization",
  // Cloud, DevOps y contenedores
  "kubernetes", "k8s", "helm", "kustomize", "istio", "envoy", "docker", "dockerfile", "compose",
  "podman", "containerd", "buildkit", "registry", "cluster", "clusters", "node", "nodes", "pod",
  "pods", "namespace", "ingress", "egress", "daemonset", "statefulset", "replicaset", "cronjob",
  "cronjobs", "configmap", "secret", "secrets", "volume", "volumes", "persistent", "terraform",
  "opentofu", "ansible", "pulumi", "cloudformation", "vagrant", "packer", "aws", "azure", "gcp",
  "vercel", "netlify", "flyio", "railway", "render", "heroku", "digitalocean", "linode", "hetzner",
  "serverless", "lambda", "edge", "cdn", "kafka", "rabbitmq", "nats", "pubsub", "prometheus",
  "grafana", "loki", "tempo", "jaeger", "opentelemetry", "sentry", "datadog", "newrelic",
  "kibana", "logstash", "fluentd", "jenkins", "circleci", "githubactions", "argocd", "fluxcd",
  "sonarqube", "devsecops", "gitops", "finops", "sre", "uptime", "downtime", "runbook", "playbook",
  "postmortem", "canary", "bluegreen", "autofix", "autoscale", "autoscaling",
  // IA, ML y ciencia de datos
  "llm", "llms", "transformer", "transformers", "attention", "embedding", "embeddings", "vector",
  "vectors", "rag", "finetuning", "pretraining", "tokenization", "tokenizer", "logits", "softmax",
  "sigmoid", "relu", "tanh", "backpropagation", "gradient", "overfitting", "underfitting",
  "dropout", "hyperparameter", "hyperparameters", "epoch", "epochs", "batch", "batches", "tensor",
  "tensors", "pytorch", "tensorflow", "keras", "onnx", "huggingface", "ollama", "langchain",
  "llamaindex", "openai", "anthropic", "gemini", "claude", "mistral", "llama", "whisper",
  "inference", "quantization", "distillation", "prompt", "prompts", "prompting", "fewshot",
  "zeroshot", "halucination", "hallucination", "benchmark", "perplexity", "cosine",
  // Matemáticas y lógica computacional
  "eigenvalue", "eigenvalues", "eigenvector", "eigenvectors", "jacobian", "hessian", "laplacian",
  "fourier", "laplace", "bayesian", "markov", "poisson", "gaussian", "bernoulli", "binomial",
  "covariance", "correlation", "variance", "skewness", "kurtosis", "quantile", "quantiles",
  "percentile", "percentiles", "boxplot", "histogram", "scatterplot", "heatmap", "regression",
  "interpolation", "extrapolation", "heuristic", "heuristics", "bijection", "isomorphism",
  "homomorphism", "modulo", "cardinality", "asymptotic", "amortized", "npcomplete", "nphard",
  "polynomial", "logarithmic", "exponential", "combinatorics", "permutation", "permutations",
  "recurrence", "fibonacci", "dijkstra", "kruskal", "prim", "bellman", "floyd", "warshall",
  "toposort", "backtracking", "greedy", "memoize", "tabulation", "knapsack", "determinant",
  // Términos en inglés frecuentes en notas técnicas de estudio
  "bug", "bugs", "bugfix", "fix", "fixes", "feature", "features", "issue", "issues", "ticket",
  "tickets", "review", "reviews", "feedback", "checklist", "workflow", "workflows", "override",
  "overrides", "fallback", "fallbacks", "default", "defaults", "config", "configs", "settings",
  "props", "state", "hook", "hooks", "helper", "helpers", "utils", "mock", "mocks", "stub",
  "stubs", "spy", "spies", "fixture", "fixtures", "snapshot", "snapshots", "assertion",
  "assertions", "coverage", "timeout", "timeouts", "retry", "retries", "offset", "offsets",
  "payload", "header", "headers", "footer", "banner", "widget", "widgets", "badge", "chip",
  "chips", "slug", "slugs", "uuid", "ulid", "nanoid", "cron", "sync", "async", "offline",
  "online", "realtime", "localhost", "login", "logout", "signin", "signup", "onboarding",
  "dashboard", "analytics", "billing", "webhook", "api", "apis", "sdk", "cli", "gui", "tui",
  "ui", "ux", "dx", "qa", "ci", "cd", "devops", "secops", "sql", "orm", "odm", "dto", "dao",
  "mvc", "mvvm", "mvp", "cqrs", "ddd", "tdd", "bdd", "solid", "dry", "kiss", "yagni", "crud",
  "rest", "restful", "soap", "rpc", "jsonrpc", "sse", "cors", "csrf", "html", "css", "dom",
  "ssr", "csr", "ssg", "isr", "pwa", "spa", "mpa", "seo", "a11y", "i18n", "l10n", "rtl", "ltr",
  "utf8", "utf16", "ascii", "unicode", "base64", "hex", "binary", "octal", "semver", "regex",
  // Algunos verbos/sustantivos técnicos hispanizados frecuentes
  "logear", "logearse", "loguear", "loguearse", "desloguear", "desloguearse",
  "hashear", "hasheado", "cachear", "cacheado", "mockear", "mockeado", "parsear", "parseado",
  "commitear", "commiteado", "pushear", "pusheado", "pullear", "pulleado", "deployar", "deployado",
  "deployear", "deployeado", "debuggear", "debuggeado", "debuguear", "debugueado",
  "refactorizar", "refactorizado", "renderizar", "renderizado", "dockerizar", "dockerizado",
  "serializar", "serializado", "deserializar", "deserializado", "tokenizar", "tokenizado",
  "virtualizar", "virtualizado", "memoizar", "memoizado", "spanglish", "front", "back", "dev",
  "devs", "prod", "preprod", "qa", "sprint", "sprints", "standup", "retro", "daily",
]);

// Quitar la entrada no latina que se coló por seguridad si existe
const EAR_STEMS = [
  "debugg", "debugu", "debug", "push", "pull", "committ", "commit", "deploy", "logu", "deslogu",
  "hash", "pars", "mock", "fetch", "cach", "build", "merg", "fork", "track", "script", "pingu",
  "test", "lint", "bundl", "map", "bind", "hook", "patch", "scrap", "stream", "reboot", "boot",
  "reset", "click", "cliqu", "scroll", "link", "tagg", "tagu", "flagg", "flagu", "hack", "crack",
  "spoof", "sniff", "fuzz", "dump", "flush", "poll", "shard", "seed", "wrapp", "wrap", "cast",
  "fix", "rebas", "stash", "branch", "releas", "chequ", "clon", "bypas", "format", "profil",
  "scaff", "strik", "switch", "upgrad", "downgrad", "tun", "pinn", "unpinn",
];

const AR_STEMS = ["deploy", "desdeploy"];

const IZAR_STEMS = [
  "refactor", "render", "docker", "token", "memo", "container", "virtual", "serial", "deserial",
  "sanit", "normal", "parametr", "vector", "parallel", "paralel", "atom", "optim", "modern",
  "prior", "sincron", "synchron", "inicial", "final",
];

const CLITICS = "(?:me|te|se|nos|os|lo|la|los|las|le|les|(?:me|te|se|nos)(?:lo|la|los|las))";

const EAR_ENDINGS =
  "(?:ear|eando|eado|eada|eados|eadas|" +
  "eo|eas|ea|eamos|eáis|ean|" +
  "eaba|eabas|eabamos|eábamos|eaban|" +
  "eé|easte|eó|earon|" +
  "earé|earás|eará|earemos|earéis|earán|" +
  "earía|earías|earíamos|earían|" +
  "ee|ees|eemos|eéis|een|" +
  "eara|earas|eáramos|earan|ease|eases|eásemos|easen|" +
  `ear${CLITICS}|eándo${CLITICS}|eá${CLITICS}|eálo|eála|eálos|eálas)`;

const AR_ENDINGS =
  "(?:ar|ando|ado|ada|ados|adas|" +
  "o|as|a|amos|áis|an|" +
  "aba|abas|ábamos|aban|" +
  "é|aste|ó|aron|" +
  "aré|arás|ará|aremos|aréis|arán|" +
  "aría|arías|aríamos|arían|" +
  "e|es|emos|éis|en|" +
  "ara|aras|áramos|aran|ase|ases|ásemos|asen|" +
  `ar${CLITICS}|ándo${CLITICS})`;

const IZAR_ENDINGS =
  "(?:izar|izando|izado|izada|izados|izadas|" +
  "izo|izas|iza|izamos|izáis|izan|" +
  "izaba|izabas|izábamos|izaban|" +
  "icé|izaste|izó|izaron|" +
  "izaré|izarás|izará|izaremos|izaréis|izarán|" +
  "izaría|izarías|izaríamos|izarían|" +
  "ice|ices|icemos|icéis|icen|" +
  "izara|izaras|izáramos|izaran|izase|izases|izásemos|izasen|" +
  `izar${CLITICS}|izándo${CLITICS})`;

const SPANGLISH_RE = new RegExp(
  `^(?:(?:${EAR_STEMS.join("|")})${EAR_ENDINGS}|(?:${AR_STEMS.join("|")})${AR_ENDINGS}|(?:${IZAR_STEMS.join("|")})${IZAR_ENDINGS})$`,
  "u",
);

/** Reconoce conjugaciones regulares de Spanglish técnico en -ear, -ar e -izar (con o sin pronombres enclíticos). */
export function isSpanglishTechVerb(word: string): boolean {
  const norm = normalizeWord(word);
  if (norm.length < 4) return false;
  return SPANGLISH_RE.test(norm);
}

/** Indica si una palabra pertenece al vocabulario técnico o es un verbo Spanglish conjugado. */
export function isTechWord(word: string): boolean {
  const norm = normalizeWord(word);
  if (!norm) return false;
  return TECH_TERMS.has(norm) || isSpanglishTechVerb(norm);
}

/** Devuelve términos técnicos candidatos cercanos (distancia Damerau-Levenshtein <= 2). */
export function suggestTechWords(word: string): string[] {
  const norm = normalizeWord(word);
  if (norm.length < 4) return [];
  const scored: Array<{ term: string; dist: number }> = [];
  for (const term of TECH_TERMS) {
    if (term.length < 4 || term === norm) continue;
    if (Math.abs(term.length - norm.length) > 2) continue;
    if (term[0] !== norm[0] && term.slice(0, 2) !== norm.slice(0, 2)) continue;
    const dist = editDistance(norm, term);
    if (dist <= 2) scored.push({ term, dist });
  }
  scored.sort((a, b) => a.dist - b.dist || a.term.length - b.term.length);
  return scored.slice(0, 5).map((x) => x.term);
}
