import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ENTITY_HEADER_H, ENTITY_ROW_H, parseEntity, parseInlineRuns, v3ShapeSvg } from "@vnote/modules/diagrams";
import { AreaInput } from "@vnote/shared/design";
import type { NodeStyle, Shape } from "@vnote/modules/content";
import { StretchSvg, fillFor, strokeFor } from "@vnote/shared/design";

export const V3_OUTLINE_SHAPES: readonly Shape[] = ["entity", "cylinder", "cloud", "doc", "hexagon", "queue", "doubleCircle", "memoryCell", "circle", "pyramidLevel", "brace", "container", "server", "firewall", "router", "laptop", "mobile", "person", "globe", "disk", "loadBalancer", "api", "cache", "lock", "gear", "mail", "package", "monitor"];
export const isV3Outline = (s: Shape): boolean => (V3_OUTLINE_SHAPES as readonly string[]).includes(s);
export const FONT_PX = { sm: 11, md: 13, lg: 16 } as const;

/** Contorno de una figura v3: el mismo dibujo que la exportación (`v3ShapeSvg`), con los colores del tema y a la medida de la caja. */
export function V3Outline({ shape, style: st, w, h }: { shape: Shape; style: NodeStyle; w: number; h: number }) {
  const fill = st.fill === "none" ? "none" : fillFor(st.fill);
  const dash = st.strokeDash === "dashed" || shape === "container" ? ' stroke-dasharray="6 4"' : st.strokeDash === "dotted" ? ' stroke-dasharray="2 3"' : "";
  const paint = `style="fill:${fill};fill-opacity:${st.fill === "none" ? 1 : st.fillOpacity};stroke:${strokeFor(st.stroke)};stroke-width:${st.strokeWidth};vector-effect:non-scaling-stroke"${dash}`;
  const html = v3ShapeSvg(shape, { x: 0, y: 0, w, h }, paint, strokeFor(st.stroke)) ?? "";
  // La caja del dibujo es 100×100 y se estira al tamaño real; la escala devuelve la geometría exacta de la figura.
  return <StretchSvg><g data-v3-outline={shape} transform={`scale(${100 / w} ${100 / h})`} dangerouslySetInnerHTML={{ __html: html }} /></StretchSvg>;
}

/** Texto con formato ligero (`**negrita**`, `*cursiva*`, `` `código` ``), sin HTML: cada tramo es un elemento de React. */
export function InlineText({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => (
        <div key={i}>
          {parseInlineRuns(line).map((r, j) => r.kind === "bold" ? <strong key={j}>{r.text}</strong> : r.kind === "italic" ? <em key={j}>{r.text}</em> : r.kind === "code" ? <code key={j} className="font-[family-name:var(--font-mono)]">{r.text}</code> : <span key={j}>{r.text}</span>)}
          {line === "" && <br />}
        </div>
      ))}
    </>
  );
}

/** Tabla de una entidad ER: nombre arriba y una fila por columna con su insignia PK / FK / UK y su tipo. */
export function EntityBody({ text }: { text: string }) {
  const e = parseEntity(text);
  return (
    <div data-entity="" className="relative w-full text-left">
      <div className="text-center font-semibold" style={{ height: ENTITY_HEADER_H, lineHeight: `${ENTITY_HEADER_H}px` }}>{e.name}</div>
      {e.fields.map((f, i) => (
        <div key={i} data-entity-row="" className="flex gap-1.5 overflow-hidden whitespace-nowrap px-2" style={{ height: ENTITY_ROW_H, lineHeight: `${ENTITY_ROW_H}px` }}>
          {f.key && <strong className="min-w-5 text-[length:var(--text-note-size)]">{f.key}</strong>}
          <span>{f.name}</span>
          {f.type && <span className="ml-auto opacity-70">{f.type}</span>}
        </div>
      ))}
    </div>
  );
}

/** Edición del texto dentro de la propia forma (spec 017, RF-24): Enter confirma, Mayús+Enter añade línea, Esc cancela. */
export function InlineEditor({ text, seeded = false, label, left = false, onCommit, onCancel }: { text: string; seeded?: boolean; label: string; left?: boolean; onCommit: (text: string) => void; onCancel: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(text);
  const done = useRef(false);
  useEffect(() => { const el = ref.current; if (!el) return; el.focus(); if (seeded) el.setSelectionRange(el.value.length, el.value.length); else el.select(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const finish = (save: boolean) => { if (done.current) return; done.current = true; if (save) onCommit(draft); else onCancel(); };
  const onKey = (e: KeyboardEvent) => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); finish(false); }
    else if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); finish(true); }
  };
  return <AreaInput bare ref={ref as never} aria-label={label} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} onBlur={() => finish(true)} onPointerDown={(e) => e.stopPropagation()}
    rows={Math.max(1, draft.split("\n").length)} className={`nodrag nowheel nopan w-full resize-none border-0 bg-transparent p-0 text-[length:inherit] text-inherit outline-none ${left ? "text-left" : "text-center"}`} />;
}
