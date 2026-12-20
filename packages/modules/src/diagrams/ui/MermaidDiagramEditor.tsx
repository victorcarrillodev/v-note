import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { useTranslation } from "react-i18next";
import { AreaInput, Button, ConfirmDialog, Icon, Menu } from "@vnote/shared/design";
import { useToasts } from "@vnote/shared/feedback";
import { MERMAID_KINDS, detectMermaidKind, mermaidSnippets, mermaidTemplate, type MermaidKind, type MermaidLang } from "../domain/mermaidCatalog";
import { MERMAID_TOKEN_VARS, buildMermaidInitConfig, normalizeMermaidSvg, type MermaidTokens } from "../domain/mermaidTheme";
import { canConvertMermaidToCanvas, mermaidToDiagram, type SparseDiagram } from "../domain/mermaidConvert";
import { readMermaidMeta, writeMermaidMeta } from "../domain/mermaidDirective";
import type { DiagramFileSaver, DiagramFlashcardPort } from "../ports/diagramPorts";
import { DiagramShell } from "./DiagramShell";
import { browserDiagramSaver } from "./exportDiagramDom";
import type { StudyLabel } from "./StudyOcclusionOverlay";

export type MermaidRender = (id: string, code: string, config: ReturnType<typeof buildMermaidInitConfig>) => Promise<string>;

/** Mermaid se descarga solo cuando hay un diagrama que dibujar. `parse` primero: con un error, `render` dejaría restos en el documento. */
const drawMermaid: MermaidRender = async (id, code, config) => {
  const { default: mermaid } = await import("mermaid");
  mermaid.initialize(config as Parameters<typeof mermaid.initialize>[0]);
  await mermaid.parse(code);
  return (await mermaid.render(id, code)).svg;
};

/** Dibujo para exportar: tema claro y etiquetas SVG (sin HTML incrustado), para que se vea igual fuera de la app. */
export async function drawMermaidForExport(code: string): Promise<string | null> {
  try {
    const { default: mermaid } = await import("mermaid");
    const { meta, body } = readMermaidMeta(code);
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    // Mismo tema que en pantalla (tokens y estilo del diagrama); en oscuro se usa el claro, porque el fondo exportado suele ser blanco.
    mermaid.initialize((dark
      ? { startOnLoad: false, securityLevel: "strict", theme: "default", htmlLabels: false, flowchart: { htmlLabels: false } }
      : buildMermaidInitConfig(readTokens(), { htmlLabels: false, ...(meta?.look ? { look: meta.look } : {}) })) as Parameters<typeof mermaid.initialize>[0]);
    await mermaid.parse(body);
    return normalizeMermaidSvg((await mermaid.render(`vn-export-${Math.random().toString(36).slice(2)}`, body)).svg);
  } catch {
    return null;
  }
}

const REDRAW_MS = 300;
const ZOOM_MIN = 0.25, ZOOM_MAX = 3, ZOOM_STEP = 1.25;
const isDark = () => document.documentElement.dataset.theme === "dark";
const readTokens = (): MermaidTokens => {
  const cs = getComputedStyle(document.documentElement);
  return Object.fromEntries(Object.entries(MERMAID_TOKEN_VARS).map(([k, v]) => [k, cs.getPropertyValue(v).trim()])) as MermaidTokens;
};
/** Línea del error que informa Mermaid («Parse error on line 3»), si la hay. */
export const mermaidErrorLine = (message: string): number | null => { const m = /line (\d+)/i.exec(message); return m ? Number(m[1]) : null; };

export type MermaidDiagramEditorProps = {
  code: string;
  editable: boolean;
  onChange: (code: string) => void;
  lang?: MermaidLang;
  render?: MermaidRender;
  exportRender?: (code: string) => Promise<string | null>;
  saver?: DiagramFileSaver;
  flashcards?: DiagramFlashcardPort;
  /** Sustituye el bloque por un lienzo visual con el diagrama convertido (RF-24 de la spec, T-024). */
  onConvertToCanvas?: (diagram: SparseDiagram) => void;
};

/**
 * Bloque Mermaid sobre `DiagramShell` (spec 017, RF-6, RF-22, RF-23): limpio por defecto con zoom y arrastre; «Editar código»
 * abre la vista dividida. Con un error de sintaxis se conserva el último dibujo válido y se avisa la línea.
 */
export function MermaidDiagramEditor({ code, editable, onChange, lang = "es-MX", render = drawMermaid, exportRender = drawMermaidForExport, saver = browserDiagramSaver, flashcards, onConvertToCanvas }: MermaidDiagramEditorProps) {
  const { t } = useTranslation();
  const toasts = useToasts();
  const id = `vn-mermaid-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const { meta, body } = useMemo(() => readMermaidMeta(code), [code]);
  const [draft, setDraft] = useState(body);
  const [editing, setEditing] = useState(editable && body.trim() === "");
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dark, setDark] = useState(isDark);
  const [zoom, setZoom] = useState(1);
  const [pending, setPending] = useState<{ kind: "template"; template: MermaidKind } | { kind: "convert" } | null>(null);
  const [labels, setLabels] = useState<StudyLabel[]>([]);
  const host = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const kind = detectMermaidKind(draft);

  useEffect(() => setDraft(body), [body]);
  useEffect(() => {
    if (typeof MutationObserver === "undefined") return;
    const o = new MutationObserver(() => setDark(isDark()));
    o.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (draft.trim() === "") { setSvg(null); setError(null); return; }
    let alive = true;
    const timer = setTimeout(() => {
      const config = buildMermaidInitConfig(readTokens(), { dark, ...(meta?.look ? { look: meta.look } : {}) });
      render(id, draft, config).then(
        (out) => { if (alive) { setSvg(normalizeMermaidSvg(out)); setError(null); } },
        // El último SVG válido se queda: solo se añade el aviso.
        (e: unknown) => { if (alive) setError(e instanceof Error ? e.message : String(e)); },
      );
    }, REDRAW_MS);
    return () => { alive = false; clearTimeout(timer); };
  }, [draft, dark, meta?.look, id, render]);
  // Etiquetas del dibujo para el Modo Repaso, en coordenadas de la capa.
  // shortcut: las tapas se calculan con el zoom y el desplazamiento del momento; si se mueve el dibujo durante el repaso quedan desfasadas hasta salir y entrar.
  useLayoutEffect(() => {
    const el = host.current;
    if (!el || !svg) { setLabels([]); return; }
    const base = el.getBoundingClientRect();
    const picked: Element[] = [];
    for (const n of el.querySelectorAll(".nodeLabel, .edgeLabel, text")) {
      if (!n.textContent?.trim() || picked.some((p) => p.contains(n) || n.contains(p))) continue;
      picked.push(n);
    }
    setLabels(picked.map((n, i) => { const r = n.getBoundingClientRect(); return { id: `l${i}`, text: n.textContent!.trim(), rect: { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height } }; }));
  }, [svg, zoom]);

  const change = (next: string) => { setDraft(next); onChange(meta ? writeMermaidMeta(next, meta) : next); };
  const applyTemplate = (k: MermaidKind) => change(mermaidTemplate(k, lang));
  const pickTemplate = (k: MermaidKind) => (draft.trim() === "" ? applyTemplate(k) : setPending({ kind: "template", template: k }));
  const addSnippet = (insert: string) => change(`${draft.replace(/\s+$/, "")}\n${insert}`);
  const convert = () => {
    const d = mermaidToDiagram(draft);
    if (d && onConvertToCanvas) onConvertToCanvas(d);
    else toasts.add({ key: "mermaid-convert-failed", tone: "info", message: t("diagrams.mermaid.convertFailed") });
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    e.stopPropagation();
    if (e.key !== "Tab" || e.shiftKey) return;
    e.preventDefault();
    const ta = e.currentTarget, at = ta.selectionStart;
    change(`${draft.slice(0, at)}  ${draft.slice(ta.selectionEnd)}`);
    requestAnimationFrame(() => ta.setSelectionRange(at + 2, at + 2));
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => { if (e.button === 0 && host.current) drag.current = { x: e.clientX, y: e.clientY, left: host.current.scrollLeft, top: host.current.scrollTop }; };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current, el = host.current;
    if (!d || !el) return;
    el.scrollLeft = d.left - (e.clientX - d.x);
    el.scrollTop = d.top - (e.clientY - d.y);
  };
  const errorLine = error ? mermaidErrorLine(error) : null;

  const tools = (
    <>
      <Button size="sm" variant="ghost" aria-expanded={editing} onClick={() => setEditing((v) => !v)}><Icon name="code" />{t(editing ? "diagrams.mermaid.hideCode" : "diagrams.mermaid.editCode")}</Button>
      <Menu label={t("diagrams.mermaid.templates")} icon="board" items={MERMAID_KINDS.map((k) => ({ label: t(`diagrams.mermaid.kinds.${k}`), onSelect: () => pickTemplate(k) }))} />
      {onConvertToCanvas && canConvertMermaidToCanvas(draft) && <Button size="sm" variant="ghost" onClick={() => setPending({ kind: "convert" })}>{t("diagrams.mermaid.convertToCanvas")}</Button>}
    </>
  );
  const preview = (
    <div ref={host} data-mermaid-preview className="h-full cursor-grab overflow-auto active:cursor-grabbing" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={() => (drag.current = null)} onPointerLeave={() => (drag.current = null)}>
      {svg && <div data-testid="mermaid-drawing" className="flex min-h-full origin-top-left justify-center" style={{ transform: `scale(${zoom})` }} dangerouslySetInnerHTML={{ __html: svg }} />}
      {!svg && !error && <p className="p-4 text-center text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("diagrams.mermaid.empty")}</p>}
    </div>
  );

  return (
    <div contentEditable={false} data-mermaid-editor className="flex flex-col gap-2">
      <DiagramShell
        editable={editable}
        meta={meta}
        onMetaChange={(patch) => onChange(writeMermaidMeta(draft, { ...meta, ...patch }))}
        tools={tools}
        zoom={{ zoomIn: () => setZoom((z) => Math.min(ZOOM_MAX, z * ZOOM_STEP)), zoomOut: () => setZoom((z) => Math.max(ZOOM_MIN, z / ZOOM_STEP)), reset: () => setZoom(1), fit: () => setZoom(1) }}
        study={{ labels, flashcards }}
        exporter={{ getSvg: () => exportRender(draft), saver }}
      >
        {editable && editing ? (
          <div className="grid h-full grid-rows-2 gap-2 md:grid-cols-2 md:grid-rows-1">
            <div className="flex min-h-0 flex-col gap-1">
              {kind && (
                <div role="group" aria-label={t("diagrams.mermaid.snippets")} className="flex flex-wrap gap-1">
                  {mermaidSnippets(kind).map((s) => <Button key={s.id} size="sm" variant="ghost" onClick={() => addSnippet(s.insert)}>{s.insert.trim().split("\n")[0]}</Button>)}
                </div>
              )}
              <AreaInput aria-label={t("diagrams.mermaid.source")} spellCheck={false} value={draft} onChange={(e) => change(e.target.value)} onKeyDown={onKey}
                placeholder={"graph TD\n  A --> B"} className="min-h-0 flex-1 resize-none font-[family-name:var(--font-mono)]" />
            </div>
            {preview}
          </div>
        ) : preview}
      </DiagramShell>
      {error && (
        <p role="alert" className="whitespace-pre-wrap text-[length:var(--text-ui-small-size)] text-[var(--c-danger)]">
          {errorLine ? t("diagrams.mermaid.syntaxLine", { line: errorLine }) : t("diagrams.mermaid.syntaxError")}
        </p>
      )}
      <ConfirmDialog open={pending !== null} onOpenChange={(o) => { if (!o) setPending(null); }} tone="primary"
        title={t(pending?.kind === "convert" ? "diagrams.mermaid.convertTitle" : "diagrams.mermaid.replaceTitle")}
        description={t(pending?.kind === "convert" ? "diagrams.mermaid.convertBody" : "diagrams.mermaid.replaceBody")}
        confirmLabel={t(pending?.kind === "convert" ? "diagrams.mermaid.convertConfirm" : "diagrams.mermaid.replaceConfirm")}
        cancelLabel={t("diagrams.mermaid.cancel")}
        onConfirm={() => { if (pending?.kind === "template") applyTemplate(pending.template); else if (pending?.kind === "convert") convert(); }} />
    </div>
  );
}
