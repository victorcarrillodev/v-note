// Exportación individual de un diagrama (spec 017, RF-32): SVG o PNG 2× con fondo elegible. Solo puertos: el SVG lo
// aporta quien llama y el rasterizado y el guardado los inyecta la UI (`exportDiagramDom.ts`) y la plataforma.
import { appError, err, ok, type Result } from "@vnote/shared";
import type { DiagramFileSaver } from "../ports/diagramPorts";

export const EXPORT_BACKGROUNDS = ["theme", "light", "transparent"] as const;
export type ExportBackground = (typeof EXPORT_BACKGROUNDS)[number];
/** Color del fondo «claro para impresión». */
export const LIGHT_BACKGROUND = "#ffffff";
export const PNG_SCALE = 2;

export type Rasterize = (svg: string, scale: number) => Promise<Blob>;

const SVG_OPEN = /<svg\b[^>]*>/;

/** SVG listo para salir de la app: con `xmlns`, ancho y alto explícitos y, salvo «transparente», un rectángulo de fondo. */
export function prepareSvgForExport(svg: string, background: ExportBackground, themeColor: string): Result<string> {
  const open = SVG_OPEN.exec(svg);
  if (!open) return err(appError("INVALID", "El diagrama no tiene un SVG válido"));
  const vb = /viewBox="\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/.exec(open[0]);
  let tag = open[0];
  if (!/\sxmlns=/.test(tag)) tag = tag.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"');
  if (vb) {
    tag = tag.replace(/\s(width|height)="[^"]*"/g, "").replace(/>$/, ` width="${vb[3]}" height="${vb[4]}">`);
  }
  const fill = background === "light" ? LIGHT_BACKGROUND : background === "theme" ? themeColor : null;
  const rect = fill && vb ? `<rect x="${vb[1]}" y="${vb[2]}" width="${vb[3]}" height="${vb[4]}" fill="${fill.replace(/"/g, "")}"/>` : "";
  return ok(svg.replace(open[0], tag + rect));
}

/** Nombre de archivo a partir del título (sin caracteres que los sistemas rechazan). */
export function exportFileName(title: string | undefined, ext: "svg" | "png"): string {
  const base = (title ?? "").normalize("NFC").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${base || "diagrama"}.${ext}`;
}

/** Guarda el diagrama como SVG o PNG 2×; los fallos llegan como `Result` para avisar sin romper la página. */
export async function exportDiagram(
  input: { svg: string; title?: string; format: "svg" | "png"; background: ExportBackground; themeColor: string },
  deps: { saver: DiagramFileSaver; rasterize: Rasterize },
): Promise<Result<string>> {
  const prepared = prepareSvgForExport(input.svg, input.background, input.themeColor);
  if (!prepared.ok) return prepared;
  const name = exportFileName(input.title, input.format);
  try {
    const blob = input.format === "svg" ? new Blob([prepared.value], { type: "image/svg+xml" }) : await deps.rasterize(prepared.value, PNG_SCALE);
    await deps.saver.save(name, blob);
    return ok(name);
  } catch (e) {
    return err(appError("INVALID", e instanceof Error ? e.message : String(e)));
  }
}
