/** Corrector de una página: la sesión, la extensión del editor, el menú de la palabra y el panel de revisión. */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { EditorView } from "prosemirror-view";
import type { Page, StylePatch } from "@vnote/modules/content";
import { createSpellSession, onSpellSettingsChanged, type BlockSpellMode, type PageSpellInfo, type ScopedDictionary, type SpellSession } from "@vnote/modules/spellcheck";
import { SpellMenu, SpellReviewHost, refreshSpell, useSpellActions, useSpellcheckServices, type SpellHit } from "@vnote/modules/spellcheck/ui";
import { spellInfoOf } from "../../session/ui/controller";
import type { BlockSpellApi } from "./BlockSpellContext";
import { spellExtension } from "./spellExtension";

export interface PageSpellOptions {
  pageId: string;
  style: Page["style"] | undefined;
  dictionary: ScopedDictionary;
  onPatchStyle: (patch: StylePatch) => void;
}

type OpenMenu = { hit: SpellHit; suggestions: string[] };

/** Va antes de crear el editor (aporta su extensión). Todo es `null` o vacío si la app no trae corrector. */
export function usePageSpell({ pageId, style, dictionary, onPatchStyle }: PageSpellOptions) {
  const services = useSpellcheckServices();
  // La sesión lee la página y los ajustes en cada revisión.
  const info = useRef<PageSpellInfo>({ pageId });
  info.current = { ...spellInfoOf(pageId, style), dictionary };
  const session = useMemo(() => (services ? createSpellSession(services, () => info.current) : null), [services]);
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const blocks = style?.spellBlocks;
  const blockApi = useMemo<BlockSpellApi | null>(() => session && {
    getMode: (blockId) => blocks?.[blockId],
    setMode: (blockId, mode: BlockSpellMode | undefined) => onPatchStyle({ spellBlocks: { [blockId]: mode } }),
  }, [session, blocks, onPatchStyle]);
  const extensions = () => (session ? [spellExtension(session, (hit) => {
    if (hit.suggestions && hit.suggestions.length > 0) setMenu({ hit, suggestions: hit.suggestions });
    else void session.suggest(hit.text).then((suggestions) => setMenu({ hit, suggestions }));
  })] : []);
  return { session, blockApi, extensions, menu, setMenu, reviewKey: JSON.stringify(spellInfoOf(pageId, style)) };
}

/** Lo que el corrector dibuja sobre el editor. */
export function PageSpell({ spell, view }: { spell: ReturnType<typeof usePageSpell>; view: () => EditorView | null }): ReactNode {
  return spell.session && <Active spell={spell} session={spell.session} view={view} />;
}

function Active({ spell: { menu, setMenu, reviewKey }, session, view }: { spell: ReturnType<typeof usePageSpell>; session: SpellSession; view: () => EditorView | null }) {
  const actions = useSpellActions(session)!;
  const getView = useRef(view);
  getView.current = view;
  const respell = useCallback(() => { const v = getView.current(); if (v) refreshSpell(v); }, []);
  // Vuelven a revisar el texto ya escrito: los ajustes, lo aceptado en cualquier superficie y lo propio de la página.
  useEffect(() => onSpellSettingsChanged(respell), [respell]);
  useEffect(() => session.subscribe(respell), [session, respell]);
  useEffect(() => { respell(); }, [respell, session, reviewKey]);
  const close = useCallback(() => { setMenu(null); getView.current()?.focus(); }, [setMenu]);
  return (
    <>
      <SpellReviewHost getView={view} session={session} />
      {menu && (
        <SpellMenu word={menu.hit.text} suggestions={menu.suggestions} x={menu.hit.x} y={menu.hit.y} above={menu.hit.above} {...(menu.hit.kind ? { kind: menu.hit.kind } : {})}
          onReplace={(w) => { const v = view(); if (v) v.dispatch(v.state.tr.insertText(w, menu.hit.from, menu.hit.to)); }}
          onAdd={() => void actions.add(menu.hit.text, "global", menu.hit.kind)}
          {...(session.isSpanishPrimary() ? { onMarkEnglish: () => void actions.add(menu.hit.text, "global", "english") } : {})}
          onIgnore={() => session.ignoreOnce(menu.hit.text, menu.hit.blockOffset)}
          onIgnoreAll={() => actions.ignoreAll(menu.hit.text)}
          onClose={close} />
      )}
    </>
  );
}
