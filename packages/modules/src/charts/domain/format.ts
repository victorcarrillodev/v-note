/** Número legible según el idioma de la app (RF-11.2); abrevia con k/M cuando el eje lo pide. */
export function makeFormatter(lang: string): { num: (n: number) => string; compact: (n: number) => string; date: (d: Date) => string } {
  const loc = lang.startsWith("en") ? "en-US" : "es-MX";
  const nf = new Intl.NumberFormat(loc, { maximumFractionDigits: 2 });
  const cf = new Intl.NumberFormat(loc, { notation: "compact", maximumFractionDigits: 1 });
  const df = new Intl.DateTimeFormat(loc, { dateStyle: "medium", timeZone: "UTC" });
  return { num: (n) => nf.format(n), compact: (n) => (Math.abs(n) >= 10000 ? cf.format(n) : nf.format(n)), date: (d) => df.format(d) };
}
export type Formatter = ReturnType<typeof makeFormatter>;
