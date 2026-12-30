import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { DatabaseController } from "./databaseController";
import { useDatabase } from "./useDatabase";
import { activeChips, removeChip, type Chip } from "./toolbar";
import { Button, IconButton, TextField, cx } from "@vnote/shared/design";

/** Búsqueda como en Notion: un icono que se despliega en un campo; queda abierto mientras haya texto. Filtra por título y texto sin tocar la vista guardada. */
export function DatabaseSearch({ controller }: { controller: DatabaseController }) {
  const { t } = useTranslation();
  const snap = useDatabase(controller);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const input = () => box.current?.querySelector("input");
  const shown = open || snap.keyword !== "";
  return (
    <span ref={box} className="inline-flex items-center [&_label]:sr-only" onBlur={() => setOpen(false)} onKeyDown={(e) => { if (e.key === "Escape") { void controller.setKeyword(""); setOpen(false); input()?.blur(); } }}>
      <IconButton icon="search" label={t("databases.search")} aria-expanded={shown} onClick={() => { setOpen(true); requestAnimationFrame(() => input()?.focus()); }} className={cx(shown && "hidden")} />
      <TextField
        type="search"
        label={t("databases.keyword")}
        placeholder={t("databases.keywordPlaceholder")}
        value={snap.keyword}
        onChange={(v) => void controller.setKeyword(v)}
        className={cx("transition-[width,opacity] duration-[var(--motion-slow)] motion-reduce:transition-none", shown ? "w-48 opacity-100" : "w-0 border-0 px-0 opacity-0")}
      />
    </span>
  );
}

/** Chips de filtro, orden y agrupación activos de la vista (RF-6.2). */
export function DatabaseToolbar({ controller, onEditFilters }: { controller: DatabaseController; onEditFilters: () => void }) {
  const { t } = useTranslation();
  const snap = useDatabase(controller);
  const view = snap.views.find((v) => v.id === snap.activeViewId);
  const chips = view ? activeChips(view.config, snap.properties) : [];
  const text = (c: Chip) => (c.kind === "filter" ? `${c.label} ${t(`databases.op.${c.detail.split(" ")[0]}`, { defaultValue: c.detail.split(" ")[0] })}${c.detail.includes(" ") ? ` ${c.detail.slice(c.detail.indexOf(" ") + 1)}` : ""}` : c.kind === "sort" ? `${t("databases.chipSort")}: ${c.label} ${c.detail === "asc" ? "↑" : "↓"}` : `${t("databases.chipGroup")}: ${c.label}`);
  if (chips.length === 0) return null;
  return (
    <ul aria-label={t("databases.activeChips")} className="flex flex-wrap gap-1">
      {chips.map((c) => (
        <li key={c.key} className="inline-flex items-center gap-1 rounded-full bg-[var(--c-raised)] pl-3 pr-1 text-[length:var(--text-ui-small-size)]">
          <Button size="sm" variant="ghost" aria-label={`${text(c)}. ${t("databases.editChip", { name: c.label })}`} onClick={onEditFilters} className="px-0">{text(c)}</Button>
          <IconButton icon="close" label={t("databases.removeChip", { name: c.label })} onClick={() => void controller.updateViewConfig(removeChip(view!.config, c))} className="h-6 w-6 rounded-full" />
        </li>
      ))}
    </ul>
  );
}
