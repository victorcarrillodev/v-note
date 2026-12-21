import type { CSSProperties } from "react";
import { NodeResizer, type Node, type NodeProps } from "@xyflow/react";
import { CLASS_LINE, CLASS_PAD, compartmentHeight, isSymbolShape, parseClass, type NodeStyle, type Shape } from "@vnote/modules/content";
import { fillFor, strokeFor } from "@vnote/shared/design";
import { StretchSvg } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import { IconButton } from "@vnote/shared/design";
import type { DiagramLook, ResolvedNodeColors } from "@vnote/shared/design";
import { EntityBody, FONT_PX, InlineEditor, InlineText, V3Outline, isV3Outline } from "./NodeText";

export type NodeData = {
  shape: Shape; text: string; style: NodeStyle; label: string; onResize: (id: string, x: number, y: number, w: number, h: number) => void; page?: string | undefined; onOpenPage?: ((pageId: string) => void) | undefined;
  /** Aspecto y colores del esquema elegido para el diagrama (spec 017, RF-8): `colors` sustituye al estilo guardado de la forma. */
  look?: DiagramLook | undefined; colors?: ResolvedNodeColors | undefined;
  /** Edición del texto dentro de la forma (RF-24). */
  editing?: boolean | undefined; editSeed?: string | undefined; onStartEdit?: ((id: string) => void) | undefined; onCommitText?: ((id: string, text: string) => void) | undefined; onCancelEdit?: (() => void) | undefined;
};

const dashOf = (d: NodeStyle["strokeDash"]): CSSProperties["borderStyle"] => (d === "dashed" ? "dashed" : d === "dotted" ? "dotted" : "solid");

const DIAMOND_CLIP = "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)";

/** Trazo del rombo de decisión. El trazo mide el doble del grosor y el recorte de la forma deja ver solo la mitad interior. */
export function DecisionOutline({ style: st }: { style: NodeStyle }) {
  const w = st.strokeWidth, fill = fillFor(st.fill);
  const fillOpacity = st.fill === "none" ? 1 : st.fillOpacity;
  const dash = st.strokeDash === "dashed" ? `${w * 3} ${w * 2}` : st.strokeDash === "dotted" ? `${w} ${w}` : undefined;
  return (
    <StretchSvg>
      <polygon data-decision-outline="" points="50,0 100,50 50,100 0,50" fill={fill} fillOpacity={fillOpacity} stroke={strokeFor(st.stroke)} strokeWidth={w * 2} strokeDasharray={dash} strokeLinejoin="miter" vectorEffect="non-scaling-stroke" />
    </StretchSvg>
  );
}

/** Aspecto de cada forma a partir de su estilo; los colores salen de la paleta del tema. */
export const shapeStyle = (shape: Shape, st: NodeStyle): CSSProperties => {
  const line = strokeFor(st.stroke), w = st.strokeWidth;
  // La opacidad afecta solo al relleno: se mezcla el color de relleno con transparente (el contorno y el texto no se tocan).
  const fill = fillFor(st.fill);
  const background = st.fill === "none" || st.fillOpacity >= 1 ? fill : `color-mix(in srgb, ${fill} ${Math.round(st.fillOpacity * 100)}%, transparent)`;
  const base: CSSProperties = { background, border: `${w}px ${dashOf(st.strokeDash)} ${line}`, width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", padding: 6, boxSizing: "border-box", overflow: "hidden", fontSize: 13, color: strokeFor(st.textColor) };
  const typo: CSSProperties = { fontSize: FONT_PX[st.fontSize ?? "md"], ...(st.textAlign === "left" ? { justifyContent: "flex-start", textAlign: "left" } : {}) };
  if (isV3Outline(shape)) return { ...base, ...typo, position: "relative", background: "transparent", border: "none", overflow: "visible", ...(shape === "entity" ? { alignItems: "flex-start", padding: 0 } : {}), ...(shape === "pyramidLevel" ? { alignItems: "center" } : {}), ...(shape === "container" ? { alignItems: "flex-start", justifyContent: "flex-start", padding: 8 } : {}) };
  if (shape === "freeText") return { ...base, ...typo, background: "transparent", border: "none", overflow: "visible" };
  switch (shape) {
    case "terminator": return { ...base, borderRadius: 999 };
    // El rombo se dibuja con un SVG (DecisionOutline): un borde o una sombra interior siguen la caja rectangular y,
    // al recortarla, solo dejaban ver las puntas. El recorte se conserva para que el clic responda solo dentro del rombo.
    case "decision": return { ...base, position: "relative", background: "transparent", border: "none", clipPath: DIAMOND_CLIP };
    case "io": return { ...base, transform: "skewX(-15deg)" };
    case "class": return { ...base, flexDirection: "column", alignItems: "stretch", justifyContent: "flex-start", padding: 0, textAlign: "left" };
    case "usecase": return { ...base, borderRadius: "50%" };
    case "state": return { ...base, borderRadius: 12 };
    case "initial": return { ...base, borderRadius: "50%", background: line, padding: 0 };
    case "final": return { ...base, borderRadius: "50%", padding: "18%" };
    case "bar": return { ...base, background: line, border: "none", padding: 0 };
    // La figura se dibuja con un SVG (ActorOutline); el nombre queda debajo.
    case "actor": return { ...base, position: "relative", background: "transparent", border: "none", padding: 0, alignItems: "flex-end", overflow: "visible", whiteSpace: "nowrap" };
    default: return { ...base, ...typo, borderRadius: 4 };
  }
};

/** Figura de palitos de un actor, en el 75 % superior de la forma. */
function ActorOutline({ style: st }: { style: NodeStyle }) {
  const line = { stroke: strokeFor(st.stroke), strokeWidth: st.strokeWidth, vectorEffect: "non-scaling-stroke" as const };
  return (
    <StretchSvg>
      <ellipse cx="50" cy="13" rx="24" ry="11" fill={fillFor(st.fill)} {...line} />
      <path d="M50 24V52M4 38H96M50 52L12 74M50 52L88 74" fill="none" {...line} />
    </StretchSvg>
  );
}

/** Los tres compartimentos de una clase UML. */
function ClassBody({ text, style: st }: { text: string; style: NodeStyle }) {
  const p = parseClass(text);
  return (
    <>
      {[p.header, p.attributes, p.methods].map((lines, i) => (
        <div key={i} data-compartment={i} style={{ height: compartmentHeight(lines.length), flexShrink: 0, boxSizing: "border-box", padding: `${CLASS_PAD}px 6px`, lineHeight: `${CLASS_LINE}px`, whiteSpace: "nowrap", overflow: "hidden", ...(i === 0 ? { textAlign: "center", fontWeight: 600 } : { borderTop: `1px solid ${strokeFor(st.stroke)}` }) }}>
          {lines.map((l, j) => <div key={j} style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{l}</div>)}
        </div>
      ))}
    </>
  );
}

/** Insignia de una forma enlazada con una página: abre la página sin seleccionar ni arrastrar la forma. */
export function LinkBadge({ page, onOpen }: { page: string; onOpen: (pageId: string) => void }) {
  const { t } = useTranslation();
  return (
    <IconButton
      icon="link" label={t("diagram.pageLink.open")} data-page-link={page}
      className="nodrag nopan absolute -right-2 -top-2 z-[var(--z-sticky)] !h-5 !w-5 !rounded-full bg-[var(--c-accent)] text-[var(--c-on-accent)] shadow-[var(--elevation-1)] hover:bg-[var(--c-accent)] hover:text-[var(--c-on-accent)]"
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => { e.stopPropagation(); onOpen(page); }}
    />
  );
}

/** Forma del lienzo. Sin puntos de unión de la librería: los anclajes los dibuja la capa propia (spec 003, RF-1). */
export function ShapeNode({ id, data, selected, positionAbsoluteX, positionAbsoluteY, width, height }: NodeProps<Node<NodeData>>) {
  const { t } = useTranslation();
  const style: NodeStyle = data.colors ? { ...data.style, fill: data.colors.fill, stroke: data.colors.stroke, textColor: data.colors.text } : data.style;
  const w = width ?? 0, h = height ?? 0;
  const font = data.look === "sketch" ? "var(--font-indie-flower)" : data.look === "mono" ? "var(--font-mono)" : undefined;
  const body = data.shape === "class" ? <ClassBody text={data.text} style={style} />
    : isSymbolShape(data.shape) ? null
    : data.shape === "entity" ? <EntityBody text={data.text} />
    : <span style={data.shape === "io" ? { transform: "skewX(15deg)" } : data.shape === "decision" || data.shape === "actor" ? { position: "relative" } : undefined}><InlineText text={data.text} /></span>;
  return (
    <>
      <NodeResizer isVisible={selected} lineStyle={{ borderColor: "transparent" }} minWidth={data.shape === "initial" || data.shape === "final" ? 24 : 40} minHeight={data.shape === "bar" ? 8 : 24} onResizeEnd={(_e, p) => data.onResize(id, p.x, p.y, p.width, p.height)} />
      <div role="group" aria-label={data.label} data-shape={data.shape} data-look={data.look} data-fill={style.fill} data-fill-opacity={style.fillOpacity} data-x={Math.round(positionAbsoluteX)} data-y={Math.round(positionAbsoluteY)} data-w={width} data-h={height}
        onDoubleClick={data.onStartEdit ? () => data.onStartEdit!(id) : undefined}
        style={{ ...shapeStyle(data.shape, style), ...(font ? { fontFamily: font } : {}) }}>
        {data.shape === "decision" && <DecisionOutline style={style} />}
        {isV3Outline(data.shape) && w > 0 && <V3Outline shape={data.shape} style={style} w={w} h={h} />}
        {data.page && data.onOpenPage && <LinkBadge page={data.page} onOpen={data.onOpenPage} />}
        {data.shape === "actor" && <ActorOutline style={style} />}
        {data.shape === "final" && <span aria-hidden="true" className="rounded-full" style={{ width: "100%", height: "100%", background: strokeFor(style.stroke) }} />}
        {data.editing && data.onCommitText && data.onCancelEdit
          ? <div style={{ position: "relative", width: "100%" }}><InlineEditor text={data.editSeed ?? data.text} seeded={data.editSeed !== undefined} label={t("diagram.editText")} left={style.textAlign === "left"} onCommit={(txt) => data.onCommitText!(id, txt)} onCancel={data.onCancelEdit} /></div>
          : <div style={{ position: "relative", width: "100%", display: "contents" }}>{body}</div>}
      </div>
    </>
  );
}
