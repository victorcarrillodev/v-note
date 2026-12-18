import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AreaInput, Button, Icon, IconButton, Input, PlainButton } from "@vnote/shared/design";
import { appendChecklistLine, appendPageLink } from "../domain/markdown";
import type { StickyColor } from "../domain/types";
import { StickyColorPicker } from "./StickyColorPicker";
import { StickyMentionSuggest, StickyPageLinkPicker, type LinkablePage } from "./StickyPageLinkPicker";

/**
 * Barra rápida fija estilo Google Keep para crear una sticky note al vuelo:
 * colapsada en una línea limpia, se despliega al hacer clic con título, checklist, color y enlace a página.
 */
export function StickyComposer({
  defaultColor = "yellow",
  pages = [],
  onCreate,
  onCreateLinkedPage,
}: {
  defaultColor?: StickyColor;
  pages?: readonly LinkablePage[];
  onCreate: (input: { title: string; body: string; color: StickyColor }) => void;
  onCreateLinkedPage?: (title: string) => Promise<string | null> | void;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [color, setColor] = useState<StickyColor>(defaultColor);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!expanded) setColor(defaultColor);
  }, [defaultColor, expanded]);

  const submitAndClose = () => {
    if (title.trim() || body.trim()) {
      onCreate({ title: title.trim(), body, color });
    }
    setTitle("");
    setBody("");
    setExpanded(false);
  };

  useEffect(() => {
    if (!expanded) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (wrapRef.current?.contains(target)) return;
      if (target.closest("[data-radix-popper-content-wrapper]")) return;
      submitAndClose();
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  });

  if (!expanded) {
    return (
      <div className="mx-auto flex w-full max-w-xl items-center gap-2 rounded-[var(--radius-lg)] border border-[var(--c-border)] bg-[var(--c-card)] px-4 py-2.5 shadow-[var(--elevation-1)] transition-shadow hover:shadow-[var(--elevation-2)]">
        <PlainButton
          className="flex flex-1 items-center gap-2.5 text-left text-[length:var(--text-ui-size)] text-[var(--c-text-muted)]"
          onClick={() => setExpanded(true)}
        >
          <Icon name="stickyNote" size={16} className="text-[var(--c-accent)]" />
          <span>{t("stickies.composer.placeholder")}</span>
        </PlainButton>
        <IconButton
          icon="taskDone"
          label={t("stickies.composer.addChecklist")}
          onClick={() => {
            setBody("- [ ] ");
            setExpanded(true);
          }}
        />
      </div>
    );
  }

  return (
    <div
      ref={wrapRef}
      style={{ backgroundColor: `var(--block-${color}-bg)` }}
      className="mx-auto flex w-full max-w-xl flex-col gap-2 rounded-[var(--radius-lg)] border border-[var(--c-accent)] p-4 shadow-[var(--elevation-2)]"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          submitAndClose();
        }
      }}
    >
      <Input
        bare
        aria-label={t("stickies.titlePlaceholder")}
        placeholder={t("stickies.titlePlaceholder")}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        className="w-full bg-transparent text-[length:var(--text-ui-size)] font-semibold text-[var(--c-text)] outline-none"
      />
      <AreaInput
        bare
        autoFocus
        rows={3}
        aria-label={t("stickies.bodyPlaceholder")}
        placeholder={t("stickies.bodyPlaceholder")}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className="w-full resize-none bg-transparent text-[length:var(--text-ui-size)] text-[var(--c-text)] outline-none"
      />
      <StickyMentionSuggest body={body} pages={pages} onInsert={setBody} />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--c-border)] pt-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <StickyColorPicker value={color} onChange={setColor} />
          <IconButton
            icon="taskDone"
            label={t("stickies.composer.addChecklist")}
            onClick={() => setBody((b) => appendChecklistLine(b))}
          />
          {pages.length > 0 && (
            <StickyPageLinkPicker
              pages={pages}
              onSelect={(pageTitle) => setBody((b) => appendPageLink(b, pageTitle))}
              {...(onCreateLinkedPage ? { onCreatePage: onCreateLinkedPage } : {})}
            />
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => { setTitle(""); setBody(""); setExpanded(false); }}>
            {t("stickies.composer.close")}
          </Button>
          <Button size="sm" variant="primary" onClick={submitAndClose}>
            {t("stickies.composer.save")}
          </Button>
        </div>
      </div>
    </div>
  );
}
