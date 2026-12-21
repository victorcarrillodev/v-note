import { useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { SHAPES, type Shape } from "@vnote/modules/content";
import { Button, Input } from "@vnote/shared/design";
import { ShapeGlyph } from "./ShapeGlyph";

const ASIDE = "flex shrink-0 flex-col gap-2 overflow-y-auto bg-[var(--c-card)] p-2 text-[length:var(--text-ui-size)]";
const TITLE = "m-0 text-[length:var(--text-ui-small-size)] font-semibold text-[var(--c-text-muted)]";

/** Panel izquierdo de la vista ampliada (estilo diagrams.net): todas las figuras con buscador; clic o arrastre para insertarlas. */
export function ShapesPanel({ shapeName, onPointerDown, onPick }: { shapeName: (s: Shape) => string; onPointerDown: (s: Shape) => (e: ReactPointerEvent) => void; onPick: (s: Shape) => void }) {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const shown = SHAPES.filter((s) => shapeName(s).toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <aside aria-label={t("diagram.panelShapes")} data-diagram-panel="shapes" className={`${ASIDE} w-56 border-r border-[var(--c-border)]`}>
      <h3 className={TITLE}>{t("diagram.panelShapes")}</h3>
      <Input aria-label={t("diagram.searchShapes")} placeholder={t("diagram.searchShapes")} value={q} onChange={(e) => setQ(e.target.value)} />
      <div role="group" aria-label={t("diagram.panelShapes")} className="flex flex-col gap-0.5">
        {shown.map((s) => <Button key={s} variant="ghost" size="sm" data-panel-shape={s} aria-label={shapeName(s)} onPointerDown={onPointerDown(s)} onClick={() => onPick(s)} className="!h-8 !w-full !justify-start"><ShapeGlyph shape={s} /><span className="truncate">{shapeName(s)}</span></Button>)}
        {shown.length === 0 && <p className="m-0 text-[var(--c-text-muted)]">{t("diagram.noShapes")}</p>}
      </div>
    </aside>
  );
}

/** Panel derecho de la vista ampliada: el formato de lo seleccionado, o el del diagrama si no hay selección. */
export function FormatPanel({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <aside aria-label={t("diagram.panelFormat")} data-diagram-panel="format" className={`${ASIDE} w-64 border-l border-[var(--c-border)]`}>
      <h3 className={TITLE}>{title}</h3>
      {children}
    </aside>
  );
}
