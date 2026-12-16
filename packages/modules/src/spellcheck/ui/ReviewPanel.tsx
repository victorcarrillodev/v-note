import { useEffect, useMemo, useState } from "react";
import { Button, Card, Chip, type ChipTone } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import type { SpellKind } from "../application/checkText";
import type { SpellError } from "./spellPlugin";

export interface ReviewPanelProps {
  errors: SpellError[];
  onJump: (e: SpellError) => void;
  onReplace?: (e: SpellError, replacement: string) => void;
  onIgnore?: (e: SpellError) => void;
  onIgnoreAll?: (e: SpellError) => void;
  onAdd?: (e: SpellError) => void;
  resolveSuggestions?: (e: SpellError) => Promise<string[]>;
}

type Filter = "all" | SpellKind;

const KIND_TONE: Record<SpellKind, ChipTone> = {
  spelling: "error",
  doubt: "warning",
  english: "info",
  question: "info",
};

const KIND_KEY: Record<SpellKind, string> = {
  spelling: "spell.kind.spelling",
  doubt: "spell.kind.doubt",
  english: "spell.kind.english",
  question: "spell.kind.question",
};

const FILTERS: Filter[] = ["all", "spelling", "doubt", "english", "question"];

export function ReviewPanel({
  errors,
  onJump,
  onReplace,
  onIgnore,
  onIgnoreAll,
  onAdd,
  resolveSuggestions,
}: ReviewPanelProps) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>("all");
  const [at, setAt] = useState(-1);
  const [loadedSuggestions, setLoadedSuggestions] = useState<Record<string, string[]>>({});

  const visible = useMemo(
    () => (filter === "all" ? errors : errors.filter((e) => (e.kind ?? "spelling") === filter)),
    [errors, filter],
  );

  useEffect(() => {
    setAt((prev) => (visible.length === 0 ? -1 : Math.min(prev, visible.length - 1)));
  }, [visible.length]);

  const activeIndex = at >= 0 && at < visible.length ? at : (visible.length > 0 ? 0 : -1);
  const active = activeIndex >= 0 ? visible[activeIndex] : undefined;

  useEffect(() => {
    if (!active || !resolveSuggestions) return;
    if (active.suggestions !== undefined) return;
    const key = `${active.from}:${active.text}`;
    if (loadedSuggestions[key]) return;
    let cancelled = false;
    void resolveSuggestions(active).then((list) => {
      if (!cancelled) setLoadedSuggestions((prev) => ({ ...prev, [key]: list }));
    });
    return () => { cancelled = true; };
  }, [active, resolveSuggestions, loadedSuggestions]);

  const go = (i: number) => {
    if (visible.length === 0) return;
    setAt(i);
    onJump(visible[i]!);
  };
  const step = (d: 1 | -1) => go(at < 0 ? (d === 1 ? 0 : visible.length - 1) : (at + d + visible.length) % visible.length);

  const errorCount = errors.filter((e) => e.isError !== false).length;
  const activeKind: SpellKind = active?.kind ?? "spelling";
  const activeSuggestions = active
    ? (active.suggestions ?? loadedSuggestions[`${active.from}:${active.text}`] ?? [])
    : [];

  return (
    <section aria-label={t("spell.panel.title")} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[length:var(--text-ui-size)] font-semibold text-[var(--c-text)]">{t("spell.panel.title")}</h2>
        <span className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
          {errorCount === 0 ? t("spell.panel.empty") : t("spell.panel.count", { count: errorCount })}
        </span>
      </div>

      <div className="flex flex-wrap gap-1" role="group" aria-label={t("spell.panel.title")}>
        {FILTERS.map((f) => (
          <Button
            key={f}
            size="sm"
            variant={filter === f ? "secondary" : "ghost"}
            onClick={() => { setFilter(f); setAt(-1); }}
          >
            {t(`spell.panel.filter.${f}`)}
          </Button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <Button size="sm" disabled={visible.length === 0} onClick={() => step(-1)}>{t("spell.panel.prev")}</Button>
        <Button size="sm" disabled={visible.length === 0} onClick={() => step(1)}>{t("spell.panel.next")}</Button>
      </div>

      {active && (
        <Card className="flex flex-col gap-2 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-[length:var(--text-ui-size)] text-[var(--c-text)]">{active.text}</strong>
            <Chip tone={KIND_TONE[activeKind]}>{t(KIND_KEY[activeKind])}</Chip>
          </div>

          {activeKind === "english" && active.isError === false && (
            <p className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{t("spell.panel.englishNote")}</p>
          )}

          {onReplace && (
            <div className="flex flex-col gap-1">
              <span className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">{t("spell.panel.suggestions")}</span>
              {activeSuggestions.length === 0 ? (
                <span className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("spell.menu.none")}</span>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {activeSuggestions.map((s) => (
                    <Button key={s} size="sm" variant="secondary" aria-label={t("spell.panel.replace", { word: s })} onClick={() => onReplace(active, s)}>
                      {s}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          )}

          {(onIgnore || onIgnoreAll || onAdd) && (
            <div className="flex flex-wrap gap-1 pt-1">
              {onIgnore && <Button size="sm" variant="ghost" onClick={() => onIgnore(active)}>{t("spell.menu.ignore")}</Button>}
              {onIgnoreAll && <Button size="sm" variant="ghost" onClick={() => onIgnoreAll(active)}>{t("spell.menu.ignoreAll")}</Button>}
              {onAdd && activeKind !== "question" && (
                <Button size="sm" variant="ghost" onClick={() => onAdd(active)}>{t("spell.menu.add")}</Button>
              )}
            </div>
          )}
        </Card>
      )}

      <ul className="flex flex-col gap-1">
        {visible.map((e, i) => {
          const kind: SpellKind = e.kind ?? "spelling";
          return (
            <li key={`${e.from}-${e.text}-${kind}`} className="flex items-center justify-between gap-2">
              <Button
                variant={i === at ? "secondary" : "ghost"}
                size="sm"
                aria-current={i === at}
                aria-label={t("spell.panel.goTo", { word: e.text })}
                onClick={() => go(i)}
                className="min-w-0 flex-1 !justify-start"
              >
                <span className="truncate">{e.text}</span>
              </Button>
              <Chip tone={KIND_TONE[kind]}>{t(KIND_KEY[kind])}</Chip>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
