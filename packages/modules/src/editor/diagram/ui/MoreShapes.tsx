import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SHAPES, type Shape } from "@vnote/modules/content";
import { Button, Icon, Input, Popover } from "@vnote/shared/design";
import { ShapeGlyph } from "./ShapeGlyph";

/** Atajos de una tecla (spec 017, RF-28) que insertan la figura; las demás letras de la barra (V, H) son herramientas de la propia barra. */
export const SHAPE_KEYS: Record<string, Shape> = { r: "process", d: "decision", o: "terminator", t: "freeText", c: "container", g: "cylinder", s: "server", u: "person" };
const LAST_KEY = "vnote.diagram.lastShape";
export const lastShape = (): Shape | null => { try { const v = localStorage.getItem(LAST_KEY); return v && (SHAPES as readonly string[]).includes(v) ? (v as Shape) : null; } catch { return null; } };

/** «Más figuras ▾»: todas las figuras con buscador; recuerda la última elegida y la ofrece en la barra. */
export function MoreShapes({ shapeName, onPick }: { shapeName: (s: Shape) => string; onPick: (s: Shape) => void }) {
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const shown = SHAPES.filter((s) => shapeName(s).toLowerCase().includes(q.trim().toLowerCase()));
  const pick = (s: Shape) => { try { localStorage.setItem(LAST_KEY, s); } catch { /* sin almacenamiento */ } setOpen(false); onPick(s); };
  return (
    <Popover open={open} onOpenChange={setOpen} trigger={<Button variant="ghost" size="sm" aria-label={t("diagram.moreShapes")} data-more-shapes=""><Icon name="expand" />{t("diagram.moreShapes")}</Button>}>
      <div className="flex w-60 flex-col gap-2">
        <Input aria-label={t("diagram.searchShapes")} placeholder={t("diagram.searchShapes")} value={q} onChange={(e) => setQ(e.target.value)} />
        <div role="group" aria-label={t("diagram.moreShapes")} className="flex max-h-64 flex-col gap-1 overflow-y-auto">
          {shown.map((s) => <Button key={s} variant="ghost" size="sm" className="shrink-0 justify-start whitespace-nowrap" data-more-shape={s} onClick={() => pick(s)}><ShapeGlyph shape={s} />{shapeName(s)}</Button>)}
          {shown.length === 0 && <p className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("diagram.noShapes")}</p>}
        </div>
      </div>
    </Popover>
  );
}
