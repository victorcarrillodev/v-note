import type { GuideLine } from "@vnote/modules/diagrams";
import { OverlaySvg } from "@vnote/shared/design";
import { Z_ABOVE } from "./metrics";

/** Líneas guía magnéticas mientras se arrastra una forma (spec 017, RF-26): verticales u horizontales, con el acento del tema. */
export function SmartGuidesLayer({ guides, zoom }: { guides: readonly GuideLine[]; zoom: number }) {
  if (guides.length === 0) return null;
  return (
    <OverlaySvg z={Z_ABOVE}>
      {guides.map((g, i) => (
        <line key={i} data-smart-guide={g.axis} stroke="var(--c-accent)" strokeWidth={1 / Math.max(zoom, 0.01)} strokeDasharray={`${4 / Math.max(zoom, 0.01)} ${3 / Math.max(zoom, 0.01)}`}
          {...(g.axis === "x" ? { x1: g.pos, x2: g.pos, y1: g.from, y2: g.to } : { y1: g.pos, y2: g.pos, x1: g.from, x2: g.to })} />
      ))}
    </OverlaySvg>
  );
}
