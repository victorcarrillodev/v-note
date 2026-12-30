import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { EmptyState } from "@vnote/shared/feedback";
import type { PageNode } from "@vnote/modules/content";
import { PageTree } from "@vnote/modules/content/ui";
import type { WorkspaceController } from "@vnote/modules/editor/ui";
import { useWorkspace } from "@vnote/modules/editor/ui";
import { Icon, PlainButton, Tooltip, type ContextMenuItem } from "@vnote/shared/design";
import { Button } from "@vnote/shared/design";
import { InlineAlert } from "@vnote/shared/design";
import { useShell } from "@vnote/modules/settings/ui";
import { useUndoToast } from "@vnote/shared/feedback";

export function Sidebar({ controller, onOpenTrash, onPageOpened, onSearch, searchCombo, height = 480, rowHeight }: {
  controller: WorkspaceController;
  /** Si se da, añade el acceso a la papelera bajo el árbol (la aplicación lo muestra entre los accesos inferiores). */
  onOpenTrash?: () => void;
  onPageOpened?: (id: string) => void;
  /** Abre la paleta (el campo «Buscar» de la barra lateral). */
  onSearch?: () => void;
  /** Atajo de la paleta, ya formateado para la plataforma, para mostrarlo junto a «Buscar». */
  searchCombo?: string;
  height?: number;
  rowHeight?: number;
}) {
  const { t } = useTranslation();
  const announce = useUndoToast();
  const snap = useWorkspace(controller);
  const { closeOverlay } = useShell();
  // El árbol está virtualizado y necesita un alto en píxeles: se mide el hueco disponible para no dejar espacio vacío debajo.
  const [treeBox, setTreeBox] = useState<HTMLDivElement | null>(null);
  const [measured, setMeasured] = useState(0);
  useEffect(() => {
    if (!treeBox || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => setMeasured(treeBox.clientHeight));
    observer.observe(treeBox);
    return () => observer.disconnect();
  }, [treeBox]);

  const open = (id: string) => { void controller.select(id).then(() => { onPageOpened?.(id); closeOverlay(); }); };
  const create = async (parentId: string | null) => {
    const r = await controller.createPage(parentId);
    if (r.ok) { onPageOpened?.(r.value.id); closeOverlay(); }
  };

  const contextItems = (node: PageNode): ContextMenuItem[] => {
    const id = node.page.id;
    return [
      { label: t("sidebar.rowOpen"), icon: "note", onSelect: () => open(id) },
      { label: t("sidebar.newSubpage"), icon: "create", onSelect: () => void create(id) },
      "separator",
      { label: node.page.favorite ? t("page.unfavorite") : t("page.favorite"), icon: "favorite", onSelect: () => void controller.toggleFavorite(id) },
      { label: t("page.duplicate"), icon: "duplicate", onSelect: () => void controller.duplicateUndoable(id, { withChildren: false }).then((r) => { if (r.ok) announce("duplicate", t("toast.duplicated"), r.value.undo); }) },
      ...(node.children.length > 0 ? [{ label: t("page.duplicateWithChildren"), icon: "duplicate" as const, onSelect: () => void controller.duplicateUndoable(id, { withChildren: true }).then((r) => { if (r.ok) announce("duplicate", t("toast.duplicated"), r.value.undo); }) }] : []),
      "separator",
      { label: t("sidebar.rowTrash"), icon: "delete", danger: true, onSelect: () => void controller.trashPageUndoable(id).then((r) => { if (r.ok) announce("trash", t("toast.trashed"), r.value.undo); }) },
    ];
  };

  return (
    <nav aria-label={t("sidebar.pages")} className="flex h-full flex-col gap-2 p-2">
      {onSearch && (
        <PlainButton data-tour="search-trigger" onClick={onSearch} className="flex h-8 items-center gap-2 rounded-[var(--radius-base)] bg-[var(--c-raised)] px-2 text-left text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)] hover:bg-[var(--c-raised)]">
          <Icon name="search" />
          <span className="flex-1">{t("app.search")}</span>
          {searchCombo && <kbd className="rounded-[var(--radius-xs)] bg-[var(--c-raised)] px-1 font-mono text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{searchCombo}</kbd>}
        </PlainButton>
      )}
      <div className="flex flex-wrap gap-1">
        <Button data-tour="new-page" size="sm" variant="ghost" onClick={() => void create(null)}><Icon name="create" />{t("sidebar.newPage")}</Button>
        <Button size="sm" variant="ghost" disabled={!snap.selectedId} onClick={() => void create(snap.selectedId)}><Icon name="create" />{t("sidebar.newSubpage")}</Button>
        <Button size="sm" variant="ghost" onClick={() => void controller.createDatabase(null).then((r) => { if (r.ok) { onPageOpened?.(r.value.id); closeOverlay(); } })}><Icon name="database" />{t("sidebar.newDatabase")}</Button>
        <Button size="sm" variant="ghost" onClick={() => void controller.createDatabase(null, "board").then((r) => { if (r.ok) { onPageOpened?.(r.value.id); closeOverlay(); } })}><Icon name="board" />{t("sidebar.newBoard")}</Button>
      </div>

      {snap.notice === "MOVE_TO_DESCENDANT" && (
        <InlineAlert tone="warning" onDismiss={controller.dismissNotice} dismissLabel={t("sidebar.closeNotice")}>{t("page.moveToDescendant")}</InlineAlert>
      )}

      {snap.favorites.length > 0 && (
        <section role="region" aria-label={t("app.favorites")}>
          <h2 className="flex items-center gap-1 px-1 text-[length:var(--text-label-size)] font-semibold uppercase text-[var(--c-text-muted)]"><Icon name="favorite" size={14} />{t("app.favorites")}</h2>
          <ul>
            {snap.favorites.map((p) => (
              <li key={p.id}>
                <Tooltip label={p.title.trim() === "" ? t("app.untitled") : p.title}>
                  <PlainButton onClick={() => open(p.id)} className="flex h-8 w-full items-center truncate rounded-[var(--radius-base)] px-2 text-left text-[length:var(--text-ui-small-size)] hover:bg-[var(--c-raised)]">
                    {p.title.trim() === "" ? t("app.untitled") : p.title}
                  </PlainButton>
                </Tooltip>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div ref={setTreeBox} className="min-h-0 flex-1 overflow-hidden">
        {snap.tree.length === 0 ? (
          <EmptyState illustration="pages" title={t("sidebar.empty")} />
        ) : (
          <PageTree nodes={snap.tree} expanded={snap.expanded} selectedId={snap.selectedId} onSelect={open} onToggle={controller.toggleExpanded} onCreateChild={(id) => void create(id)} contextItems={contextItems} onMove={(id, tg) => void controller.movePageUndoable(id, tg.parentId, tg.afterId === undefined ? {} : { afterId: tg.afterId }).then((r) => { if (r.ok) announce("move-page", t("toast.moved"), r.value.undo); })} height={measured || height} {...(rowHeight ? { rowHeight } : {})} />
        )}
      </div>

      {onOpenTrash && <PlainButton onClick={onOpenTrash} className="flex h-8 items-center gap-2 rounded-[var(--radius-base)] px-2 text-left text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)] hover:bg-[var(--c-raised)] hover:text-[var(--c-text)]"><Icon name="delete" />{t("app.trash")}</PlainButton>}
    </nav>
  );
}
