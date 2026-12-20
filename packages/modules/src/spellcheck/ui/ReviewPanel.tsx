import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Button, Card, Chip, TextField, type ChipTone } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import type { SpellKind } from "../application/checkText";
import { safeFixForFinding } from "../domain/autoCorrect";
import { SPELL_WORKSPACE_EVENT } from "../application/spellSession";
import type { SpellError } from "./spellPlugin";

export interface ReviewPanelProps {
  errors: SpellError[];
  onJump: (e: SpellError) => void;
  onReplace?: (e: SpellError, replacement: string) => void;
  /** Reemplaza todas las apariciones iguales del documento. */
  onReplaceAll?: (e: SpellError, replacement: string) => void;
  /** Aplica de una vez todas las correcciones seguras del catálogo compartido. */
  onFixAllSafe?: (fixes: Array<{ error: SpellError; replacement: string }>) => void;
  onIgnore?: (e: SpellError) => void;
  onIgnoreAll?: (e: SpellError) => void;
  onAdd?: (e: SpellError) => void;
  resolveSuggestions?: (e: SpellError) => Promise<string[]>;
}

type Filter = "all" | SpellKind;
type MacroGroup = "spelling" | "grammar" | "doubt" | "english";

const GROUP_ORDER: MacroGroup[] = ["spelling", "grammar", "doubt", "english"];
const GROUP_TONE: Record<MacroGroup, ChipTone> = {
  spelling: "error",
  grammar: "info",
  doubt: "warning",
  english: "info",
};

const KIND_TONE: Record<SpellKind, ChipTone> = {
  spelling: "error",
  doubt: "warning",
  english: "info",
  question: "info",
  joined: "warning",
  repeated: "warning",
  spacing: "info",
  capital: "info",
  grammar: "warning",
};

const KIND_KEY: Record<SpellKind, string> = {
  spelling: "spell.kind.spelling",
  doubt: "spell.kind.doubt",
  english: "spell.kind.english",
  question: "spell.kind.question",
  joined: "spell.kind.joined",
  repeated: "spell.kind.repeated",
  spacing: "spell.kind.spacing",
  capital: "spell.kind.capital",
  grammar: "spell.kind.grammar",
};

function macroGroupOf(e: SpellError): MacroGroup {
  if (e.kind === "english" && e.isError === false) return "english";
  if (e.kind === "doubt") return "doubt";
  if (e.kind === "grammar" || e.kind === "question" || e.kind === "spacing" || e.kind === "capital" || e.kind === "repeated") {
    return "grammar";
  }
  return "spelling";
}

// Solo las palabras sueltas se agregan al diccionario; las reglas de redacción no.
const canAdd = (k: SpellKind) => k === "spelling" || k === "doubt" || k === "english" || k === "joined";

const FILTERS: Filter[] = ["all", "spelling", "doubt", "english", "question", "joined", "repeated", "spacing", "capital", "grammar"];

/** «Cambiar por»: campo libre, con la primera sugerencia ya escrita (como Word). */
function ChangeBox({ initial, onChange, onChangeAll }: { initial: string; onChange: (v: string) => void; onChangeAll?: ((v: string) => void) | undefined }) {
  const { t } = useTranslation();
  const [value, setValue] = useState(initial);
  useEffect(() => setValue(initial), [initial]);
  const ok = value.trim() !== "";
  return (
    <form className="flex flex-col gap-1" onSubmit={(e) => { e.preventDefault(); if (ok) onChange(value); }}>
      <TextField label={t("spell.panel.changeTo")} value={value} onChange={setValue} />
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="secondary" type="submit" disabled={!ok}>{t("spell.panel.change")}</Button>
        {onChangeAll && <Button size="sm" variant="secondary" disabled={!ok} onClick={() => onChangeAll(value)}>{t("spell.panel.changeAll")}</Button>}
      </div>
    </form>
  );
}

export function ReviewPanel({
  errors,
  onJump,
  onReplace,
  onReplaceAll,
  onFixAllSafe,
  onIgnore,
  onIgnoreAll,
  onAdd,
  resolveSuggestions,
}: ReviewPanelProps) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>("all");
  const [at, setAt] = useState(-1);
  const [loadedSuggestions, setLoadedSuggestions] = useState<Record<string, string[]>>({});

  const count = (f: Filter) => (f === "all" ? errors.length : errors.filter((e) => (e.kind ?? "spelling") === f).length);
  const visible = useMemo(
    () => (filter === "all" ? errors : errors.filter((e) => (e.kind ?? "spelling") === filter)),
    [errors, filter],
  );

  const safeFixes = useMemo(
    () => errors.flatMap((error) => {
      const replacement = safeFixForFinding(error);
      return replacement ? [{ error, replacement }] : [];
    }),
    [errors],
  );

  const groupCounts = useMemo(() => {
    const counts: Record<MacroGroup, number> = { spelling: 0, grammar: 0, doubt: 0, english: 0 };
    for (const e of errors) counts[macroGroupOf(e)]++;
    return counts;
  }, [errors]);

  const groupedVisible = useMemo(() => {
    const buckets: Record<MacroGroup, Array<{ error: SpellError; index: number }>> = {
      spelling: [],
      grammar: [],
      doubt: [],
      english: [],
    };
    visible.forEach((error, index) => {
      buckets[macroGroupOf(error)].push({ error, index });
    });
    return GROUP_ORDER.filter((g) => buckets[g].length > 0).map((g) => ({ group: g, items: buckets[g] }));
  }, [visible]);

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

  const onSectionKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.key === "ArrowDown") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); step(-1); }
  };

  const errorCount = errors.filter((e) => e.isError !== false).length;
  const activeKind: SpellKind = active?.kind ?? "spelling";
  const activeSuggestions = active
    ? (active.suggestions ?? loadedSuggestions[`${active.from}:${active.text}`] ?? [])
    : [];

  return (
    <section aria-label={t("spell.panel.title")} className="flex flex-col gap-3" onKeyDown={onSectionKeyDown}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[length:var(--text-ui-size)] font-semibold text-[var(--c-text)]">{t("spell.panel.title")}</h2>
        <span className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
          {errorCount === 0 ? t("spell.panel.empty") : t("spell.panel.count", { count: errorCount })}
        </span>
      </div>

      {errors.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {GROUP_ORDER.filter((g) => groupCounts[g] > 0).map((g) => (
            <Chip key={g} tone={GROUP_TONE[g]}>
              {t(`spell.panel.groups.${g}`)}: {groupCounts[g]}
            </Chip>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-1" role="group" aria-label={t("spell.panel.title")}>
        {FILTERS.filter((f) => f === "all" || f === filter || count(f) > 0).map((f) => (
          <Button
            key={f}
            size="sm"
            variant={filter === f ? "secondary" : "ghost"}
            onClick={() => { setFilter(f); setAt(-1); }}
          >
            {t(`spell.panel.filter.${f}`)} {count(f)}
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={visible.length === 0} onClick={() => step(-1)}>{t("spell.panel.prev")}</Button>
        <Button size="sm" disabled={visible.length === 0} onClick={() => step(1)}>{t("spell.panel.next")}</Button>
        {onFixAllSafe && safeFixes.length > 0 && (
          <Button size="sm" variant="primary" onClick={() => onFixAllSafe(safeFixes)}>
            {t("spell.panel.fixAllSafe", { count: safeFixes.length })}
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => window.dispatchEvent(new Event(SPELL_WORKSPACE_EVENT))}>{t("spell.workspace.button")}</Button>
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
            <ChangeBox
              key={`${active.from}:${active.text}`}
              initial={activeSuggestions[0] ?? ""}
              onChange={(v) => onReplace(active, v)}
              onChangeAll={onReplaceAll ? (v) => onReplaceAll(active, v) : undefined}
            />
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
              {onAdd && canAdd(activeKind) && (
                <Button size="sm" variant="ghost" onClick={() => onAdd(active)}>{t("spell.menu.add")}</Button>
              )}
            </div>
          )}
        </Card>
      )}

      <div className="flex flex-col gap-2">
        {groupedVisible.map(({ group, items }) => (
          <div key={group} className="flex flex-col gap-1">
            <h3 className="text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text-muted)]">
              {t(`spell.panel.groups.${group}`)} ({items.length})
            </h3>
            <ul className="flex flex-col gap-1">
              {items.map(({ error: e, index: i }) => {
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
          </div>
        ))}
      </div>
    </section>
  );
}
