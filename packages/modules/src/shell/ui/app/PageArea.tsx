import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { PageNode } from "@vnote/modules/content";
import type { Workspace } from "@vnote/modules/workspaces";
import { DatabasePage, ExportDialog, PageBody, PageHeader, PageStyleScope, WorkspaceController, useWorkspace } from "@vnote/modules/editor/ui";
import { EmptyState } from "@vnote/shared/feedback";
import { useServices } from "./services";
import type { AppProps } from "./App";

function findPage(nodes: readonly PageNode[], id: string): PageNode["page"] | null {
  for (const n of nodes) {
    if (n.page.id === id) return n.page;
    const f = findPage(n.children, id);
    if (f) return f;
  }
  return null;
}

function findKind(nodes: readonly { page: { id: string; kind: string }; children: readonly never[] }[] | readonly PageNode[], id: string): string | null {
  for (const n of nodes as readonly PageNode[]) {
    if (n.page.id === id) return n.page.kind;
    const k = findKind(n.children, id);
    if (k) return k;
  }
  return null;
}

export function PageArea({ controller, workspace, renderPageBody, exporter }: { controller: WorkspaceController; workspace: Workspace; renderPageBody: AppProps["renderPageBody"]; exporter?: NonNullable<ReturnType<typeof useServices>["exporter"]> }) {
  const { t } = useTranslation();
  const snap = useWorkspace(controller);
  const { backup, exporter: exporterSvc } = useServices();
  // Los archivos de la portada viven en el almacén del espacio (escritorio y web los aportan por el respaldo o la exportación).
  // Una sola instancia por espacio: si cambiara en cada render, la imagen de la portada se volvería a cargar (parpadeo).
  const assetsRuntime = backup ?? exporterSvc;
  const assets = useMemo(() => assetsRuntime?.assetsFor(workspace.location), [assetsRuntime, workspace.location]);
  const [exporting, setExporting] = useState<string | null>(null);
  // Sin página abierta (espacio nuevo, o tras eliminar la que se veía) se dice qué hacer en vez de dejar el área en blanco.
  if (!snap.selectedId) return (
    <div className="flex min-h-96 items-center justify-center p-8">
      <EmptyState illustration="pages" title={t("page.noneOpen")} hint={t("page.noneOpenHint")} action={{ label: t("page.createFirst"), onClick: () => void controller.createPage(null) }} />
    </div>
  );
  const kind = findKind(snap.tree, snap.selectedId);
  const pageStyle = findPage(snap.tree, snap.selectedId)?.style ?? {};
  const dialog = exporting && exporter ? (
    <ExportDialog key={exporting} controller={controller} pageId={exporting} assets={exporter.assetsFor(workspace.location)} runtime={exporter.runtime} onClose={() => setExporting(null)} />
  ) : null;
  const onExport = exporter ? (id: string) => setExporting(id) : undefined;
  if (kind === "database" || kind === "board") {
    return (
      <PageStyleScope as="article" style={pageStyle} className="mx-auto max-w-6xl p-6">
        <PageHeader controller={controller} pageId={snap.selectedId} assets={assets} workspaceName={workspace.name} {...(onExport ? { onExport } : {})} />
        <DatabasePage key={snap.selectedId} controller={controller} pageId={snap.selectedId} assets={assets} />
        {dialog}
      </PageStyleScope>
    );
  }
  return (
    <PageBody style={pageStyle}>
      <PageHeader controller={controller} pageId={snap.selectedId} assets={assets} workspaceName={workspace.name} {...(onExport ? { onExport } : {})} />
      {renderPageBody?.(snap.selectedId, controller, workspace)}
      {dialog}
    </PageBody>
  );
}
