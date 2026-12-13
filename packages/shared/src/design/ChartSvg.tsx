import type { SVGProps } from "react";

/** Lienzo SVG de las gráficas (formas ya calculadas). El SVG en línea vive en `design/` para que el estándar lo controle. */
export function ChartSvg(props: SVGProps<SVGSVGElement>) {
  return <svg {...props} />;
}
