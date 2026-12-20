// API pública del módulo assistant (spec 015, RF-25, RF-26). Los demás módulos y las apps solo importan desde aquí.
export type * from "./ports/AiProvider";
export * from "./domain/settings";
export * from "./application/assistant";
export * from "./application/providers";
export * from "./i18n/es-MX";
export * from "./i18n/en";
