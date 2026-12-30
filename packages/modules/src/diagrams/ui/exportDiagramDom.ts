// Parte de navegador de la exportación (spec 017, RF-32): sacar el SVG del lienzo, rasterizarlo y copiar el PNG.
import { LIGHT_BACKGROUND, PNG_SCALE, prepareSvgForExport, type ExportBackground } from "../application/exportDiagram";
import type { DiagramFileSaver } from "../ports/diagramPorts";

/** SVG de un elemento del lienzo como texto (sin tocar el documento). */
export const svgFromElement = (el: SVGSVGElement): string => new XMLSerializer().serializeToString(el);

/** Color del fondo del tema activo, para el fondo «tema actual». */
export function themeBackground(root: Element = document.documentElement): string {
  return getComputedStyle(root).getPropertyValue("--c-canvas").trim() || LIGHT_BACKGROUND;
}

/** Dibuja el SVG en un lienzo a `scale` y lo devuelve como PNG. */
export async function rasterizeSvg(svg: string, scale: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise<void>((resolve, reject) => { img.onload = () => resolve(); img.onerror = () => reject(new Error("No se pudo leer el SVG del diagrama")); img.src = url; });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("El navegador no permite dibujar la imagen");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo crear el PNG"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Copia el diagrama como PNG 2× al portapapeles; `false` si el navegador no lo permite. */
export async function copyDiagramPng(svg: string, background: ExportBackground, rasterize = rasterizeSvg): Promise<boolean> {
  const prepared = prepareSvgForExport(svg, background, themeBackground());
  if (!prepared.ok || typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) return false;
  try {
    const png = await rasterize(prepared.value, PNG_SCALE);
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
    return true;
  } catch {
    return false;
  }
}

const WINDOWS_RESERVED_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;
const safeFileName = (name: string): string => {
  const cleaned = name.replace(/[\\/:*?"<>|]/g, "_").replace(/[. ]+$/, "").trim() || "diagrama";
  return WINDOWS_RESERVED_NAME.test(cleaned) ? `_${cleaned}` : cleaned;
};

/** Descarga por el navegador cuando la plataforma no inyecta un `DiagramFileSaver`. */
export const browserDiagramSaver: DiagramFileSaver = {
  async save(name, data) {
    const url = URL.createObjectURL(data);
    const a = document.createElement("a");
    a.href = url;
    a.download = safeFileName(name);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL?.(url), 1000);
  },
};
