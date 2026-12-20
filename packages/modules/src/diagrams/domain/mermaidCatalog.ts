// Catálogo Mermaid (spec 017, RF-12, RF-23): 12 familias, detección por cabecera, plantillas bilingües y fragmentos contextuales.
// TS puro: sin Mermaid ni DOM. Las cabeceras aceptan la forma estable y la `-beta`.

export const MERMAID_KINDS = ["flowchart", "sequence", "er", "gitGraph", "packet", "architecture", "gantt", "state", "class", "block", "sankey", "ishikawa"] as const;
export type MermaidKind = (typeof MERMAID_KINDS)[number];
export type MermaidLang = "es-MX" | "en";

/** Primera palabra de la primera línea significativa → familia. */
const HEADERS: Record<string, MermaidKind> = {
  flowchart: "flowchart", graph: "flowchart",
  sequenceDiagram: "sequence",
  erDiagram: "er",
  gitGraph: "gitGraph",
  packet: "packet", "packet-beta": "packet",
  architecture: "architecture", "architecture-beta": "architecture",
  gantt: "gantt",
  stateDiagram: "state", "stateDiagram-v2": "state",
  classDiagram: "class",
  block: "block", "block-beta": "block",
  sankey: "sankey", "sankey-beta": "sankey",
  ishikawa: "ishikawa", "ishikawa-beta": "ishikawa",
};

/** Familia del código por su cabecera; ignora líneas vacías, comentarios `%%` y el bloque `---` de configuración. `null` si no la reconoce. */
export function detectMermaidKind(code: string): MermaidKind | null {
  const lines = code.split(/\r?\n/);
  let i = 0;
  if (lines[0]?.trim() === "---") {
    i = lines.findIndex((l, k) => k > 0 && l.trim() === "---") + 1;
    if (i === 0) return null;
  }
  for (; i < lines.length; i++) {
    const l = lines[i]!.trim();
    if (l === "" || l.startsWith("%%")) continue;
    const word = l.split(/[\s:;{]/, 1)[0]!;
    return Object.hasOwn(HEADERS, word) ? HEADERS[word]! : null;
  }
  return null;
}

type Bilingual = Record<MermaidLang, string>;

// shortcut: plantillas escritas a mano, no validadas contra el analizador de Mermaid 12.3 (packet, architecture, block, sankey e ishikawa son las de más riesgo); el editor muestra el error de línea si alguna falla.
const TEMPLATES: Record<MermaidKind, Bilingual> = {
  flowchart: {
    "es-MX": "flowchart TD\n  A([Inicio]) --> B{¿Condición?}\n  B -- Sí --> C[Procesar]\n  B -- No --> D([Fin])\n  C --> D",
    en: "flowchart TD\n  A([Start]) --> B{Condition?}\n  B -- Yes --> C[Process]\n  B -- No --> D([End])\n  C --> D",
  },
  sequence: {
    "es-MX": "sequenceDiagram\n  participant C as Cliente\n  participant S as Servidor\n  C->>S: Petición HTTP\n  S-->>C: Respuesta 200",
    en: "sequenceDiagram\n  participant C as Client\n  participant S as Server\n  C->>S: HTTP request\n  S-->>C: 200 response",
  },
  er: {
    "es-MX": "erDiagram\n  ALUMNO ||--o{ INSCRIPCION : realiza\n  CURSO ||--o{ INSCRIPCION : tiene\n  ALUMNO {\n    int id PK\n    string nombre\n  }",
    en: "erDiagram\n  STUDENT ||--o{ ENROLLMENT : makes\n  COURSE ||--o{ ENROLLMENT : has\n  STUDENT {\n    int id PK\n    string name\n  }",
  },
  gitGraph: {
    "es-MX": "gitGraph\n  commit\n  branch funcion\n  checkout funcion\n  commit\n  checkout main\n  merge funcion",
    en: "gitGraph\n  commit\n  branch feature\n  checkout feature\n  commit\n  checkout main\n  merge feature",
  },
  packet: {
    "es-MX": "packet-beta\n  0-15: \"Puerto origen\"\n  16-31: \"Puerto destino\"\n  32-63: \"Número de secuencia\"",
    en: "packet-beta\n  0-15: \"Source port\"\n  16-31: \"Destination port\"\n  32-63: \"Sequence number\"",
  },
  architecture: {
    "es-MX": "architecture-beta\n  group nube(cloud)[Nube]\n  service api(server)[API] in nube\n  service bd(database)[Base de datos] in nube\n  api:R --> L:bd",
    en: "architecture-beta\n  group cloud(cloud)[Cloud]\n  service api(server)[API] in cloud\n  service db(database)[Database] in cloud\n  api:R --> L:db",
  },
  gantt: {
    "es-MX": "gantt\n  title Plan de estudio\n  dateFormat YYYY-MM-DD\n  section Unidad 1\n  Leer capítulo :a1, 2026-01-05, 3d\n  Ejercicios :after a1, 2d",
    en: "gantt\n  title Study plan\n  dateFormat YYYY-MM-DD\n  section Unit 1\n  Read chapter :a1, 2026-01-05, 3d\n  Exercises :after a1, 2d",
  },
  state: {
    "es-MX": "stateDiagram-v2\n  [*] --> Listo\n  Listo --> Ejecutando : despachar\n  Ejecutando --> Bloqueado : E/S\n  Bloqueado --> Listo : fin E/S\n  Ejecutando --> [*]",
    en: "stateDiagram-v2\n  [*] --> Ready\n  Ready --> Running : dispatch\n  Running --> Blocked : I/O\n  Blocked --> Ready : I/O done\n  Running --> [*]",
  },
  class: {
    "es-MX": "classDiagram\n  class Pila {\n    +push(x)\n    +pop()\n  }\n  class Lista\n  Pila <|-- Lista",
    en: "classDiagram\n  class Stack {\n    +push(x)\n    +pop()\n  }\n  class List\n  Stack <|-- List",
  },
  block: {
    "es-MX": "block-beta\n  columns 3\n  CPU Memoria Disco",
    en: "block-beta\n  columns 3\n  CPU Memory Disk",
  },
  sankey: {
    "es-MX": "sankey-beta\n\nIngresos,Ahorro,30\nIngresos,Gastos,70\nGastos,Renta,40",
    en: "sankey-beta\n\nIncome,Savings,30\nIncome,Expenses,70\nExpenses,Rent,40",
  },
  ishikawa: {
    "es-MX": "ishikawa-beta\n  Bajo rendimiento\n    Método\n      Sin repaso\n    Entorno\n      Ruido",
    en: "ishikawa-beta\n  Low performance\n    Method\n      No review\n    Environment\n      Noise",
  },
};

export const mermaidTemplate = (kind: MermaidKind, lang: MermaidLang): string => TEMPLATES[kind][lang];

export type MermaidSnippet = { id: string; insert: string };
const s = (id: string, insert: string): MermaidSnippet => ({ id, insert });

/** Fragmentos que tienen sentido en cada familia (la etiqueta visible es el propio `insert`). */
const SNIPPETS: Record<MermaidKind, MermaidSnippet[]> = {
  flowchart: [s("node", "  X[Paso]"), s("decision", "  X{¿Condición?}"), s("edge", "  A --> B"), s("labeledEdge", "  A -- texto --> B"), s("subgraph", "  subgraph Grupo\n    A\n  end")],
  sequence: [s("message", "  A->>B: mensaje"), s("reply", "  B-->>A: respuesta"), s("note", "  Note over A,B: nota"), s("loop", "  loop Cada segundo\n    A->>B: ping\n  end"), s("alt", "  alt Éxito\n    B-->>A: ok\n  else Error\n    B-->>A: error\n  end")],
  er: [s("oneToMany", "  A ||--o{ B : tiene"), s("oneToOne", "  A ||--|| B : es"), s("entity", "  A {\n    int id PK\n  }")],
  gitGraph: [s("commit", "  commit"), s("branch", "  branch nueva"), s("checkout", "  checkout main"), s("merge", "  merge nueva")],
  packet: [s("field", "  0-7: \"Campo\"")],
  architecture: [s("group", "  group g(cloud)[Grupo]"), s("service", "  service s(server)[Servicio]"), s("edge", "  a:R --> L:b")],
  gantt: [s("section", "  section Sección"), s("task", "  Tarea :t1, 2026-01-01, 2d"), s("after", "  Siguiente :after t1, 1d")],
  state: [s("transition", "  A --> B : evento"), s("start", "  [*] --> A"), s("end", "  A --> [*]"), s("composite", "  state Grupo {\n    [*] --> A\n  }")],
  class: [s("class", "  class Nombre {\n    +atributo\n    +metodo()\n  }"), s("inheritance", "  A <|-- B"), s("composition", "  A *-- B"), s("association", "  A --> B")],
  block: [s("columns", "  columns 2"), s("block", "  Bloque")],
  sankey: [s("flow", "Origen,Destino,10")],
  ishikawa: [s("cause", "    Causa"), s("subcause", "      Subcausa")],
};

export const mermaidSnippets = (kind: MermaidKind): MermaidSnippet[] => SNIPPETS[kind];
