import { coreText } from "@vnote/shared/i18n";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Background, MiniMap, ReactFlow, ReactFlowProvider, ViewportPortal, useNodesState, useReactFlow, useStore, type Node } from "@xyflow/react";
import { useFlowPageZoom } from "../../page/ui/zoom/useFlowPageZoom";
import { useTranslation } from "react-i18next";
import { setDiagramMeta, attachFreeEnd, quickConnect, type Dir, morphNodeShape, DiagramHistory, SHAPES, isSymbolShape, isUmlShape, setEdgeRelation, addNode, centerOnEdgeEnd, connect, deleteEdge, deleteNode, emptyDiagram, fitToView, inflate, magnetRadius, moveNode, nearestAnchor, parseDiagram, reconnectEnd, resizeNode, serializeDiagram, setEdgeLabel, setNodePage, setNodeText, applyDefaultsToDiagramParts, copySelection, copyStyle, pasteClip, pasteStyle, setEdgeStyle, setNodeStyle, connectorPath, curvatureForPoint, moveControlPoint, removeControlPoint, resetRoute, routeWithPin, setCurvature, setRoute, setSmooth, setWaypoints, DEFAULT_DIAGRAM_HEIGHT, GRID, MIN_SHAPE, addBendAt, bendsOf, moveBend, pointAtPath, removeBend, snapBox, snapPoint, type DEdge, type DNode, type Diagram, type DiagramDefaults, type Endpoint, type Point, type Route, type Shape } from "@vnote/modules/content";
import { AnchorOverlay } from "./AnchorOverlay";
import { CanvasFrame } from "../../canvas/ui/CanvasFrame";
import { FloatingMenu, type MenuGroup } from "../../canvas/ui/FloatingMenu";
import { useGridPrefs } from "../../canvas/ui/gridPrefs";
import { useAltHeld } from "../../canvas/ui/useAltHeld";
import { MAX_ZOOM, MENU_MIN_HEIGHT, MIN_ZOOM, matches } from "../../canvas/ui/canvasLimits";
import { ConnectorLayer } from "./ConnectorLayer";
import { EdgeEnds } from "./EdgeEnds";
import { RouteControls } from "./RouteControls";
import { EdgeStylePanel, ShapeStylePanel } from "./StylePanels";
import { useDiagramDefaults } from "./DiagramDefaults";
import { diagramClipboard } from "./diagramClipboard";
import { ShapeNode, type NodeData } from "./ShapeNode";
import { QuickConnectHandles, QuickShapePicker } from "./QuickConnectHandles";
import { SmartGuidesLayer } from "./SmartGuidesLayer";
import { StudyCovers, StudyToolbar, useDiagramStudyMode, DiagramStyleBar, DiagramMetaField, browserDiagramSaver, rasterizeSvg, themeBackground } from "@vnote/modules/diagrams/ui";
import { exportDiagram } from "@vnote/modules/diagrams";
import { diagramToSvg } from "@vnote/modules/export";
import { MoreShapes, SHAPE_KEYS } from "./MoreShapes";
import { FormatPanel, ShapesPanel } from "./DiagramPanels";
import { alignNodes, autoLayoutDiagram, bindNodeToContainingGroup, computeSmartGuides, diagramToMermaid, distributeNodes, moveNodeWithChildren, type AlignMode, type DistributeAxis, type GuideLine } from "@vnote/modules/diagrams";
import { roleForShape } from "@vnote/modules/diagrams";
import { resolveSchemeNodeColors } from "@vnote/shared/design";
import { ShapeGlyph } from "./ShapeGlyph";
import { Input, Menu, Button, Dropdown, Icon, IconButton, TextArea, TextField, Tooltip } from "@vnote/shared/design";
import { BARE_FIELD, PANEL_BUTTON } from "./panelStyles";
import { endLabel, nodeLabel } from "./labels";
import { NodePageLink } from "./NodePageLink";
import { useDiagramCards } from "./DiagramCards";
import { createSubpageFor } from "./useCreateSubpage";
import { useLinks } from "../../editing/ui/LinkContext";
import { type Drag, RESIZE_CORNER_CSS, useLatest } from "./diagramEditorParts";
const nodeTypes = { shape: ShapeNode };

function Inner({ value, onChange, editable = true }: { value: string; onChange: (data: string) => void; editable?: boolean }) {
  const ro = !editable;
  const cards = useDiagramCards();
  const { t, i18n } = useTranslation();
  const rf = useReactFlow();
  useFlowPageZoom();
  const zoom = useStore((s) => s.transform[2]);
  const transform = useStore((s) => s.transform); // cambia con cada desplazamiento o zoom: reubica el menú de un conector
  const [gridPrefs] = useGridPrefs();
  const altHeld = useAltHeld();
  const snapOn = gridPrefs.snap && !altHeld; // Alt suspende el acomodo mientras se arrastra
  const snapRef = useRef(gridPrefs.snap); snapRef.current = gridPrefs.snap;
  const box = useRef<HTMLDivElement>(null);
  const coarse = useMemo(() => matches("(pointer: coarse)"), []);
  const initial = useMemo(() => { const r = parseDiagram(value); return r.ok ? r.value : emptyDiagram(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const history = useRef(new DiagramHistory(initial));
  const [diagram, setDiagram] = useState<Diagram>(initial);
  const studyLabels = useMemo(() => diagram.nodes.filter((n) => n.text.trim() !== "").map((n) => ({ id: n.id, text: n.text, rect: { x: n.x, y: n.y, w: n.w, h: n.h } })), [diagram.nodes]);
  const study = useDiagramStudyMode(useMemo(() => studyLabels.map((l) => l.id), [studyLabels]));
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [hoverNode, setHoverNode] = useState<string | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const defaultsApi = useDiagramDefaults();
  const [defaults, setDefaults] = useState<DiagramDefaults>({});
  const defaultsRef = useRef<DiagramDefaults>({});
  defaultsRef.current = defaults;
  useEffect(() => { let off = false; void defaultsApi?.load().then((d) => { if (!off) setDefaults(d); }); return () => { off = true; }; }, [defaultsApi]);
  const selectAfter = useRef<Set<string> | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<{ edgeId: string; index: number } | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const [, bump] = useState(0);
  const lastSaved = useRef(serializeDiagram(initial));

  // Las formas UML se muestran a petición (o si el diagrama ya las usa) para no saturar la barra.
  const [expanded, setExpanded] = useState(false);
  const [panelsOn, setPanelsOn] = useState(true);
  const [uml, setUml] = useState(() => initial.nodes.some((n) => isUmlShape(n.shape)));
  const shapeName = useCallback((s: Shape) => t(`diagram.shape.${s}`), [t]);
  const [editingLabel, setEditingLabel] = useState<string | null>(null);
  const [guides, setGuides] = useState<GuideLine[]>([]);
  const [picker, setPicker] = useState<{ edgeId: string; at: Point } | null>(null);
  const [edit, setEdit] = useState<{ id: string; seed?: string } | null>(null);
  const editingId = edit?.id ?? null;
  const setEditingId = (id: string | null) => setEdit(id ? { id } : null);
  const commit = useCallback((next: Diagram) => {
    history.current.push(next);
    setDiagram(history.current.current);
    const text = serializeDiagram(history.current.current);
    if (text !== lastSaved.current) { lastSaved.current = text; onChange(text); }
    bump((n) => n + 1);
  }, [onChange]);
  const apply = (d: Diagram | null) => { if (!d) return; setDiagram(d); const text = serializeDiagram(d); lastSaved.current = text; onChange(text); bump((n) => n + 1); };

  // Si el bloque cambia desde fuera (otra versión del documento), se reemplaza el estado
  useEffect(() => {
    if (value === lastSaved.current || (value === "" && diagram.nodes.length === 0)) return;
    const r = parseDiagram(value);
    if (r.ok) { history.current = new DiagramHistory(r.value); setDiagram(r.value); lastSaved.current = serializeDiagram(r.value); }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const onResize = useCallback((id: string, x: number, y: number, w: number, h: number) => {
    const b = snapRef.current ? snapBox({ x, y, w, h }, MIN_SHAPE) : { x, y, w, h };
    commit(moveNode(resizeNode(history.current.current, id, b.w, b.h), id, b.x, b.y));
  }, [commit]);
  const links = useLinks();
  // Antes de abrir se comprueba el destino: una página borrada o en la papelera se avisa en el lienzo en vez de abrir un id inexistente.
  const openPage = useMemo(() => (links ? (id: string) => {
    void links.resolve(id).then(
      (target) => {
        if (target.state === "ok") links.open(id);
        else setNotice(t(target.state === "trashed" ? "diagram.pageLink.trashed" : "diagram.pageLink.missing"));
      },
      () => setNotice(t("diagram.pageLink.missing")), // no se pudo comprobar: se trata como ausente en vez de quedarse mudo
    );
  } : undefined), [links, t]);
  const startEdit = useCallback((id: string) => { if (!ro) setEdit({ id }); }, [ro]);
  const commitText = useCallback((id: string, text: string) => { setEdit(null); const cur = history.current.current; if (cur.nodes.find((n) => n.id === id)?.text !== text) commit(setNodeText(cur, id, text)); }, [commit]);
  const cancelEdit = useCallback(() => setEdit(null), []);
  /** Crea y conecta la siguiente forma en `dir` y la deja lista para escribir (RF-25). */
  const quick = (dir: Dir, fromId?: string) => {
    const id = fromId ?? selectedNodeIds()[0];
    const r = id ? quickConnect(history.current.current, id, dir) : null;
    if (!r?.ok) return;
    selectAfter.current = new Set([r.value.nodeId]);
    commit(r.value.diagram);
    setEdit({ id: r.value.nodeId });
  };
  const pickShape = (shape: Shape) => {
    const pk = picker; setPicker(null);
    const d = history.current.current, e = pk && d.edges.find((x) => x.id === pk.edgeId);
    const r = e ? attachFreeEnd(d, e, "to", shape) : null;
    if (r?.ok) { selectAfter.current = new Set([r.value.nodeId]); commit(r.value.diagram); setEdit({ id: r.value.nodeId }); }
  };
  const toRf = useCallback((d: Diagram): Node<NodeData>[] => {
    const scheme = d.meta?.scheme, dark = document.documentElement.dataset.theme === "dark";
    return d.nodes.map((n: DNode) => ({
      id: n.id, type: "shape", position: { x: n.x, y: n.y }, width: n.w, height: n.h, style: { width: n.w, height: n.h },
      data: {
        shape: n.shape, text: n.text, style: n.style, label: `${shapeName(n.shape)}: ${n.text}`, onResize, page: n.page, onOpenPage: openPage,
        look: d.meta?.look, colors: scheme && scheme !== "semantic" ? resolveSchemeNodeColors(scheme, roleForShape(n.shape), dark) : undefined,
        editing: edit?.id === n.id, editSeed: edit?.id === n.id ? edit.seed : undefined, onStartEdit: startEdit, onCommitText: commitText, onCancelEdit: cancelEdit,
      },
    }));
  }, [shapeName, onResize, openPage, edit, startEdit, commitText, cancelEdit]);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<NodeData>>(toRf(initial));
  useEffect(() => {
    const pending = selectAfter.current; selectAfter.current = null;
    setNodes((prev) => toRf(diagram).map((n) => ({ ...n, selected: pending ? pending.has(n.id) : prev.find((p) => p.id === n.id)?.selected ?? false })));
  }, [diagram, toRf, setNodes]);

  const viewportSize = () => ({ w: box.current?.clientWidth ?? 800, h: box.current?.clientHeight ?? 400 });
  const animMs = matches("(prefers-reduced-motion: reduce)") ? 0 : 150;
  const fit = () => { const v = fitToView(history.current.current, viewportSize()); void rf.setViewport({ x: v.x, y: v.y, zoom: v.zoom }, { duration: animMs }); };
  const centerEnd = (edgeId: string, end: "from" | "to") => { const v = centerOnEdgeEnd(history.current.current, edgeId, end, viewportSize(), rf.getZoom()); if (v) void rf.setViewport({ x: v.x, y: v.y, zoom: v.zoom }); };

  const addAt = (shape: Shape, p: { x: number; y: number }) => {
    const q = gridPrefs.snap ? snapPoint(p) : { x: Math.round(p.x), y: Math.round(p.y) };
    commit(addNode(history.current.current, { shape, x: q.x, y: q.y, style: applyDefaultsToDiagramParts(defaultsRef.current).node }).diagram);
  };
  /** Agrega en el centro de lo que se ve; si ya hay una forma justo ahí, baja en escalera para no taparla. */
  const addAtCenter = (shape: Shape) => {
    const s = viewportSize();
    const c = rf.screenToFlowPosition({ x: (box.current?.getBoundingClientRect().left ?? 0) + s.w / 2 - 70, y: (box.current?.getBoundingClientRect().top ?? 0) + s.h / 2 - 30 });
    let p = gridPrefs.snap ? snapPoint(c) : { x: Math.round(c.x), y: Math.round(c.y) };
    const taken = (q: { x: number; y: number }) => history.current.current.nodes.some((n) => Math.abs(n.x - q.x) < GRID && Math.abs(n.y - q.y) < GRID);
    for (let i = 0; i < 50 && taken(p); i++) p = { x: p.x + GRID, y: p.y + GRID };
    addAt(shape, p);
  };

  // Arrastrar una forma desde la paleta con el puntero (robusto en Windows/WebView2: maneja pointercancel, umbral DPI y supresión solo del clic residual de ESA misma forma)
  const suppressClickFor = useRef<{ shape: Shape; until: number } | null>(null);
  const dragShape = (shape: Shape) => (e: ReactPointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const sx = e.clientX, sy = e.clientY;
    let moved = false;
    const onMove = (m: PointerEvent) => { if (Math.abs(m.clientX - sx) + Math.abs(m.clientY - sy) > 8) moved = true; };
    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
    const onCancel = () => {
      cleanup();
      if (moved) suppressClickFor.current = { shape, until: Date.now() + 250 };
    };
    const onUp = (u: PointerEvent) => {
      cleanup();
      if (!moved) return; // un clic simple lo gestiona el botón (añade en el centro)
      suppressClickFor.current = { shape, until: Date.now() + 250 }; // evita que un clic tardío sobre este mismo botón cree una segunda forma
      const r = box.current?.getBoundingClientRect();
      if (r && u.clientX >= r.left && u.clientX <= r.right && u.clientY >= r.top && u.clientY <= r.bottom) addAt(shape, rf.screenToFlowPosition({ x: u.clientX, y: u.clientY }));
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
  };

  const removeSelection = (nodeIds: string[], edgeIds: string[]) => {
    let d = history.current.current;
    let freed = 0, named = "";
    for (const id of nodeIds) {
      const n = d.nodes.find((x) => x.id === id);
      named = n ? nodeLabel(t, n) : "";
      const r = deleteNode(d, id); freed += r.releasedEdges.length; d = r.diagram;
    }
    for (const id of edgeIds) d = deleteEdge(d, id);
    if (nodeIds.length > 0) setNotice(freed > 0 ? t("diagram.removedWithEdges", { name: named, count: freed }) : t("diagram.removed", { name: named }));
    commit(d);
    setSelectedEdge(null);
  };

  // --- Conexión por anclajes ---------------------------------------------------------------------------------------------------------
  // Posición cruda (sin acomodo): el imán de los anclajes debe medir contra el puntero real; el acomodo se aplica solo al punto libre resultante.
  const toFlow = (e: { clientX: number; clientY: number }): Point => rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }, { snapToGrid: false });
  const snapOnRef = useRef(snapOn); snapOnRef.current = snapOn;
  const snapPt = (p: Point): Point => (snapOnRef.current ? snapPoint(p) : p);
  const candidateFor = useCallback((p: Point) => nearestAnchor(diagram.nodes, p, magnetRadius(zoom, coarse)), [diagram.nodes, zoom, coarse]);
  const stopDrag = useRef<(() => void) | null>(null);
  const dragEndedAt = useRef(0);
  const cancelDrag = useCallback(() => { stopDrag.current?.(); stopDrag.current = null; dragRef.current = null; setDrag(null); }, []);
  useEffect(() => () => { stopDrag.current?.(); if (hoverTimer.current) clearTimeout(hoverTimer.current); }, []);

  const startDrag = (initialDrag: Drag) => {
    cancelDrag();
    dragRef.current = initialDrag; setDrag(initialDrag);
    const onMove = (m: PointerEvent) => { const cur = dragRef.current; if (!cur) return; const next = { ...cur, point: toFlow(m) } as Drag; dragRef.current = next; setDrag(next); };
    const onUp = (u: PointerEvent) => {
      const cur = dragRef.current; if (!cur) return;
      const p = toFlow(u);
      dragEndedAt.current = Date.now(); // al soltar sobre el fondo el navegador lanza un «clic» sobre él: no debe deseleccionar el conector
      cancelDrag();
      const hit = candidateFor(p);
      const target: Endpoint = hit ? { node: hit.node, anchor: hit.anchor } : snapPt(p);
      const d = history.current.current;
      if (cur.kind === "edit") { commit(cur.apply(d, snapPt(p))); return; }
      if (cur.kind === "new") {
        const r = connect(d, cur.from, target, applyDefaultsToDiagramParts(defaultsRef.current).edge);
        if (r.ok) { commit(r.value.diagram); setSelectedEdge(r.value.edge.id); if (!hit) setPicker({ edgeId: r.value.edge.id, at: p }); } else setNotice(coreText(r.error.message));
      } else {
        const r = reconnectEnd(d, cur.edgeId, cur.end, target);
        if (r.ok) commit(r.value); else setNotice(coreText(r.error.message));
      }
    };
    const onKey = (k: KeyboardEvent) => { if (k.key === "Escape") cancelDrag(); };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
    window.addEventListener("keydown", onKey, true);
    stopDrag.current = () => { window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("keydown", onKey, true); };
  };

  const onAnchorDown = (nodeId: string, e: ReactPointerEvent<SVGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const n = diagram.nodes.find((x) => x.id === nodeId);
    if (!n) return;
    const p = toFlow(e);
    // Con zoom muy alejado las áreas activas de los ocho anclajes se solapan: se elige siempre el más cercano al puntero.
    const near = nearestAnchor([n], p, Infinity);
    if (near) startDrag({ kind: "new", from: { node: nodeId, anchor: near.anchor }, point: p });
  };
  const onEndDown = (edgeId: string, end: "from" | "to", e: ReactPointerEvent<SVGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    startDrag({ kind: "end", edgeId, end, point: toFlow(e) });
  };

  // Ajustes del trazado: cada gesto crea su función `apply`, que da el diagrama para cada posición del puntero (vista previa y resultado final).
  const edgeOf = (id: string) => history.current.current.edges.find((x) => x.id === id);
  const onSegmentDown = (edgeId: string, index: number, e: ReactPointerEvent<SVGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const edge = edgeOf(edgeId), path = edge && connectorPath(history.current.current, edge);
    if (!edge || !path?.vertices) return;
    const vertices = path.vertices, pins = edge.waypoints ?? [];
    startDrag({ kind: "edit", edgeId, point: toFlow(e), apply: (d, p) => { const r = setWaypoints(d, edgeId, routeWithPin(vertices, index, p, pins)); return r.ok ? r.value : d; } });
  };
  const onCurveDown = (edgeId: string, e: ReactPointerEvent<SVGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const edge = edgeOf(edgeId), path = edge && connectorPath(history.current.current, edge);
    if (!edge || !path) return;
    startDrag({ kind: "edit", edgeId, point: toFlow(e), apply: (d, p) => { const r = setCurvature(d, edgeId, curvatureForPoint(path.start, path.startDir, path.end, path.endDir, p)); return r.ok ? r.value : d; } });
  };
  const onPointDown = (edgeId: string, index: number, e: ReactPointerEvent<SVGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    setSelectedPoint({ edgeId, index });
    startDrag({ kind: "edit", edgeId, point: toFlow(e), apply: (d, p) => { const r = moveBend(d, edgeId, index, p); return r.ok ? r.value : d; } });
  };
  const applyEdit = (r: { ok: true; value: Diagram } | { ok: false; error: { message: string } }) => { if (r.ok) commit(r.value); else setNotice(coreText(r.error.message)); };
  // Doble clic sobre un tramo: agrega un punto de quiebre en ese lugar (en recto, el conector pasa a libre); acomoda a la cuadrícula si está activa.
  const addPointAt = (edgeId: string, p: Point) => {
    applyEdit(addBendAt(history.current.current, edgeId, p, snapOnRef.current ? { snap: snapPoint } : {}));
    setSelectedPoint(null);
  };
  const removePointAt = (edgeId: string, index: number) => { applyEdit(removeBend(history.current.current, edgeId, index)); setSelectedPoint(null); };
  const changeRoute = (edgeId: string, route: Route) => {
    const r = setRoute(history.current.current, edgeId, route);
    if (!r.ok) { setNotice(coreText(r.error.message)); return; }
    commit(r.value.diagram); setSelectedPoint(null);
    if (r.value.discarded) setNotice(t("diagram.routeDiscarded"));
  };

  // --- Estilo, valores predeterminados y portapapeles (spec 003, RF-11 a RF-14b) ----------------------------------------------------
  const selectedNodeIds = () => nodes.filter((n) => n.selected).map((n) => n.id);
  const copyShapes = () => {
    const clip = copySelection(history.current.current, selectedNodeIds());
    if (!clip) return;
    diagramClipboard.copyShapes(clip);
    setNotice(t("diagram.copiedShapes", { count: clip.nodes.length }));
  };
  const pasteShapes = () => {
    const c = diagramClipboard.shapes();
    if (!c) { setNotice(t("diagram.nothingToPaste")); return; }
    const r = pasteClip(history.current.current, c.clip, c.pastes);
    diagramClipboard.countPaste();
    selectAfter.current = new Set(r.nodeIds);
    setSelectedEdge(null);
    let pasted = r.diagram;
    if (gridPrefs.snap) for (const id of r.nodeIds) { const n = pasted.nodes.find((x) => x.id === id); if (n) { const q = snapPoint(n); pasted = moveNode(pasted, id, q.x, q.y); } }
    commit(pasted);
  };
  const copyFormat = (id: string) => { const f = copyStyle(history.current.current, id); if (f) { diagramClipboard.copyFormat(f); setNotice(t("diagram.formatCopied")); } };
  const pasteFormat = (targets: string[], kind: "node" | "edge") => {
    const f = diagramClipboard.format();
    if (!f || f.kind !== kind || targets.length === 0) { setNotice(t("diagram.noFormatToPaste")); return; }
    commit(pasteStyle(history.current.current, f, targets));
  };
  const shapeDefaults = defaultsApi ? {
    onUse: () => { const st = nodes.filter((n) => n.selected)[0] && diagram.nodes.find((n) => n.id === nodes.filter((x) => x.selected)[0]!.id)?.style; if (!st) return; void defaultsApi.saveShape(st).then(() => { setDefaults((d) => ({ ...d, shape: st })); setNotice(t("diagram.defaultSavedShape")); }); },
    onReset: () => void defaultsApi.reset().then(() => { setDefaults({}); setNotice(t("diagram.defaultsReset")); }),
  } : null;
  const edgeDefaults = (e: DEdge) => (defaultsApi ? {
    onUse: () => void defaultsApi.saveEdge(e.style, e.route).then(() => { setDefaults((d) => ({ ...d, edge: { style: e.style, route: e.route } })); setNotice(t("diagram.defaultSavedEdge")); }),
    onReset: () => void defaultsApi.reset().then(() => { setDefaults({}); setNotice(t("diagram.defaultsReset")); }),
  } : null);

  const hover = (id: string | null) => {
    if (hoverTimer.current) { clearTimeout(hoverTimer.current); hoverTimer.current = null; }
    if (id) setHoverNode(id);
    else hoverTimer.current = setTimeout(() => setHoverNode(null), 150);
  };

  const selectEdge = (id: string) => { setSelectedEdge(id); setSelectedPoint(null); setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n))); };
  const pickedNodes = nodes.filter((n) => n.selected);
  const selectedIds = useMemo(() => new Set(pickedNodes.map((n) => n.id)), [pickedNodes]);

  // Diagrama que se dibuja: durante un gesto muestra la vista previa; nada se guarda hasta soltar.
  const { shown, previewEdge, active } = useMemo(() => {
    if (!drag) return { shown: diagram, previewEdge: null as string | null, active: null };
    if (drag.kind === "edit") return { shown: drag.apply(diagram, snapOn ? snapPoint(drag.point) : drag.point), previewEdge: null as string | null, active: null };
    const hit = candidateFor(drag.point);
    const target: Endpoint = hit ? { node: hit.node, anchor: hit.anchor } : snapOn ? snapPoint(drag.point) : drag.point;
    const active = hit ? { node: hit.node, anchor: hit.anchor } : null;
    if (drag.kind === "new") {
      const r = connect(diagram, drag.from, target, applyDefaultsToDiagramParts(defaults).edge);
      return r.ok ? { shown: r.value.diagram, previewEdge: r.value.edge.id, active } : { shown: diagram, previewEdge: null, active };
    }
    const r = reconnectEnd(diagram, drag.edgeId, drag.end, target);
    return { shown: r.ok ? r.value : diagram, previewEdge: null, active };
  }, [diagram, drag, candidateFor, defaults, snapOn]);

  const showFor = useMemo(() => {
    const s = new Set<string>(selectedIds);
    if (hoverNode) s.add(hoverNode);
    if (drag && drag.kind !== "edit") { const reach = magnetRadius(zoom, coarse) * 3; for (const n of diagram.nodes) { const b = inflate(n, reach); if (drag.point.x >= b.x && drag.point.x <= b.x + b.w && drag.point.y >= b.y && drag.point.y <= b.y + b.h) s.add(n.id); } }
    return s;
  }, [selectedIds, hoverNode, drag, diagram.nodes, zoom, coarse]);

  const connectorName = (e: DEdge) => {
    const from = endLabel(t, shown, e.from), to = endLabel(t, shown, e.to);
    return e.label.trim() ? t("diagram.connectorNameLabel", { from, to, label: e.label }) : t("diagram.connectorName", { from, to });
  };

  const layerHandlers = useLatest({
    name: connectorName, onSelect: selectEdge, onEndDown, onSegmentDown, onCurveDown, onPointDown, onPointDouble: removePointAt,
    onAddPoint: (id: string, x: number, y: number) => addPointAt(id, toFlow({ clientX: x, clientY: y })),
    onStartLabelEdit: (id: string) => { setSelectedEdge(id); setEditingLabel(id); },
    onCommitLabel: (id: string, label: string) => { setEditingLabel(null); const cur = history.current.current; if (cur.edges.find((x) => x.id === id)?.label !== label) commit(setEdgeLabel(cur, id, label)); },
    onCancelLabelEdit: () => setEditingLabel(null),
  });

  const onKeyDown = (e: ReactKeyboardEvent) => {
    e.stopPropagation(); // el editor de la nota no debe interpretar estas teclas
    if (ro) return;
    const altGr = e.getModifierState?.("AltGraph") === true;
    // Ctrl/Cmd + Mayús + K muestra u oculta los paneles de la vista ampliada (como en diagrams.net).
    if (!altGr && (e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "k") { e.preventDefault(); setPanelsOn((v) => !v); return; }
    const mod = !altGr && (e.ctrlKey || e.metaKey);
    const inField = (e.target as HTMLElement).closest("input, textarea, select") !== null;
    const letter = (l: string) => e.key.toLowerCase() === l || e.code === `Key${l.toUpperCase()}`;
    const soleNode = !inField && !selectedEdge && selectedNodeIds().length === 1 ? selectedNodeIds()[0] : undefined;
    const arrow: Dir | undefined = ({ ArrowUp: "n", ArrowRight: "e", ArrowDown: "s", ArrowLeft: "w" } as Record<string, Dir>)[e.key];
    if (picker && e.key === "Escape") setPicker(null);
    if (soleNode && e.key === "Tab" && !mod && !e.shiftKey) { e.preventDefault(); quick("e", soleNode); return; }
    if (soleNode && mod && arrow) { e.preventDefault(); quick(arrow, soleNode); return; }
    const key = e.key.toLowerCase();
    if (!inField && !mod && !e.altKey && selectedNodeIds().length === 0 && !selectedEdge && SHAPE_KEYS[key]) { e.preventDefault(); addAtCenter(SHAPE_KEYS[key]!); return; }
    const lone = !inField && !mod && !e.altKey && selectedNodeIds().length === 1 && !selectedEdge ? selectedNodeIds()[0] : undefined;
    if (lone && (e.key === "Enter" || e.key === "F2")) { e.preventDefault(); setEdit({ id: lone }); }
    else if (lone && e.key.length === 1 && e.key !== " ") { e.preventDefault(); setEdit({ id: lone, seed: e.key }); }
    else if (!inField && !mod && selectedEdge && !selectedPoint && (e.key === "Enter" || e.key === "F2")) { e.preventDefault(); setEditingLabel(selectedEdge); }
    else if (e.key === "Escape" && dragRef.current) cancelDrag();
    else if (mod && !inField && letter("c")) { e.preventDefault(); if (e.altKey) { const id = selectedEdge ?? selectedNodeIds()[0]; if (id) copyFormat(id); } else copyShapes(); }
    else if (mod && !inField && letter("v")) { e.preventDefault(); if (e.altKey) { if (selectedEdge) pasteFormat([selectedEdge], "edge"); else pasteFormat(selectedNodeIds(), "node"); } else pasteShapes(); }
    else if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); apply(e.shiftKey ? history.current.redo() : history.current.undo()); }
    else if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); apply(history.current.redo()); }
    else if ((e.key === "Delete" || e.key === "Backspace") && selectedPoint && !inField) { e.preventDefault(); removePointAt(selectedPoint.edgeId, selectedPoint.index); }
    else if ((e.key === "Delete" || e.key === "Backspace") && selectedEdge && !inField) { e.preventDefault(); removeSelection([], [selectedEdge]); }
  };

  // Solo cuentan las formas que siguen existiendo en el diagrama (la selección de la librería puede ir un instante por detrás al borrar).
  const selectedNodes = diagram.nodes.filter((n) => selectedIds.has(n.id));
  const node = selectedNodes.length === 1 ? selectedNodes[0] : undefined;
  const edge = selectedNodes.length === 0 && selectedEdge ? diagram.edges.find((x) => x.id === selectedEdge) : undefined;

  // --- Menú emergente del elemento seleccionado (spec 004, RF-1, RF-2) -----------------------------------------------------------
  const nodeElement = (id: string) => ([...(box.current?.querySelectorAll(".react-flow__node") ?? [])].find((n) => n.getAttribute("data-id") === id) as HTMLElement | undefined) ?? null;
  const frameArea = box.current ? box.current.getBoundingClientRect() : undefined;
  const edgeAnchor = (() => {
    if (!edge) return null;
    const p = connectorPath(shown, edge);
    if (!p) return null;
    // Rectángulo (en pantalla) que contiene todo el trazado: el menú queda fuera de él, sin tapar el conector ni sus asas.
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i <= 24; i++) { const q = rf.flowToScreenPosition(pointAtPath(p, i / 24)); x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
    return { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
  })();
  void transform;
  // Diferido: con el foco en una forma, la librería procesa el mismo Esc DESPUÉS y volvería a seleccionarla si ya estuviera deseleccionada.
  const deselectAll = () => { setSelectedEdge(null); setSelectedPoint(null); setNodes((ns) => ns.map((n) => (n.selected ? { ...n, selected: false } : n))); };
  const keepOpenOn = (el: Element) => el.closest(".react-flow__node, [data-connector], [data-connector-hit], [data-anchor-hit], [data-end-hit], [data-control-hit], [data-curve-hit], [data-segment-hit]") !== null;
  const menuGroups: MenuGroup[] = [];
  if (selectedNodes.length > 0) {
    menuGroups.push({
      id: "look", label: t("canvas.menu.appearance"), hideLabel: true,
      children: (
        <ShapeStylePanel
          nodes={selectedNodes}
          onPatch={(patch) => commit(setNodeStyle(history.current.current, [...selectedIds], patch))}
          defaults={shapeDefaults}
          format={{ onCopy: () => { const id = [...selectedIds][0]; if (id) copyFormat(id); }, onPaste: () => pasteFormat([...selectedIds], "node") }}
        />
      ),
    });
    if (selectedNodes.length >= 2) menuGroups.push({
      id: "arrange", label: t("diagram.arrange.label"), hideLabel: true,
      children: (
        <div className="flex items-center gap-1">
          <Menu label={t("diagram.arrange.align")} icon="more" items={(["left", "center", "right", "top", "middle", "bottom"] as AlignMode[]).map((m) => ({ label: t(`diagram.arrange.${m}`), onSelect: () => commit(alignNodes(history.current.current, [...selectedIds], m)) }))} />
          {selectedNodes.length >= 3 && <Menu label={t("diagram.arrange.distribute")} icon="more" items={(["horizontal", "vertical"] as DistributeAxis[]).map((a) => ({ label: t(`diagram.arrange.${a}`), onSelect: () => commit(distributeNodes(history.current.current, [...selectedIds], a)) }))} />}
        </div>
      ),
    });
    if (node) menuGroups.push({
      id: "structure", label: t("canvas.menu.structure"), hideLabel: true,
      children: (
        <div className="w-full border-t border-[var(--c-border)] pt-1.5">
          {node.shape === "class" ? (
            <div className={BARE_FIELD}><TextArea label={t("diagram.text")} placeholder={t("diagram.classPlaceholder")} value={node.text} onChange={(v) => commit(setNodeText(history.current.current, node.id, v))} /></div>
          ) : isSymbolShape(node.shape) ? null : (
            <div className={BARE_FIELD}><TextField label={t("diagram.text")} placeholder={t("diagram.text")} value={node.text} onChange={(v) => commit(setNodeText(history.current.current, node.id, v))} /></div>
          )}
          <label className="mt-1.5 flex flex-col gap-1 text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{t("diagram.changeShape")}
            <Dropdown aria-label={t("diagram.changeShape")} value={node.shape} onChange={(ev) => commit(morphNodeShape(history.current.current, [node.id], ev.target.value as Shape))}>
              {SHAPES.map((sh) => <option key={sh} value={sh}>{shapeName(sh)}</option>)}
            </Dropdown>
          </label>
          {links?.find && (
            <div className="mt-1.5">
              <NodePageLink page={node.page} resolve={links.resolve} find={links.find} open={links.open} onSet={(id) => commit(setNodePage(history.current.current, node.id, id))} onCreate={createSubpageFor(links, node.text, t("app.untitled"), (id) => commit(setNodePage(history.current.current, node.id, id)))} />
            </div>
          )}
        </div>
      ),
    });
    menuGroups.push({
      id: "actions", label: t("canvas.menu.actions"), hideLabel: true,
      children: <Button variant="danger" size="sm" onClick={() => removeSelection([...selectedIds], [])} className={`${PANEL_BUTTON} gap-1.5`}><Icon name="delete" size={14} />{selectedNodes.length === 1 ? t("diagram.deleteShape") : t("diagram.deleteShape")}</Button>,
    });
  } else if (edge) {
    menuGroups.push({
      id: "look", label: t("canvas.menu.appearance"), icon: "edit",
      children: <EdgeStylePanel edge={edge} onRelation={(r) => commit(setEdgeRelation(history.current.current, [edge.id], r))} onPatch={(patch) => commit(setEdgeStyle(history.current.current, [edge.id], patch))} defaults={edgeDefaults(edge)} format={{ onCopy: () => copyFormat(edge.id), onPaste: () => pasteFormat([edge.id], "edge") }} />,
    });
    menuGroups.push({
      id: "structure", label: t("canvas.menu.structure"), icon: "link",
      children: (
        <div className="flex flex-col gap-2">
          <TextField label={t("diagram.text")} ariaLabel={t("diagram.connectorText")} value={edge.label} onChange={(v) => commit(setEdgeLabel(history.current.current, edge.id, v))} />
          <RouteControls
            edge={edge} onRoute={(r) => changeRoute(edge.id, r)} onReset={() => applyEdit(resetRoute(history.current.current, edge.id))}
            onCurvature={(v) => applyEdit(setCurvature(history.current.current, edge.id, v))} onSmooth={(v) => applyEdit(setSmooth(history.current.current, edge.id, v))}
            onPointChange={(i, p) => applyEdit(moveControlPoint(history.current.current, edge.id, i, p))} onRemovePoint={(i) => applyEdit(removeControlPoint(history.current.current, edge.id, i))}
            onAddPoint={() => { const path = connectorPath(history.current.current, edge); if (!path) return; const P = [path.start, ...(edge.points ?? []), path.end]; const a = P[P.length - 2]!, b = P[P.length - 1]!; addPointAt(edge.id, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); }}
          />
          <EdgeEnds diagram={diagram} edge={edge} onChange={(end, target) => { const r = reconnectEnd(history.current.current, edge.id, end, target); if (r.ok) commit(r.value); else setNotice(coreText(r.error.message)); }} />
        </div>
      ),
    });
    menuGroups.push({
      id: "actions", label: t("canvas.menu.actions"), icon: "more",
      children: (
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" className={PANEL_BUTTON} onClick={() => centerEnd(edge.id, "from")}>{t("diagram.centerFrom")}</Button>
          <Button size="sm" className={PANEL_BUTTON} onClick={() => centerEnd(edge.id, "to")}>{t("diagram.centerTo")}</Button>
          <Button variant="danger" size="sm" className={`${PANEL_BUTTON} gap-1.5`} onClick={() => removeSelection([], [edge.id])}><Icon name="delete" size={14} />{t("diagram.deleteConnector")}</Button>
        </div>
      ),
    });
  }
  // Menú del punto seleccionado (en lugar del del conector): «Eliminar punto» y, en 90°, «Restablecer ruta» (RF-6).
  const pointMenu = edge && selectedPoint && selectedPoint.edgeId === edge.id ? bendsOf(edge)[selectedPoint.index] : undefined;
  const pointAnchor = pointMenu ? (() => { const q = rf.flowToScreenPosition(pointMenu); return { x: q.x, y: q.y }; })() : null;
  if (pointMenu && edge && selectedPoint) {
    menuGroups.length = 0;
    menuGroups.push({
      id: "actions", label: t("canvas.menu.actions"), icon: "more",
      children: (
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" className={PANEL_BUTTON} onClick={() => removePointAt(edge.id, selectedPoint.index)}>{t("diagram.removePointAction")}</Button>
          {edge.route === "orthogonal" && <Button size="sm" className={PANEL_BUTTON} onClick={() => { applyEdit(resetRoute(history.current.current, edge.id)); setSelectedPoint(null); }}>{t("diagram.resetRoute")}</Button>}
        </div>
      ),
    });
  }
  const menuAnchor = pointAnchor ? { point: pointAnchor } : selectedNodes.length > 0 ? { element: nodeElement(selectedNodes[0]!.id) } : edgeAnchor ? { rect: edgeAnchor } : null;
  const TOOL = "!w-8 !px-0 text-[var(--c-text-muted)] hover:text-[var(--c-text)] [@media(pointer:coarse)]:!h-11 [@media(pointer:coarse)]:!w-11";
  const toolbar = (
    <>
      {SHAPES.slice(0, SHAPES.indexOf("entity")).filter((s) => uml || !isUmlShape(s)).map((s) => ( /* shortcut: las figuras v3 llegan con «Más figuras ▾» (T-030) */
        <Tooltip key={s} label={shapeName(s)}>
          <Button variant="ghost" data-shape-button={s} aria-label={shapeName(s)} onPointerDown={dragShape(s)} onClick={() => { const sup = suppressClickFor.current; if (sup && sup.shape === s && Date.now() < sup.until) { suppressClickFor.current = null; return; } addAtCenter(s); }} className={`vn-clickable ${TOOL}`}>
            <ShapeGlyph shape={s} />
          </Button>
        </Tooltip>
      ))}
      <span aria-hidden="true" className="mx-1 h-4 w-px bg-[var(--c-border)]" />
      <MoreShapes shapeName={shapeName} onPick={addAtCenter} />
      <DiagramStyleBar value={{ look: diagram.meta?.look ?? "clean", scheme: diagram.meta?.scheme ?? "semantic" }} onChange={(patch) => commit(setDiagramMeta(history.current.current, patch))} />
      {studyLabels.length > 0 && !study.active && <Button variant="ghost" size="sm" onClick={study.toggle}><Icon name="flashcard" />{t("diagrams.study.button")}</Button>}
      <Menu label={t("diagram.exportMenu.label")} icon="export" items={(["svg", "png"] as const).map((format) => ({ label: t(`diagram.exportMenu.${format}`), icon: "export" as const, onSelect: () => { void exportDiagram({ svg: diagramToSvg(history.current.current), ...(diagram.meta?.title ? { title: diagram.meta.title } : {}), format, background: "theme", themeColor: themeBackground() }, { saver: browserDiagramSaver, rasterize: rasterizeSvg }).then((r) => setNotice(r.ok ? t("diagram.exportMenu.saved") : t("diagram.exportMenu.failed"))); } }))} />
      <Menu label={t("diagram.organize.label")} icon="reflow" items={[
        { label: t("diagram.organize.layoutTB"), icon: "reflow", onSelect: () => { commit(autoLayoutDiagram(history.current.current, { direction: "TB" })); requestAnimationFrame(fit); } },
        { label: t("diagram.organize.layoutLR"), icon: "reflow", onSelect: () => { commit(autoLayoutDiagram(history.current.current, { direction: "LR" })); requestAnimationFrame(fit); } },
        { label: t("diagram.organize.copyMermaid"), icon: "copy", onSelect: () => { void navigator.clipboard?.writeText(diagramToMermaid(history.current.current)).then(() => setNotice(t("diagram.organize.copied")), () => setNotice(t("diagram.organize.copyFailed"))); } },
        ...(cards ? [{ label: t("diagram.organize.createCard"), icon: "flashcard" as const, onSelect: () => { const d = history.current.current; void cards.createCard({ front: d.meta?.title?.trim() || t("diagram.slash"), back: d.nodes.map((n) => n.text).filter((x) => x.trim() !== "").join("\n") }); } }] : []),
      ]} />
      <span aria-hidden="true" className="mx-1 h-4 w-px bg-[var(--c-border)]" />
      <Tooltip label={t("diagram.umlShapes")}>
        <Button variant="ghost" aria-label={t("diagram.umlShapes")} aria-pressed={uml} onClick={() => setUml((v) => !v)} className={`vn-clickable ${TOOL} !w-auto !px-2 text-[length:var(--text-ui-small-size)] font-medium`}>UML</Button>
      </Tooltip>
      <span aria-hidden="true" className="mx-1 h-4 w-px bg-[var(--c-border)]" />
      <IconButton icon="copy" label={t("diagram.copy")} onClick={copyShapes} className={TOOL} />
      <IconButton icon="paste" label={t("diagram.paste")} onClick={pasteShapes} className={TOOL} />
    </>
  );

  const paletteClick = (s: Shape) => { const sup = suppressClickFor.current; if (sup && sup.shape === s && Date.now() < sup.until) { suppressClickFor.current = null; return; } addAtCenter(s); };
  // Vista ampliada (estilo diagrams.net): figuras a la izquierda y formato de la selección a la derecha, en lugar del menú flotante.
  const sidebars = ro || !panelsOn ? undefined : {
    left: <ShapesPanel shapeName={shapeName} onPointerDown={dragShape} onPick={paletteClick} />,
    right: (
      <FormatPanel title={t(menuGroups.length > 0 ? "diagram.panelFormat" : "diagram.panelDiagram")}>
        {menuGroups.length > 0
          ? menuGroups.map((g) => <section key={g.id} aria-label={g.label} className="flex flex-col gap-1">{!g.hideLabel && <h4 className="m-0 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{g.label}</h4>}{g.children}</section>)
          : <>
              <DiagramStyleBar value={{ look: diagram.meta?.look ?? "clean", scheme: diagram.meta?.scheme ?? "semantic" }} onChange={(patch) => commit(setDiagramMeta(history.current.current, patch))} />
              <p className="m-0 text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("diagram.panelHint")}</p>
            </>}
      </FormatPanel>
    ),
  };

  const metaField = (kind: "title" | "caption") => <DiagramMetaField kind={kind} value={diagram.meta?.[kind] ?? ""} canEdit={!ro} onChange={(v) => commit(setDiagramMeta(history.current.current, { [kind]: v }))} />;
  return (
    <div onKeyDown={onKeyDown} contentEditable={false} className="w-full">
      {metaField("title")}
      {!ro && metaField("caption")}
      {ro && studyLabels.length > 0 && !study.active && <div className="mb-1"><Button size="sm" variant="ghost" onClick={study.toggle}><Icon name="flashcard" />{t("diagrams.study.button")}</Button></div>}
      <StudyToolbar labels={studyLabels} study={study} title={diagram.meta?.title} flashcards={cards} />
      <CanvasFrame
        testId="diagram" label={t("diagram.canvas")} height={diagram.view?.height} defaultHeight={DEFAULT_DIAGRAM_HEIGHT}
        onHeightChange={(h) => commit({ ...history.current.current, view: { height: h } })}
        toolbar={ro ? undefined : toolbar} sidebars={sidebars} onExpandedChange={setExpanded}
        zoom={{ level: zoom, min: MIN_ZOOM, max: MAX_ZOOM, onIn: () => void rf.zoomIn({ duration: animMs }), onOut: () => void rf.zoomOut({ duration: animMs }), onFit: fit, onReset: () => void rf.zoomTo(1, { duration: animMs }) }}
        history={{ canUndo: history.current.canUndo, canRedo: history.current.canRedo, onUndo: () => apply(history.current.undo()), onRedo: () => apply(history.current.redo()) }}
      >
        <div ref={box} className="vn-diagram relative h-full w-full" role="application" aria-label={t("diagram.canvas")} aria-description={t("diagram.canvasHint")}>
          <style>{RESIZE_CORNER_CSS}</style>
          <ReactFlow
            nodes={nodes} edges={[]} nodesDraggable={!ro} nodesConnectable={!ro} elementsSelectable={!ro} onlyRenderVisibleElements nodeTypes={nodeTypes} onNodesChange={onNodesChange}
            snapToGrid={snapOn} snapGrid={[GRID, GRID]}
            onNodeDrag={(_e, _n, dragged) => {
              // Guías magnéticas contra el resto de formas (solo con una arrastrada, y no con un contenedor: arrastra a sus hijos).
              const m = dragged.length === 1 ? dragged[0]! : null, cur = history.current.current, dn = m && cur.nodes.find((x) => x.id === m.id);
              if (!m || !dn || dn.shape === "container") { setGuides([]); return; }
              setGuides(computeSmartGuides({ x: m.position.x, y: m.position.y, w: dn.w, h: dn.h }, cur.nodes.filter((x) => x.id !== m.id && x.shape !== "container"), 6 / zoom).guides);
            }}
            onNodeDragStop={(_e, _n, dragged) => {
              setGuides([]);
              let d = history.current.current;
              // Un contenedor arrastra a sus hijos; los hijos que ya viajan con él no se mueven dos veces.
              const carried = new Set(dragged.flatMap((n) => (d.nodes.find((x) => x.id === n.id)?.shape === "container" ? d.nodes.filter((x) => x.parentId === n.id).map((x) => x.id) : [])));
              for (const n of dragged) {
                if (carried.has(n.id)) continue;
                let { x, y } = { x: Math.round(n.position.x), y: Math.round(n.position.y) };
                const dn = d.nodes.find((q) => q.id === n.id);
                if (dn && dn.shape !== "container" && dragged.length === 1) {
                  const g = computeSmartGuides({ x, y, w: dn.w, h: dn.h }, d.nodes.filter((q) => q.id !== n.id && q.shape !== "container"), 6 / zoom);
                  x = Math.round(g.x); y = Math.round(g.y);
                }
                d = moveNodeWithChildren(d, n.id, x, y);
                if (dn && dn.shape !== "container") d = bindNodeToContainingGroup(d, n.id);
              }
              commit(d);
            }}
            onNodeMouseEnter={(_e, n) => hover(n.id)} onNodeMouseLeave={() => hover(null)}
            onNodeClick={() => setSelectedEdge(null)}
            onPaneClick={() => { if (Date.now() - dragEndedAt.current > 400) { setSelectedEdge(null); setSelectedPoint(null); } }}
            onDelete={({ nodes: ns }) => removeSelection(ns.map((n) => n.id), [])}
            minZoom={MIN_ZOOM} maxZoom={MAX_ZOOM} deleteKeyCode={["Backspace", "Delete"]} proOptions={{ hideAttribution: true }}
          >
            {gridPrefs.show ? <Background gap={GRID} /> : null}
            {expanded ? <MiniMap pannable zoomable ariaLabel={t("diagram.minimap")} className="!bottom-12 !right-2 !border !border-[var(--c-border)] !bg-[var(--c-card)]" nodeColor="var(--c-border-control)" maskColor="var(--c-raised)" /> : null}
            <ViewportPortal>
              <ConnectorLayer part="lines" diagram={shown} selectedEdge={selectedEdge} previewEdge={previewEdge} zoom={zoom} coarse={coarse} selectedPoint={selectedPoint} editingLabel={editingLabel} lang={i18n.language} {...layerHandlers} />
              <ConnectorLayer part="handles" diagram={shown} selectedEdge={selectedEdge} previewEdge={previewEdge} zoom={zoom} coarse={coarse} selectedPoint={selectedPoint} lang={i18n.language} {...layerHandlers} />
              {!ro && node && editingId !== node.id && !drag && <QuickConnectHandles node={node} zoom={zoom} onQuick={(dir) => quick(dir, node.id)} />}
              {picker && <QuickShapePicker at={picker.at} zoom={zoom} shapeName={shapeName} onPick={pickShape} onDismiss={() => setPicker(null)} />}
              <SmartGuidesLayer guides={guides} zoom={zoom} />
              <StudyCovers labels={studyLabels} study={study} />
              <AnchorOverlay diagram={shown} showFor={showFor} selected={selectedIds} active={active} zoom={zoom} coarse={coarse} onAnchorDown={onAnchorDown} onHover={hover} />
            </ViewportPortal>
          </ReactFlow>
        </div>
      </CanvasFrame>
      {ro && metaField("caption")}

      {notice && <p role="status" data-diagram-notice="" className="text-[length:var(--text-ui-small-size)]">{notice} <Button variant="ghost" size="sm" onClick={() => setNotice(null)}>{t("diagram.dismiss")}</Button></p>}

      {menuAnchor && menuGroups.length > 0 && !expanded ? (
        <FloatingMenu
          open={!drag} anchor={menuAnchor} area={frameArea} minHeight={MENU_MIN_HEIGHT} label={t(pointMenu ? "canvas.menu.point" : selectedNodes.length > 0 ? "canvas.menu.shape" : "canvas.menu.connector")}
          {...(pointMenu ? {} : { regionLabel: t(selectedNodes.length > 0 ? "diagram.shapePanel" : "diagram.connectorPanel") })}
          groups={menuGroups} onClose={() => { window.setTimeout(deselectAll, 0); }} keepOpenOn={keepOpenOn}
        />
      ) : null}
    </div>
  );
}

/** Lienzo de diagrama de flujo (RF-9). `value` es el diagrama serializado; `onChange` recibe el nuevo texto en cada cambio. */
export function DiagramEditor(props: { value: string; onChange: (data: string) => void; editable?: boolean }) {
  return <ReactFlowProvider><Inner {...props} /></ReactFlowProvider>;
}
