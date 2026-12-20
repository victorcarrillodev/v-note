import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Segmented, SvgLayer, TextField, cx } from "@vnote/shared/design";
import { DiagramShell, browserDiagramSaver } from "@vnote/modules/diagrams/ui";
import { treeToSvg } from "@vnote/modules/export";
import {
  LAYOUT_MODES, NODE_H, NODE_W, Snapshots, addChild, addSibling, deleteTreeNode, findNode, layoutTree, newTree, parseTree, renameNode, serializeTree,
  setLayoutMode, setTreeMeta, setTreeNodePage, toggleCollapsed, visibleNodes, type LayoutMode, type Tree,
} from "@vnote/modules/content";
import { useDiagramCards } from "./DiagramCards";
import { NodePageLink } from "./NodePageLink";
import { createSubpageFor } from "./useCreateSubpage";
import { useLinks } from "../../editing/ui/LinkContext";

const PAD = 20, ZOOM = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

/** Árbol unificado (spec 017, RF-16): mapa mental, cuadro sinóptico y organigrama comparten datos; la disposición se cambia en un clic. */
export function TreeDiagramEditor({ value, onChange, editable = true, defaultMode = "orgchart" }: { value: string; onChange: (data: string) => void; editable?: boolean; defaultMode?: LayoutMode }) {
  const { t } = useTranslation();
  const links = useLinks();
  const cards = useDiagramCards();
  const initial = useMemo(() => { const r = parseTree(value); return r.ok ? r.value : newTree(t("organizer.orgchart.central")); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const history = useRef(new Snapshots<Tree>(initial, serializeTree, 100));
  const [tree, setTree] = useState<Tree>(initial);
  const lastSaved = useRef(serializeTree(initial));
  const [selected, setSelected] = useState("root");
  const [zoomIx, setZoomIx] = useState(2);
  const [, bump] = useState(0);
  const mode = tree.layoutMode ?? defaultMode;

  useEffect(() => { // reemplazo externo (otra versión del documento)
    if (value === "" || value === lastSaved.current) return;
    const r = parseTree(value);
    if (r.ok) { history.current = new Snapshots<Tree>(r.value, serializeTree, 100); setTree(r.value); lastSaved.current = serializeTree(r.value); }
  }, [value]);
  const save = (next: Tree) => { const text = serializeTree(next); lastSaved.current = text; setTree(next); onChange(text); bump((n) => n + 1); };
  const commit = (next: Tree) => { history.current.push(next); save(next); };
  const step = (next: Tree | null) => { if (next) save(next); };

  const layout = useMemo(() => layoutTree(tree, mode), [tree, mode]);
  const visible = useMemo(() => visibleNodes(tree), [tree]);
  const xs = [...layout.values()].map((p) => p.x), ys = [...layout.values()].map((p) => p.y);
  const minX = Math.min(...xs) - NODE_W / 2 - PAD, minY = Math.min(...ys) - NODE_H / 2 - PAD;
  const width = Math.max(...xs) + NODE_W / 2 + PAD - minX, height = Math.max(...ys) + NODE_H / 2 + PAD - minY;
  const edges = useMemo(() => { const out: [string, string][] = []; const walk = (n: Tree["root"]) => { if (n.collapsed) return; for (const c of n.children) { out.push([n.id, c.id]); walk(c); } }; walk(tree.root); return out; }, [tree]);
  const labels = useMemo(() => visible.map((n) => { const p = layout.get(n.id)!; return { id: n.id, text: n.text, rect: { x: (p.x - minX - NODE_W / 2) * ZOOM[zoomIx]!, y: (p.y - minY - NODE_H / 2) * ZOOM[zoomIx]!, w: NODE_W * ZOOM[zoomIx]!, h: NODE_H * ZOOM[zoomIx]! } }; }), [visible, layout, minX, minY, zoomIx]);
  const current = findNode(tree, selected) ?? tree.root;
  const zoom = ZOOM[zoomIx]!;
  const add = (sibling: boolean) => { const r = sibling ? addSibling(tree, current.id, t("organizer.newNode")) : addChild(tree, current.id, t("organizer.newNode")); if (r.ok) { commit(r.value.tree); setSelected(r.value.node.id); } };
  const remove = () => { const r = deleteTreeNode(tree, current.id); if (r.ok) { commit(r.value.tree); setSelected("root"); } };

  return (
    <DiagramShell
      editable={editable}
      meta={tree.meta}
      onMetaChange={(patch) => commit(setTreeMeta(tree, patch))}
      history={{ canUndo: history.current.canUndo, canRedo: history.current.canRedo, undo: () => step(history.current.undo()), redo: () => step(history.current.redo()) }}
      zoom={{ zoomIn: () => setZoomIx((i) => Math.min(ZOOM.length - 1, i + 1)), zoomOut: () => setZoomIx((i) => Math.max(0, i - 1)), reset: () => setZoomIx(2), fit: () => setZoomIx(2) }}
      study={{ labels, flashcards: cards }}
      exporter={{ getSvg: () => treeToSvg(tree, mode === "mindmap" ? "mindmap" : "orgchart"), saver: browserDiagramSaver }}
      tools={<Segmented compact label={t("organizer.layout.label")} value={mode} onChange={(v) => commit(setLayoutMode(tree, v as LayoutMode))} options={LAYOUT_MODES.map((m) => ({ value: m, label: t(`organizer.layout.${m}`) }))} />}
    >
      <div data-testid="tree-diagram" data-layout={mode} role="group" aria-label={t(`organizer.layout.${mode}`)} className="h-full overflow-auto">
        <div className="relative origin-top-left" style={{ width, height, transform: `scale(${zoom})` }}>
          <SvgLayer width={width} height={height}>
            {edges.map(([a, b]) => { const pa = layout.get(a)!, pb = layout.get(b)!; return <line key={`${a}-${b}`} data-edge={`${a}>${b}`} x1={pa.x - minX} y1={pa.y - minY} x2={pb.x - minX} y2={pb.y - minY} stroke="var(--c-text-muted)" strokeWidth={2} />; })}
          </SvgLayer>
          {visible.map((n) => {
            const p = layout.get(n.id)!;
            return (
              <Button key={n.id} variant="ghost" data-node-id={n.id} aria-pressed={n.id === current.id} aria-label={n.text === "" ? t("organizer.untitled") : n.text}
                className={cx("absolute overflow-hidden border-2 !px-2", mode === "mindmap" ? "!rounded-[var(--radius-full)]" : "!rounded-[var(--radius-base)]", n.id === current.id ? "border-[var(--c-accent)]" : "border-[var(--c-text)]")}
                style={{ left: p.x - minX - NODE_W / 2, top: p.y - minY - NODE_H / 2, width: NODE_W, height: NODE_H }} onClick={() => setSelected(n.id)}>
                <span className="truncate">{n.text}</span>{n.collapsed ? <span aria-hidden="true">{" +"}</span> : null}
              </Button>
            );
          })}
        </div>
      </div>
      {editable && (
        <div role="region" aria-label={t("organizer.nodePanel")} className="absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 border-t border-[var(--c-border)] bg-[var(--c-card)] p-2">
          <div className="w-48"><TextField label={t("organizer.text")} value={current.text} onChange={(v) => commit(renameNode(tree, current.id, v))} /></div>
          <Button onClick={() => add(false)}>{t("organizer.addChild")}</Button>
          <Button onClick={() => add(true)} disabled={current.id === "root"}>{t("organizer.addSibling")}</Button>
          {current.children.length > 0 && <Button onClick={() => commit(toggleCollapsed(tree, current.id))}>{current.collapsed ? t("organizer.expand") : t("organizer.collapse")}</Button>}
          <Button onClick={remove} disabled={current.id === "root"}>{t("organizer.delete")}</Button>
          {links?.find && <NodePageLink page={current.page} resolve={links.resolve} find={links.find} open={links.open} onSet={(id) => commit(setTreeNodePage(tree, current.id, id))} onCreate={createSubpageFor(links, current.text, t("app.untitled"), (id) => commit(setTreeNodePage(tree, current.id, id)))} />}
        </div>
      )}
    </DiagramShell>
  );
}
