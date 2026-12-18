import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { PageNode } from "@vnote/modules/content";
import type { Workspace } from "@vnote/modules/workspaces";
import { DatabasePage, ExportDialog, PageBody, PageHeader, PageStyleScope, WorkspaceController, useWorkspace } from "@vnote/modules/editor/ui";
import { GuideInteractivePanel, type GuideFeatureId } from "@vnote/modules/guide/ui";
import type { StickyService } from "@vnote/modules/stickies";
import { PageRelatedStickies, type RelatedStickyItem } from "@vnote/modules/stickies/ui";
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

export function PageArea({
  controller,
  workspace,
  renderPageBody,
  exporter,
  onGoToPersonal,
  onTryFeature,
  stickyService,
  stickiesVersion = 0,
  onOpenSticky,
  onCreateStickyForPage,
}: {
  controller: WorkspaceController;
  workspace: Workspace;
  renderPageBody: AppProps["renderPageBody"];
  exporter?: NonNullable<ReturnType<typeof useServices>["exporter"]>;
  onGoToPersonal?: () => void;
  onTryFeature?: (feature: GuideFeatureId) => void;
  stickyService?: StickyService | null;
  stickiesVersion?: number;
  onOpenSticky?: (boardId: string, noteId: string) => void;
  onCreateStickyForPage?: (pageTitle: string) => void;
}) {
  const { t } = useTranslation();
  const snap = useWorkspace(controller);
  const { backup, exporter: exporterSvc } = useServices();
  // Los archivos de la portada viven en el almacén del espacio (escritorio y web los aportan por el respaldo o la exportación).
  // Una sola instancia por espacio: si cambiara en cada render, la imagen de la portada se volvería a cargar (parpadeo).
  const assetsRuntime = backup ?? exporterSvc;
  const assets = useMemo(() => assetsRuntime?.assetsFor(workspace.location), [assetsRuntime, workspace.location]);
  const [exporting, setExporting] = useState<string | null>(null);
  const [relatedStickies, setRelatedStickies] = useState<RelatedStickyItem[]>([]);
  const currentPage = snap.selectedId ? findPage(snap.tree, snap.selectedId) : null;
  const currentTitle = currentPage?.title ?? "";

  useEffect(() => {
    let alive = true;
    if (!stickyService || !currentTitle.trim()) {
      setRelatedStickies([]);
      return;
    }
    void stickyService.listLinkedToPage(currentTitle).then((list) => {
      if (!alive) return;
      setRelatedStickies(
        list.map((n) => ({
          id: n.id,
          boardId: n.boardId,
          title: n.title,
          snippet: n.body.replace(/\[\[[^\]]+\]\]/g, "").trim().slice(0, 120),
          color: n.color,
        })),
      );
    });
    return () => { alive = false; };
  }, [stickyService, currentTitle, stickiesVersion]);

  // Sin página abierta (espacio nuevo, o tras eliminar la que se veía) se dice qué hacer en vez de dejar el área en blanco.
  if (!snap.selectedId) return (
    <div className="flex min-h-96 items-center justify-center p-8">
      <EmptyState illustration="pages" title={t("page.noneOpen")} hint={t("page.noneOpenHint")} action={{ label: t("page.createFirst"), onClick: () => void controller.createPage(null) }} />
    </div>
  );
  const kind = currentPage?.kind ?? null;
  const pageStyle = currentPage?.style ?? {};
  const isGuideWorkspace = workspace.name === t("guide.workspaceName");
  const guideMode = isGuideWorkspace && currentPage
    ? (currentPage.title === "Introducción rápida" || currentPage.title === "Quick introduction")
      ? "quickIntro"
      : (currentPage.title === "Guía completa a detalle" || currentPage.title === "Complete detailed guide")
        ? "detailedGuide"
        : null
    : null;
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
      <div data-tour="editor-area">
        <PageHeader controller={controller} pageId={snap.selectedId} assets={assets} workspaceName={workspace.name} {...(onExport ? { onExport } : {})} />
        {renderPageBody?.(snap.selectedId, controller, workspace)}
        {guideMode && (
          <GuideInteractivePanel
            mode={guideMode}
            {...(onGoToPersonal ? { onGoToPersonal } : {})}
            {...(onTryFeature ? { onTryFeature } : {})}
          />
        )}
        {!guideMode && currentPage && currentPage.title.trim() && stickyService && onOpenSticky && onCreateStickyForPage && (
          <PageRelatedStickies
            items={relatedStickies}
            onOpenSticky={onOpenSticky}
            onCreateForPage={() => onCreateStickyForPage(currentPage.title)}
          />
        )}
      </div>
      {dialog}
    </PageBody>
  );
}
