/** Lenguajes que se pueden ejecutar dentro de la aplicación. */
export type RunnableLanguage = "javascript" | "typescript" | "sql" | "json" | "yaml" | "xml" | "html" | "markdown" | "css" | "python" | "bash" | "rust" | "go" | "java" | "cpp" | "php";

export type RunOptions = {
  /** Tiempo máximo de ejecución (ms). */
  timeoutMs?: number;
  /** Tope de texto de salida (caracteres); lo que sobra se descarta con un aviso. */
  maxOutputChars?: number;
  /** Tope de memoria del intérprete (solo JavaScript; Python se limita por tiempo). */
  memoryBytes?: number;
  /** Entrada estándar (una línea por cada lectura de `input()`/`stdin`). */
  stdin?: string;
  /** Habilita captura interactiva de `input()` sin error para pedir el dato en consola. */
  interactiveInput?: boolean;
  /** Semilla estable de `random` entre turnos de una misma sesión interactiva. */
  randomSeed?: number;
};

export type RunResult = {
  ok: boolean;
  stdout: string;
  stderr: string;
  /** Valor de la última expresión, ya como texto. */
  value?: string;
  /** Detalle técnico del intérprete (excepción, mensaje de Python…), tal cual. Si hay `errorKey`, es solo el detalle de ese aviso. */
  error?: string;
  /** Fallo propio de la ejecución (no del código): la interfaz lo traduce y le añade `error` como detalle. */
  errorKey?: "start" | "crashed" | "silent" | "pythonLoad" | "missingTool";
  timedOut?: boolean;
  /** La persona detuvo la ejecución. */
  cancelled?: boolean;
  /** La salida superó el tope y se detuvo la ejecución. */
  truncated?: boolean;
  /** Límite de tiempo (ms) que se agotó, para mostrarlo traducido. */
  limitMs?: number;
  /** Vista previa en HTML ya saneado (HTML y Markdown): se muestra en un marco aislado, sin scripts ni red. */
  html?: string;
  /** El programa intentó leer entrada estándar y no había datos suficientes (p. ej. `input()` en Python). */
  needsInput?: boolean;
  /** Texto del prompt pasado a `input(prompt)` cuando faltó una línea de entrada. */
  inputPrompt?: string;
  /** Código de salida del programa (lenguajes nativos). */
  exitCode?: number;
  /** Duración total (ms). */
  ms: number;
};

/** Fases que el Worker comunica mientras trabaja. */
export type RunPhase = "loading" | "running";

/** Mensajes entre la aplicación y el Worker del intérprete. */
export type RunRequest = { id: number; lang: RunnableLanguage; code: string; opts: RunOptions };
export type RunMessage = { id: number; phase: RunPhase } | { id: number; result: RunResult };
