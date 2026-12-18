import { useSyncExternalStore, type ReactNode } from "react";
import type { Page, PageNode } from "@vnote/modules/content";
import type { WorkspaceController } from "@vnote/modules/editor/ui";
import { useWorkspace } from "@vnote/modules/editor/ui";
import { useTranslation } from "react-i18next";
import { HeaderBar } from "@vnote/modules/settings/ui";
import { saveStatusStore } from "@vnote/modules/settings/ui";
import { Button, Menu } from "@vnote/shared/design";
import { PageOptionsMenu } from "@vnote/modules/editor/ui";
import { SPELL_REVIEW_EVENT } from "@vnote/modules/spellcheck";
import { useSpellcheckServices } from "@vnote/modules/spellcheck/ui";

function find(tree: readonly PageNode[], id: string): Page | null {
  const stack = [...tree];
  while (stack.length) { const n = stack.pop()!; if (n.page.id === id) return n.page; stack.push(...n.children); }
  return null;
}

/** Cabecera del marco para la página abierta: ruta de ancestros, estado de guardado y opciones de página. */
export function AppHeader({ controller, onNavigate, now, status: syncStatus, onSave, onRepeatTour, onOpenGuide }: { controller: WorkspaceController; onNavigate: (id: string) => void; now: () => number; status?: ReactNode; onSave?: () => void; onRepeatTour?: () => void; onOpenGuide?: () => void }) {
  const snap = useWorkspace(controller);
  const status = useSyncExternalStore(saveStatusStore.subscribe, saveStatusStore.getSnapshot);
  const { t } = useTranslation();
  const spell = useSpellcheckServices();
  const current = snap.selectedId ? find(snap.tree, snap.selectedId) : null;
  const crumbs = current ? [...snap.breadcrumbs, current].map((p) => ({ id: p.id, title: p.title })) : [];
  const helpItems = [
    ...(onRepeatTour ? [{ label: t("help.repeatTour"), icon: "tip" as const, onSelect: onRepeatTour }] : []),
    ...(onOpenGuide ? [{ label: t("help.openGuide"), icon: "note" as const, onSelect: onOpenGuide }] : []),
  ];
  return (
    <div className="flex items-center justify-between w-full min-w-0 gap-2">
      {/* Izquierda: migas de pan + estado de guardado (en línea) */}
      <div className="flex items-center gap-2 min-w-0">
        <HeaderBar crumbs={crumbs} onNavigate={onNavigate} status={status} onRetry={() => saveStatusStore.retry()} {...(current ? { lastEditedAt: current.updatedAt, now: now() } : {})} />
      </div>
      {/* Derecha: estado de sincronización, Guardar (guarda y sincroniza si hay respaldo), ayuda y opciones */}
      <div className="flex items-center gap-2 shrink-0">
        {syncStatus}
        {current && spell?.settings().enabled && <Button size="sm" variant="ghost" onClick={() => window.dispatchEvent(new Event(SPELL_REVIEW_EVENT))}>{t("spell.panel.short")}</Button>}
        {(current || onSave) && <Button size="sm" onClick={() => { saveStatusStore.retry(); onSave?.(); }}>{t("header.save")}</Button>}
        {helpItems.length > 0 && <Menu label={t("help.label")} icon="info" items={helpItems} />}
        {current && <PageOptionsMenu controller={controller} pageId={current.id} />}
      </div>
    </div>
  );
}
