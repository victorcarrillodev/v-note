// Variantes de corrección soportadas (S3). El código es el de la variante regional.
export const LANGUAGES = ["es-MX", "es-ES", "en-US", "en-GB"] as const;
export type Language = (typeof LANGUAGES)[number];
