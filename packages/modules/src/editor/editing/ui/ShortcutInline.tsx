import { useState } from "react";
import { useTranslation } from "react-i18next";
import { parseShortcutKeys, type ShortcutPlatform } from "@vnote/modules/content";
import { Button, Input } from "@vnote/shared/design";

function detectShortcutPlatform(): ShortcutPlatform {
  if (typeof navigator === "undefined") return "other";
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent) ? "mac" : "other";
}

/**
 * Atajo de teclado en línea (`[[kbd:Ctrl+K]]` o `/atajo`): muestra cada tecla como una
 * tecla física individual separada por `+`; al pulsar se edita en su sitio.
 */
export function ShortcutInlineView({
  keys,
  editable,
  onChange,
}: {
  keys: string;
  editable: boolean;
  onChange: (keys: string) => void;
}) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(editable && keys.trim() === "");
  const [draft, setDraft] = useState(keys);
  const close = () => setEditing(false);
  const change = (value: string) => {
    setDraft(value);
    onChange(value);
  };

  if (editing) {
    return (
      <Input
        bare
        autoFocus
        spellCheck={false}
        aria-label={t("editor.shortcut.source")}
        value={draft}
        placeholder="Ctrl+K"
        size={Math.max(6, draft.length + 1)}
        className="inline-block rounded-[var(--radius-xs)] border border-[var(--c-accent)] bg-[var(--c-card)] px-1.5 py-0.5 font-mono text-[length:var(--text-note-size)] text-[var(--c-text)] outline-none"
        contentEditable={false}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter" || e.key === "Escape") {
            e.preventDefault();
            close();
          }
        }}
        onBlur={close}
      />
    );
  }

  const parts = parseShortcutKeys(keys, detectShortcutPlatform());
  return (
    <Button
      variant="ghost"
      aria-label={t("editor.shortcut.edit")}
      contentEditable={false}
      onClick={() => {
        if (editable) {
          setDraft(keys);
          setEditing(true);
        }
      }}
      className="!h-auto !gap-1 !px-0.5 !py-0 !font-normal align-baseline"
    >
      {parts.length === 0 ? (
        <span className="text-[var(--c-text-muted)]">{t("editor.shortcut.empty")}</span>
      ) : (
        <span className="inline-flex items-center gap-1">
          {parts.map((part, i) => (
            <span key={`${part}-${i}`} className="inline-flex items-center gap-1">
              {i > 0 && <span className="text-[length:var(--text-note-size)] text-[var(--c-text-muted)]">+</span>}
              <kbd className="inline-flex items-center rounded-[var(--radius-xs)] border border-[var(--c-border-control)] bg-[var(--c-raised)] px-1.5 py-0.5 font-mono text-[length:var(--text-note-size)] font-medium leading-none text-[var(--c-text)] shadow-[var(--elevation-1)]">
                {part}
              </kbd>
            </span>
          ))}
        </span>
      )}
    </Button>
  );
}
