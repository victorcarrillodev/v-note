import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Icon, IconButton, Input, MUTED, PlainButton, Popover } from "@vnote/shared/design";

export interface LinkablePage {
  id: string;
  title: string;
  parentTitle?: string;
}

/**
 * Selector buscable en Popover para vincular una página o subpágina existente a una sticky note
 * (o crear una página nueva si aún no existe).
 */
export function StickyPageLinkPicker({
  pages,
  onSelect,
  onCreatePage,
}: {
  pages: readonly LinkablePage[];
  onSelect: (title: string) => void;
  onCreatePage?: (title: string) => Promise<string | null> | void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pages.slice(0, 8);
    return pages.filter((p) => p.title.toLowerCase().includes(q) || p.parentTitle?.toLowerCase().includes(q)).slice(0, 8);
  }, [pages, query]);

  const trimmed = query.trim();
  const hasExact = trimmed !== "" && pages.some((p) => p.title.toLowerCase() === trimmed.toLowerCase());

  const pick = (title: string) => {
    onSelect(title);
    setQuery("");
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger={<IconButton icon="link" label={t("stickies.link.button")} />}
    >
      <div className="flex w-64 flex-col gap-2 p-1">
        <Input
          autoFocus
          aria-label={t("stickies.link.searchPlaceholder")}
          placeholder={t("stickies.link.searchPlaceholder")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="flex max-h-48 flex-col gap-0.5 overflow-y-auto">
          {filtered.length === 0 ? (
            <p className={MUTED}>{t("stickies.link.noMatches")}</p>
          ) : (
            filtered.map((p) => (
              <PlainButton
                key={p.id}
                onClick={() => pick(p.title)}
                className="flex w-full items-center gap-2 rounded-[var(--radius-base)] px-2 py-1.5 text-left text-[length:var(--text-ui-small-size)] text-[var(--c-text)] hover:bg-[var(--c-raised)]"
              >
                <Icon name={p.parentTitle ? "subpage" : "note"} size={14} className="shrink-0 text-[var(--c-text-muted)]" />
                <span className="min-w-0 flex-1 truncate">{p.title}</span>
                {p.parentTitle && <span className="truncate text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{p.parentTitle}</span>}
              </PlainButton>
            ))
          )}
        </div>
        {trimmed && !hasExact && onCreatePage && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void Promise.resolve(onCreatePage(trimmed)).then(() => pick(trimmed));
            }}
          >
            <Icon name="create" size={14} />
            {t("stickies.link.createMissing", { title: trimmed })}
          </Button>
        )}
      </div>
    </Popover>
  );
}

/**
 * Autocompletado ligero al escribir `@consulta` o `[[consulta` al final del cuerpo de una sticky note.
 */
export function StickyMentionSuggest({
  body,
  pages,
  onInsert,
}: {
  body: string;
  pages: readonly LinkablePage[];
  onInsert: (nextBody: string) => void;
}) {
  const match = /(?:^|[\s\n])(\[\[|@)([^\]@\n]{1,40})$/.exec(body);
  const query = match?.[2]?.trim().toLowerCase() ?? "";

  const matches = useMemo(() => {
    if (!match || !query) return [];
    return pages.filter((p) => p.title.toLowerCase().includes(query)).slice(0, 5);
  }, [match, query, pages]);

  if (!match || matches.length === 0) return null;

  const triggerToken = `${match[1]}${match[2]}`;
  const replaceWith = (title: string) => {
    const idx = body.lastIndexOf(triggerToken);
    if (idx < 0) return;
    onInsert(`${body.slice(0, idx)}[[${title}]] `);
  };

  return (
    <div className="flex flex-col gap-0.5 rounded-[var(--radius-md)] border border-[var(--c-border)] bg-[var(--c-card)] p-1 shadow-[var(--elevation-2)]">
      {matches.map((p) => (
        <PlainButton
          key={p.id}
          onClick={() => replaceWith(p.title)}
          className="flex w-full items-center gap-2 rounded-[var(--radius-base)] px-2 py-1 text-left text-[length:var(--text-ui-small-size)] text-[var(--c-text)] hover:bg-[var(--c-raised)]"
        >
          <Icon name={p.parentTitle ? "subpage" : "note"} size={14} className="text-[var(--c-text-muted)]" />
          <span className="truncate">{p.title}</span>
          {p.parentTitle && <span className="ml-auto truncate text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{p.parentTitle}</span>}
        </PlainButton>
      ))}
    </div>
  );
}
