import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { IconButton, Menu } from "@vnote/shared/design";
import type { Command } from "prosemirror-state";
import { THRESHOLD_PX } from "../usePointerBlockDrag";
import * as commands from "./fileCommands";

const SMALL = "!h-7 !w-7 shrink-0";

/** Lo que la vista hace con los fragmentos. `act` ejecuta y devuelve el foco al editor. */
export interface FragmentActions {
  readonly act: (command: Command) => void;
  /** Con el asa enfocada: mueve el fragmento y conserva el foco en su asa. */
  readonly nudge: (index: number, key: string, delta: -1 | 1) => void;
  /** Arrastre hasta la altura `y` de la pantalla. */
  readonly dragTo: (index: number, y: number) => void;
  /** Suelta el fragmento donde está; `false` si el arrastre se canceló con Esc. */
  readonly drop: (commit: boolean) => void;
  readonly dragging: () => boolean;
}

/** Separador de un fragmento en la vista completa: asa, etiqueta y menú (RF-48, RF-49). Se pinta dentro del widget del editor. */
export function FragmentBar({ index, total, fragmentKey, hidden, current, readOnly, actions }: { index: number; total: number; fragmentKey: string; hidden: boolean; /** El cursor está en este fragmento. */ current: boolean; readOnly: boolean; actions: FragmentActions }) {
  const { t } = useTranslation();
  const press = useRef<{ y: number; active: boolean } | null>(null);
  const n = index + 1;
  const end = (commit: boolean) => { if (press.current?.active) actions.drop(commit); press.current = null; };
  return (
    <div role="group" aria-label={t("editor.codeView.fragmentAria", { n, total })} className="flex flex-1 items-center font-[family-name:var(--font-sans)] text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">
      {/* Asa, etiqueta y menú se quedan a la vista al desplazar líneas largas en horizontal. */}
      <span className="sticky left-0 inline-flex items-center gap-1 bg-[var(--code-bg)] px-1">
      {!readOnly && (
        <IconButton
          icon="drag" label={t("editor.codeView.drag", { n })} aria-description={t("editor.codeView.dragHelp")} data-fragment-handle={fragmentKey} className={`${SMALL} cursor-grab touch-none`}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* algunos WebViews rechazan captura sintética */ }
            press.current = { y: e.clientY, active: false };
          }}
          onPointerMove={(e) => {
            const p = press.current;
            // Activo sin arrastre en el editor: se canceló con Esc y no se reanuda hasta volver a pulsar.
            if (!p || (p.active ? !actions.dragging() : Math.abs(e.clientY - p.y) < THRESHOLD_PX)) return;
            p.active = true;
            actions.dragTo(index, e.clientY);
          }}
          onPointerUp={() => end(true)}
          onPointerCancel={() => end(false)}
          onLostPointerCapture={() => end(false)}
          onKeyDown={(e) => {
            if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
            e.preventDefault();
            actions.nudge(index, fragmentKey, e.key === "ArrowUp" ? -1 : 1);
          }}
        />
      )}
      <span aria-hidden="true" className="whitespace-nowrap px-1">
        {t("editor.codeView.fragment", { n, total })}{hidden && ` · ${t("editor.codeView.fragmentHidden")}`}
      </span>
      {hidden && <span className="sr-only">{t("editor.codeView.fragmentHidden")}</span>}
      {!readOnly && (
        <Menu label={t("editor.codeView.fragmentMenu", { n })} triggerClassName={SMALL} items={[
          { label: t("editor.codeView.split"), disabled: !current, onSelect: () => actions.act(commands.splitFragmentAtCursor) },
          { label: t("editor.codeView.joinPrevious"), disabled: index === 0, onSelect: () => actions.act(commands.joinPrevious(index)) },
          { label: t("editor.codeView.joinNext"), disabled: n === total, onSelect: () => actions.act(commands.joinNext(index)) },
          "separator",
          { label: t("editor.codeView.moveUp"), disabled: index === 0, onSelect: () => actions.act(commands.moveFragmentBy(-1, index)) },
          { label: t("editor.codeView.moveDown"), disabled: n === total, onSelect: () => actions.act(commands.moveFragmentBy(1, index)) },
        ]} />
      )}
      </span>
      <span aria-hidden="true" className="h-px flex-1 bg-[color-mix(in_srgb,var(--c-text-muted)_30%,transparent)]" />
    </div>
  );
}
