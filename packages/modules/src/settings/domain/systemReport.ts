/** RF-10: diagnóstico del equipo para reportar fallos. Nunca lleva datos de la persona (rutas, notas, cuentas). */
export type SystemInfo = {
  app: string;
  version: string;
  /** Sistema operativo (p. ej. linux, windows) o el user agent en web. */
  os: string;
  /** Motor web (WebKitGTK, WebView2, navegador…). */
  engine: string;
  /** Sesión gráfica (wayland, x11) o null si no aplica. */
  session: string | null;
  /** Banderas de renderizado relevantes, p. ej. WEBKIT_DISABLE_DMABUF_RENDERER. */
  flags: Record<string, string>;
};

/** Texto plano para copiar (RF-11). Las etiquetas van en inglés a propósito: el informe se pega en reportes de fallos. */
export function formatReport(info: SystemInfo): string {
  const flags = Object.entries(info.flags)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join(", ");
  return [`App: ${info.app} ${info.version}`, `OS: ${info.os}`, `Engine: ${info.engine}`, `Session: ${info.session ?? "-"}`, `Flags: ${flags || "-"}`].join("\n");
}
