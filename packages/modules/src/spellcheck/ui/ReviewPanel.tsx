import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button, Card, Chip, Disclosure, EmptyState, Skeleton, SplitButton, TextField, type ChipTone } from "@vnote/shared/design";
import { useTranslation } from "react-i18next";
import type { SpellKind } from "../application/checkText";
import { safeFixForFinding } from "../domain/autoCorrect";
import type { DictionaryScope } from "../domain/dictionaryScope";
import { SPELL_REVIEW_EVENT, SPELL_WORKSPACE_EVENT } from "../application/spellSession";
import type { SpellError } from "./spellPlugin";

export interface ReviewPanelProps {
  errors: SpellError[];
  /** La página se está revisando: una lista vacía aún no significa «sin errores». */
  checking?: boolean;
  /** Posición del cursor al abrir: se empieza por el primer error a partir de ahí. */
  startFrom?: number;
  /** Muestra el error en la página. No debe llevarse el foco: sigue en «Cambiar por». */
  onJump: (e: SpellError) => void;
  onReplace?: (e: SpellError, replacement: string) => void;
  /** Reemplaza todas las apariciones iguales del documento. */
  onReplaceAll?: (e: SpellError, replacement: string) => void;
  /** Aplica de una vez todas las correcciones seguras del catálogo compartido. */
  onFixAllSafe?: (fixes: Array<{ error: SpellError; replacement: string }>) => void;
  onIgnore?: (e: SpellError) => void;
  onIgnoreAll?: (e: SpellError) => void;
  onAdd?: (e: SpellError, scope: DictionaryScope) => void;
  /** Alcances disponibles para «Agregar al diccionario». El botón agrega en Global; la flecha deja elegir. */
  addScopes?: readonly DictionaryScope[];
  resolveSuggestions?: (e: SpellError) => Promise<string[]>;
  /** Esc dentro de «Cambiar por»: devolver el foco al editor sin cerrar el panel. */
  onExitField?: () => void;
}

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

const GLOBAL_ONLY: readonly DictionaryScope[] = ["global"];
const kindOf = (e: SpellError): SpellKind => e.kind ?? "spelling";
// Solo las palabras sueltas se agregan al diccionario; las reglas de redacción no.
const canAdd = (k: SpellKind) => k === "spelling" || k === "doubt" || k === "english" || k === "joined";
const idOf = (e: SpellError) => `${e.from}:${e.to}:${kindOf(e)}:${e.text}`;
const NOTE = "text-[length:var(--text-note-size)] text-[var(--c-text-muted)]";

export function ReviewPanel({
  errors,
  checking = false,
  startFrom = 0,
  onJump,
  onReplace,
  onReplaceAll,
  onFixAllSafe,
  onIgnore,
  onIgnoreAll,
  onAdd,
  addScopes = GLOBAL_ONLY,
  resolveSuggestions,
  onExitField,
}: ReviewPanelProps) {
  const { t } = useTranslation();
  const section = useRef<HTMLElement>(null);
  const [current, setCurrent] = useState<{ id: string; from: number } | null>(null);
  const [draft, setDraft] = useState<{ word: string; value: string } | null>(null);
  const [loaded, setLoaded] = useState<ReadonlyMap<string, string[]>>(new Map());
  const asked = useRef(new Set<string>());

  const list = useMemo(() => errors.filter((e) => e.isError !== false).sort((a, b) => a.from - b.from), [errors]);
  const english = useMemo(() => {
    const words = new Map<string, { first: SpellError; times: number }>();
    for (const e of errors) {
      if (e.isError !== false) continue;
      const seen = words.get(e.text.toLowerCase());
      if (seen) seen.times++; else words.set(e.text.toLowerCase(), { first: e, times: 1 });
    }
    return [...words.values()];
  }, [errors]);
  const safeFixes = useMemo(
    () => list.flatMap((error) => {
      const replacement = safeFixForFinding(error);
      return replacement ? [{ error, replacement }] : [];
    }),
    [list],
  );

  // El error en curso; si ya se resolvió, el que quedó en su lugar o después, y si no hay más, el primero.
  const at = (() => {
    if (!current) return Math.max(0, list.findIndex((e) => e.to >= startFrom));
    const same = list.findIndex((e) => idOf(e) === current.id);
    return same >= 0 ? same : Math.max(0, list.findIndex((e) => e.from >= current.from));
  })();
  const active = list[at];
  const activeId = active ? idOf(active) : null;
  const kind = active ? kindOf(active) : "spelling";
  const known = active && (active.suggestions ?? loaded.get(active.text));
  const suggestions = known ?? (resolveSuggestions ? undefined : []); // `undefined`: aún se están buscando
  const initial = active && known ? known[0] ?? active.text : "";
  const value = active && draft?.word === active.text ? draft.value : initial;
  const canChange = active !== undefined && value.trim() !== "" && value !== active.text;

  useEffect(() => {
    if (!active || active.suggestions !== undefined || !resolveSuggestions || asked.current.has(active.text)) return;
    const word = active.text;
    asked.current.add(word);
    void resolveSuggestions(active).catch((): string[] => []).then((found) => setLoaded((prev) => new Map(prev).set(word, found)));
  }, [active, resolveSuggestions]);

  const focusField = useCallback(() => {
    const field = section.current?.querySelector("input");
    (field ?? section.current)?.focus();
    field?.select();
  }, []);

  // Al abrir y al pasar de un error a otro. Si la persona se fue al editor, no se le quita el foco ni el cursor.
  const jumped = useRef<string | null>(null);
  const opened = useRef(false);
  const jump = useRef(onJump);
  jump.current = onJump;
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    const focused = document.activeElement;
    const lost = !opened.current || focused === document.body || focused === section.current;
    opened.current = true;
    if (lost) focusField(); // sin campo, a la sección y no a un botón: un Enter repetido lo activaría
    const here = lost || section.current?.contains(focused) || focused?.closest("[role=menu]"); // el menú de alcances se dibuja fuera
    if (activeId && here && jumped.current !== activeId) {
      jumped.current = activeId;
      jump.current(activeRef.current!);
    }
  }, [activeId, focusField]);
  // El texto propuesto queda seleccionado para escribir encima; lo que la persona ya escribió no se toca.
  useEffect(() => {
    const field = section.current?.querySelector("input");
    if (!draft && field && field === document.activeElement) field.select();
  }, [activeId, initial, draft]);
  // F7 con el panel ya abierto vuelve al campo.
  useEffect(() => {
    window.addEventListener(SPELL_REVIEW_EVENT, focusField);
    return () => window.removeEventListener(SPELL_REVIEW_EVENT, focusField);
  }, [focusField]);

  const goTo = (e: SpellError) => { setDraft(null); setCurrent({ id: idOf(e), from: e.from }); };
  const step = (d: 1 | -1) => { if (list.length > 0) goTo(list[(at + d + list.length) % list.length]!); };
  /** Aplica una acción al error en curso y deja anotado dónde seguir. */
  const act = (run: (e: SpellError) => void) => () => { if (active) { goTo(active); run(active); } };
  const change = act((e) => { if (canChange) onReplace?.(e, value); });
  const changeAll = act((e) => { if (canChange) onReplaceAll?.(e, value); });
  const add = (scope: DictionaryScope) => act((e) => onAdd?.(e, scope));

  const onSectionKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    // `defaultPrevented`: los menús se dibujan fuera, pero React trae aquí sus teclas.
    if (e.defaultPrevented || e.target instanceof HTMLInputElement) return;
    if (e.key === "ArrowDown") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); step(-1); }
  };
  const onFieldKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.nativeEvent.isComposing || !active) return;
    if (e.key === "Escape" && onExitField) { e.preventDefault(); onExitField(); }
    else if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.getModifierState?.("AltGraph")) { e.preventDefault(); if (canChange) changeAll(); }
    else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && suggestions && suggestions.length > 0) {
      e.preventDefault();
      const i = suggestions.indexOf(value);
      const next = e.key === "ArrowDown" ? (i + 1) % suggestions.length : (i <= 0 ? suggestions.length : i) - 1;
      setDraft({ word: active.text, value: suggestions[next]! });
    }
  };

  return (
    <section ref={section} tabIndex={-1} aria-label={t("spell.panel.title")} className="flex flex-col gap-3 outline-none" onKeyDown={onSectionKeyDown}>
      <span role="status" className="sr-only">{active && t("spell.panel.announce", { word: active.text, kind: t(`spell.kind.${kind}`), n: at + 1, total: list.length })}</span>

      {active && (
        <div className="flex items-center justify-between gap-2">
          <Button size="sm" aria-label={t("spell.panel.prev")} disabled={list.length < 2} onClick={() => step(-1)}>{t("spell.panel.prevShort")}</Button>
          <span className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("spell.panel.position", { n: at + 1, total: list.length })}</span>
          <Button size="sm" aria-label={t("spell.panel.next")} disabled={list.length < 2} onClick={() => step(1)}>{t("spell.panel.nextShort")}</Button>
        </div>
      )}

      {active && (
        <Card className="flex flex-col gap-3 !p-3">
          <div key={activeId} data-fade-in className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <strong className="min-w-0 break-words text-[length:var(--text-ui-size)] text-[var(--c-text)]">{active.text}</strong>
              <span className="shrink-0"><Chip tone={KIND_TONE[kind]}>{t(`spell.kind.${kind}`)}</Chip></span>
            </div>
            {active.context && (
              <p className="break-words text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">
                {active.context.before}
                <mark className="rounded-[var(--radius-xs)] bg-[var(--chip-warning-bg)] text-[var(--chip-warning-fg)]">{active.text}</mark>
                {active.context.after}
              </p>
            )}
            {onReplace && (
              <div role="group" aria-label={t("spell.panel.suggestions")} aria-busy={!suggestions} className="flex min-h-7 flex-wrap items-center gap-1">
                {!suggestions && <><span className="sr-only">{t("spell.panel.loadingSuggestions")}</span><Skeleton height={28} width={160} /></>}
                {suggestions?.length === 0 && <span className={NOTE}>{t("spell.menu.none")}</span>}
                {suggestions?.map((s) => (
                  <Button key={s} size="sm" aria-label={t("spell.panel.replace", { word: s })} onClick={() => { setDraft({ word: active.text, value: s }); section.current?.querySelector("input")?.focus(); }}>{s}</Button>
                ))}
              </div>
            )}
          </div>

          {onReplace && (
            <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (canChange) { focusField(); change(); } }}>
              <div onKeyDown={onFieldKeyDown} {...(onExitField ? { "data-handles-escape": "" } : {})}>
                <TextField label={t("spell.panel.changeTo")} value={value} spellCheck={false} onChange={(v) => setDraft({ word: active.text, value: v })} />
              </div>
              <div className="flex flex-wrap gap-1">
                <Button size="sm" variant="primary" type="submit" disabled={!canChange}>{t("spell.panel.change")}</Button>
                {onReplaceAll && <Button size="sm" disabled={!canChange} onClick={() => { focusField(); changeAll(); }}>{t("spell.panel.changeAll")}</Button>}
              </div>
            </form>
          )}

          {(onIgnore || onIgnoreAll || onAdd) && (
            <div className="flex flex-wrap items-center gap-1 border-t border-[var(--c-border)] pt-3">
              {onIgnore && <Button size="sm" variant="ghost" onClick={act(onIgnore)}>{t("spell.menu.ignore")}</Button>}
              {onIgnoreAll && <Button size="sm" variant="ghost" onClick={act(onIgnoreAll)}>{t("spell.menu.ignoreAll")}</Button>}
              {onAdd && canAdd(kind) && (addScopes.length > 1
                ? <SplitButton label={t("spell.menu.add")} onClick={add("global")} menuLabel={t("spell.scope.choose")} items={addScopes.map((s) => ({ label: t(`spell.scope.${s}`), onSelect: add(s) }))} />
                : <Button size="sm" onClick={add(addScopes[0] ?? "global")}>{t("spell.menu.add")}</Button>)}
            </div>
          )}
        </Card>
      )}

      {!active && (checking
        ? <p role="status" className="text-[length:var(--text-ui-small-size)] text-[var(--c-text-muted)]">{t("spell.panel.checking")}</p>
        : <EmptyState icon="success" title={t("spell.panel.empty")} />)}

      <div className="flex flex-wrap items-center gap-1">
        {onFixAllSafe && safeFixes.length > 0 && (
          <Button size="sm" onClick={() => onFixAllSafe(safeFixes)}>{t("spell.panel.fixAllSafe", { count: safeFixes.length })}</Button>
        )}
        <Button size="sm" variant="ghost" onClick={() => window.dispatchEvent(new Event(SPELL_WORKSPACE_EVENT))}>{t("spell.workspace.button")}</Button>
      </div>

      {english.length > 0 && (
        <Disclosure summary={t("spell.panel.englishSection", { total: english.length })}>
          <p className={NOTE}>{t("spell.panel.englishNote")}</p>
          <ul className="mt-2 flex flex-wrap gap-1">
            {english.map(({ first, times }) => (
              <li key={first.text.toLowerCase()} className="min-w-0 max-w-full">
                <Button size="sm" variant="ghost" className="max-w-full" aria-label={t("spell.panel.englishGoTo", { word: first.text })} onClick={() => onJump(first)}>
                  <span className="truncate">{first.text}{times > 1 && ` ×${times}`}</span>
                </Button>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </section>
  );
}
