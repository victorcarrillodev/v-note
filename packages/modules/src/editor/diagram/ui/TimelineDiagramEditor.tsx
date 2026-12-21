import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Dropdown, Segmented, TextField, fillFor, strokeFor, DIAGRAM_PALETTE_IDS, cx } from "@vnote/shared/design";
import { DiagramShell, browserDiagramSaver } from "@vnote/modules/diagrams/ui";
import { timelineToSvg } from "@vnote/modules/export";
import {
  EVENT_H, EVENT_W, Snapshots, addEvent, addFreeEvent, deleteEvent, parseTimeline, placeEvents, renameEvent, serializeTimeline, setEventDetails, setTimelineMeta,
  setTimelineMode, setTimelineOrientation, sortedEvents, type Timeline, type TimelineMode, type TimelineOrientation,
} from "@vnote/modules/content";
import { DateInput } from "../../page/ui/DateInput";
import { useDiagramCards } from "./DiagramCards";
import { NodePageLink } from "./NodePageLink";
import { createSubpageFor } from "./useCreateSubpage";
import { useLinks } from "../../editing/ui/LinkContext";

const PAD = 20, ZOOM = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
const today = () => new Date().toISOString().slice(0, 10);

/** Línea de tiempo dual (spec 017, RF-17): fechas de calendario o etiquetas libres, horizontal o vertical, con descripción, color y enlace por hito. */
export function TimelineDiagramEditor({ value, onChange, editable = true }: { value: string; onChange: (data: string) => void; editable?: boolean }) {
  const { t } = useTranslation();
  const links = useLinks();
  const cards = useDiagramCards();
  const initial = useMemo(() => { const r = parseTimeline(value); return r.ok ? r.value : { events: [] }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const history = useRef(new Snapshots<Timeline>(initial, serializeTimeline, 100));
  const [tl, setTl] = useState<Timeline>(initial);
  const lastSaved = useRef(serializeTimeline(initial));
  const [selected, setSelected] = useState<string | null>(null);
  const [zoomIx, setZoomIx] = useState(2);
  const [notice, setNotice] = useState<string | null>(null);
  const [, bump] = useState(0);
  const mode: TimelineMode = tl.mode ?? "calendar";

  useEffect(() => {
    if (value === "" || value === lastSaved.current) return;
    const r = parseTimeline(value);
    if (r.ok) { history.current = new Snapshots<Timeline>(r.value, serializeTimeline, 100); setTl(r.value); lastSaved.current = serializeTimeline(r.value); }
  }, [value]);
  const save = (next: Timeline) => { const text = serializeTimeline(next); lastSaved.current = text; setTl(next); onChange(text); bump((n) => n + 1); };
  const commit = (next: Timeline) => { history.current.push(next); save(next); };

  const placed = useMemo(() => placeEvents(tl), [tl]);
  const byId = useMemo(() => new Map(tl.events.map((e) => [e.id, e])), [tl]);
  const width = Math.max(300, ...placed.map((p) => p.x + EVENT_W + PAD)), height = Math.max(60, ...placed.map((p) => p.y + EVENT_H + PAD));
  const labels = useMemo(() => placed.map((p) => ({ id: p.id, text: byId.get(p.id)?.title ?? "", rect: { x: p.x * ZOOM[zoomIx]!, y: p.y * ZOOM[zoomIx]!, w: EVENT_W * ZOOM[zoomIx]!, h: EVENT_H * ZOOM[zoomIx]! } })), [placed, byId, zoomIx]);
  const current = selected ? byId.get(selected) : undefined;
  const zoom = ZOOM[zoomIx]!;
  const onAdd = () => {
    if (mode === "free") { const r = addFreeEvent(tl, { when: t("organizer.timeline.newWhen", { n: tl.events.length + 1 }), title: t("organizer.newEvent") }); commit(r.timeline); setSelected(r.event.id); setNotice(null); return; }
    const r = addEvent(tl, { date: today(), title: t("organizer.newEvent") });
    if (!r.ok) { setNotice(t("organizer.timeline.invalidDate")); return; }
    commit(r.value.timeline); setSelected(r.value.event.id); setNotice(null);
  };

  return (
    <DiagramShell
      editable={editable}
      height={tl.events.length === 0 ? 200 : undefined}
      meta={tl.meta}
      onMetaChange={(patch) => commit(setTimelineMeta(tl, patch))}
      history={{ canUndo: history.current.canUndo, canRedo: history.current.canRedo, undo: () => { const n = history.current.undo(); if (n) save(n); }, redo: () => { const n = history.current.redo(); if (n) save(n); } }}
      zoom={{ zoomIn: () => setZoomIx((i) => Math.min(ZOOM.length - 1, i + 1)), zoomOut: () => setZoomIx((i) => Math.max(0, i - 1)), reset: () => setZoomIx(2), fit: () => setZoomIx(2) }}
      study={{ labels, flashcards: cards }}
      exporter={{ getSvg: () => timelineToSvg(tl), saver: browserDiagramSaver }}
      tools={(
        <>
          <Segmented compact label={t("organizer.timeline.modeLabel")} value={mode} onChange={(v) => commit(setTimelineMode(tl, v as TimelineMode))} options={(["calendar", "free"] as const).map((m) => ({ value: m, label: t(`organizer.timeline.mode.${m}`) }))} />
          <Segmented compact label={t("organizer.timeline.orientationLabel")} value={tl.orientation ?? "horizontal"} onChange={(v) => commit(setTimelineOrientation(tl, v as TimelineOrientation))} options={(["horizontal", "vertical"] as const).map((o) => ({ value: o, label: t(`organizer.timeline.orientation.${o}`) }))} />
        </>
      )}
    >
      <div data-testid="timeline-diagram" data-mode={mode} data-orientation={tl.orientation ?? "horizontal"} role="group" aria-label={t("organizer.timeline.canvas")} className="h-full overflow-auto">
        <div className="relative origin-top-left" style={{ width, height, transform: `scale(${zoom})` }}>
          {placed.map((p) => {
            const e = byId.get(p.id)!;
            return (
              <Button key={e.id} variant="ghost" data-event-id={e.id} aria-pressed={e.id === selected} aria-label={`${e.title} ${e.when ?? e.date}`}
                className={cx("absolute flex-col overflow-hidden border-2 !px-2", e.id === selected ? "border-[var(--c-accent)]" : "border-[var(--c-text)]")}
                style={{ left: p.x, top: p.y, width: EVENT_W, height: EVENT_H, ...(e.color ? { background: fillFor(e.color), color: strokeFor(e.color) } : {}) }} onClick={() => setSelected(e.id)}>
                <span className="truncate">{e.title}</span>
              </Button>
            );
          })}
        </div>
      </div>
      {editable && (
        <div role="region" aria-label={t("organizer.timeline.panel")} className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 border-t border-[var(--c-border)] bg-[var(--c-card)] p-2">
          <Button onClick={onAdd}>{t("organizer.timeline.add")}</Button>
          {current && (
            <>
              <div className="w-40"><TextField label={t("organizer.timeline.title")} value={current.title} onChange={(v) => commit(renameEvent(tl, current.id, v))} /></div>
              {mode === "free"
                ? <div className="w-40"><TextField label={t("organizer.timeline.when")} value={current.when ?? ""} onChange={(v) => commit(setEventDetails(tl, current.id, { when: v }))} /></div>
                : <label>{t("organizer.timeline.date")}{" "}<DateInput type="date" value={current.date} onChange={(ev) => { if (ev.target.value) commit({ ...tl, events: tl.events.map((x) => (x.id === current.id ? { ...x, date: ev.target.value } : x)) }); }} /></label>}
              <div className="w-56"><TextField label={t("organizer.timeline.description")} value={current.description ?? ""} onChange={(v) => commit(setEventDetails(tl, current.id, { description: v }))} /></div>
              <Dropdown aria-label={t("organizer.timeline.color")} value={current.color ?? ""} onChange={(ev) => commit(setEventDetails(tl, current.id, { color: ev.target.value }))}>
                <option value="">{t("organizer.timeline.noColor")}</option>
                {DIAGRAM_PALETTE_IDS.map((id) => <option key={id} value={`palette:${id}`}>{id}</option>)}
              </Dropdown>
              {links?.find && <NodePageLink page={current.page} resolve={links.resolve} find={links.find} open={links.open} onSet={(id) => commit(setEventDetails(tl, current.id, { page: id }))} onCreate={createSubpageFor(links, current.title, t("app.untitled"), (id) => commit(setEventDetails(tl, current.id, { page: id })))} />}
              <Button onClick={() => { commit(deleteEvent(tl, current.id)); setSelected(null); }}>{t("organizer.delete")}</Button>
            </>
          )}
          {notice && <p role="status">{notice}</p>}
          {sortedEvents(tl).length === 0 && <p className="text-[var(--c-text-muted)]">{t("organizer.timeline.empty")}</p>}
        </div>
      )}
    </DiagramShell>
  );
}
