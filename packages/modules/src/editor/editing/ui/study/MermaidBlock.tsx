import { AreaInput } from "@vnote/shared/design";
import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Dropdown } from "@vnote/shared/design";
import { Button } from "@vnote/shared/design";
import { Icon, cx } from "@vnote/shared/design";
import { MermaidDiagramEditor, drawMermaidForExport, type MermaidRender } from "@vnote/modules/diagrams/ui";
import type { SparseDiagram } from "@vnote/modules/diagrams";
import { parseDiagram, serializeDiagram } from "@vnote/modules/content";
import { STUDY_BODY, STUDY_CARD, STUDY_HEAD, STUDY_MONO, STUDY_SOURCE } from "./studyStyles";

/** Puntos de partida para cada tipo de diagrama. */
export const MERMAID_EXAMPLES = {
  flow: "graph TD\n  A[Inicio] --> B{¿Condición?}\n  B -- Sí --> C[Procesar]\n  B -- No --> D[Fin]",
  sequence: "sequenceDiagram\n  Cliente->>Servidor: Petición\n  Servidor-->>Cliente: Respuesta",
  classes: "classDiagram\n  class Pila {\n    +push(x)\n    +pop()\n  }",
  states: "stateDiagram-v2\n  [*] --> Pendiente\n  Pendiente --> Hecho\n  Hecho --> [*]",
} as const;

type Drawing = { svg: string } | { error: string } | null;
const REDRAW_MS = 300;

/** Mermaid se descarga solo cuando hay un diagrama que dibujar. `strict`: sin scripts ni HTML del usuario. */
async function draw(id: string, code: string, dark: boolean): Promise<string> {
  const { default: mermaid } = await import("mermaid");
  mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: dark ? "dark" : "default" });
  await mermaid.parse(code); // con un error de sintaxis, `render` dejaría restos en el documento
  return (await mermaid.render(id, code)).svg;
}

// El dibujo para exportar vive ahora en el módulo de diagramas; se re-exporta por compatibilidad.
export { drawMermaidForExport };

/** Bloque `mermaid` del editor (spec 017, T-025): el editor unificado de diagramas, con convertir a lienzo y crear tarjeta. */
export function MermaidBlockEditor({ code, editable, onChange, onReplaceWithDiagram, onCreateCard, render }: {
  code: string; editable: boolean; onChange: (code: string) => void;
  onReplaceWithDiagram: (data: string) => void; onCreateCard: (card: { front: string; back: string }) => void; render?: MermaidRender;
}) {
  const { i18n } = useTranslation();
  return (
    <MermaidDiagramEditor code={code} editable={editable} onChange={onChange} lang={i18n.language === "en" ? "en" : "es-MX"} {...(render ? { render } : {})}
      flashcards={{ createCard: ({ front, back }) => onCreateCard({ front, back }) }}
      {...(editable ? { onConvertToCanvas: (d: SparseDiagram) => { const r = parseDiagram(JSON.stringify(d)); if (r.ok) onReplaceWithDiagram(serializeDiagram(r.value)); } } : {})} />
  );
}

/** Vista anterior del bloque (código + dibujo), conservada por compatibilidad. */
export function MermaidView({ code, editable, onChange, render = draw }: { code: string; editable: boolean; onChange: (code: string) => void; render?: typeof draw }) {
  const { t } = useTranslation();
  const id = `vn-mermaid-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [draft, setDraft] = useState(code);
  const [editing, setEditing] = useState(code.trim() === "");
  const [drawing, setDrawing] = useState<Drawing>(null);
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === "dark");
  useEffect(() => setDraft(code), [code]);
  const change = (value: string) => { setDraft(value); onChange(value); };
  useEffect(() => {
    if (typeof MutationObserver === "undefined") return;
    const observer = new MutationObserver(() => setDark(document.documentElement.dataset.theme === "dark"));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (draft.trim() === "") { setDrawing(null); return; }
    let alive = true;
    const timer = setTimeout(() => {
      render(id, draft, dark).then((svg) => { if (alive) setDrawing({ svg }); }, (e: unknown) => { if (alive) setDrawing({ error: e instanceof Error ? e.message : String(e) }); });
    }, REDRAW_MS);
    return () => { alive = false; clearTimeout(timer); };
  }, [draft, dark, id, render]);
  return (
    <div className={STUDY_CARD} contentEditable={false}>
      <div className={STUDY_HEAD}>
        <Icon name="graph" size={16} /><strong>{t("study.mermaid.slash")}</strong>
        {editable && (
          <>
            {/* Los ejemplos solo se ofrecen con el bloque vacío o recién abierto: nunca pisan código sin querer. */}
            {editing && draft.trim() === "" && (
              <Dropdown aria-label={t("study.mermaid.example")} value="" onChange={(e) => { const k = e.target.value as keyof typeof MERMAID_EXAMPLES; if (MERMAID_EXAMPLES[k]) change(MERMAID_EXAMPLES[k]); }}>
                <option value="">{t("study.mermaid.example")}</option>
                {Object.keys(MERMAID_EXAMPLES).map((k) => <option key={k} value={k}>{t(`study.mermaid.${k}`)}</option>)}
              </Dropdown>
            )}
            <Button size="sm" variant="ghost" aria-expanded={editing} onClick={() => setEditing((v) => !v)}>{editing ? t("study.mermaid.hide") : t("study.mermaid.show")}</Button>
          </>
        )}
      </div>
      <div className={STUDY_BODY}>
        {drawing && "svg" in drawing && <div className="vn-mermaid flex justify-center overflow-x-auto" data-testid="mermaid-drawing" dangerouslySetInnerHTML={{ __html: drawing.svg }} />}
        {drawing && "error" in drawing && <p role="alert" className="whitespace-pre-wrap text-[length:var(--text-ui-small-size)] text-[var(--c-danger)]">{t("study.mermaid.error")} {drawing.error}</p>}
        {draft.trim() === "" && <p className="text-center text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("study.mermaid.empty")}</p>}
        {editable && editing && (
          <AreaInput bare
            rows={Math.min(16, Math.max(5, draft.split("\n").length))} spellCheck={false} aria-label={t("study.mermaid.source")} placeholder={"graph TD\n  A --> B"} className={cx(STUDY_SOURCE, STUDY_MONO)} value={draft}
            onChange={(e) => change(e.target.value)} onKeyDown={(e) => e.stopPropagation()}
          />
        )}
      </div>
    </div>
  );
}
