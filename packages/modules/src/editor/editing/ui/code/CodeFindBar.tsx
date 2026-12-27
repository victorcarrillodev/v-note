import { useState, type KeyboardEvent, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Button, Checkbox, IconButton, Input } from "@vnote/shared/design";
import type { Command } from "prosemirror-state";
import * as commands from "./fileCommands";
import type { FileStatus } from "./fileEditor";

export type CodeBar = "find" | "replace" | "line";
export interface CodeSearch { readonly query: string; readonly matchCase: boolean }

const FIELD = "!w-48 not-focus:!border-[var(--c-border-control)]";

/** Fila bajo la barra superior para buscar, reemplazar o ir a una línea (RF-50). `input` es el campo que recibe el foco al abrirla. */
export function CodeFindBar({ bar, input, search, onSearch, status, readOnly, run, onReplace, onLine, onClose }: {
  bar: CodeBar; input: RefObject<HTMLInputElement | null>; search: CodeSearch; onSearch: (search: CodeSearch) => void; status: FileStatus; readOnly: boolean;
  /** Ejecuta un comando de búsqueda y deja a la vista la coincidencia actual. */
  run: (command: Command) => void;
  onReplace: () => void; onLine: (line: number) => void; onClose: () => void;
}) {
  const { t } = useTranslation();
  const [replacement, setReplacement] = useState("");
  const none = status.matches === 0;
  const onEnter = (action: (e: KeyboardEvent) => void) => (e: KeyboardEvent) => {
    if (e.key !== "Enter" || e.nativeEvent.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    action(e);
  };
  return (
    <div role="search" data-fade-in="" className="flex items-start gap-2 border-b border-[var(--c-border)] bg-[var(--c-card)] px-2 py-1 text-[length:var(--text-ui-small-size)]">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
      {bar === "line" ? (
        <>
          <Input ref={input} inline type="number" min={1} max={status.lineCount} defaultValue={status.line} className={`${FIELD} !w-24`} aria-label={t("editor.codeView.lineNumber")} onKeyDown={onEnter((e) => onLine(Number((e.target as HTMLInputElement).value)))} />
          <span className="text-[var(--c-text-muted)]">{t("editor.codeView.ofLines", { total: status.lineCount })}</span>
        </>
      ) : (
        <>
          <Input
            ref={input} inline className={FIELD} aria-label={t("editor.codeView.findLabel")} placeholder={t("editor.codeView.find")} spellCheck={false} autoComplete="off"
            value={search.query} onChange={(e) => onSearch({ ...search, query: e.target.value })}
            onKeyDown={onEnter((e) => run(commands.findMatch(e.shiftKey ? -1 : 1)))}
          />
          <span role="status" className="min-w-20 text-[var(--c-text-muted)]">
            {search.query && (none ? t("editor.codeView.noMatches") : t("editor.codeView.matches", { n: status.match, total: status.matches }))}
          </span>
          <span className="inline-flex items-center">
            <Button variant="ghost" size="sm" className="!px-2" disabled={none} onClick={() => run(commands.findMatch(-1))}>{t("editor.codeView.previous")}</Button>
            <Button variant="ghost" size="sm" className="!px-2" disabled={none} onClick={() => run(commands.findMatch(1))}>{t("editor.codeView.next")}</Button>
          </span>
          <Checkbox label={t("editor.codeView.matchCase")} ariaLabel={t("editor.codeView.matchCaseAria")} className="h-7 !gap-1 !text-[length:var(--text-ui-small-size)]" checked={search.matchCase} onChange={(matchCase) => onSearch({ ...search, matchCase })} />
          {!readOnly && (bar === "find"
            ? <Button variant="ghost" size="sm" className="!px-2" onClick={onReplace}>{t("editor.codeView.replace")}</Button>
            : (
              <span className="inline-flex flex-wrap items-center gap-2">
                <Input
                  inline data-code-replace="" className={FIELD} aria-label={t("editor.codeView.replaceLabel")} placeholder={t("editor.codeView.replaceLabel")} spellCheck={false} autoComplete="off"
                  value={replacement} onChange={(e) => setReplacement(e.target.value)} onKeyDown={onEnter(() => run(commands.replaceMatch(replacement)))}
                />
                <Button size="sm" disabled={none} onClick={() => run(commands.replaceMatch(replacement))}>{t("editor.codeView.replace")}</Button>
                <Button size="sm" disabled={none} onClick={() => run(commands.replaceAllMatches(replacement))}>{t("editor.codeView.replaceAll")}</Button>
              </span>
            ))}
        </>
      )}
      </div>
      <IconButton icon="close" label={t("editor.codeView.closeBar")} className="!h-7 !w-7 shrink-0" onClick={onClose} />
    </div>
  );
}
