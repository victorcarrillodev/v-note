import { lazy, Suspense, type ComponentProps } from "react";

const Impl = lazy(() => import("./ChartBlock").then((m) => ({ default: m.ChartBlock })));

/** El bloque se carga al ver el primer gráfico: el código de dibujo no pesa en el arranque (RNF-4, D-15). */
export const ChartBlock = (props: ComponentProps<typeof Impl>) => (
  <Suspense fallback={<div aria-busy="true" className="h-40 w-full rounded-[var(--radius-base)] border" />}>
    <Impl {...props} />
  </Suspense>
);
