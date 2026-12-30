/**
 * Campo de texto (`input` o `textarea`) con corrección ortográfica. Un campo no admite decoraciones, así que una capa
 * espejo (misma tipografía, texto transparente, `aria-hidden`) se coloca encima y solo dibuja el subrayado ondulado.
 * Sin el servicio del corrector es exactamente el campo de siempre.
 * shortcut: solo campos controlados (`value`); en varias líneas con scroll largo el espejo puede desfasarse unos píxeles.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type ComponentPropsWithoutRef, type CSSProperties, type FocusEvent, type FormEvent, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode, type Ref } from "react";
import { AreaInput, Input } from "@vnote/shared/design";
import { createSpellSession } from "../application/spellSession";
import { onSpellSettingsChanged } from "../application/spellPrefs";
import type { Misspelling } from "../application/checkText";
import { classForSpellKind } from "./spellPlugin";
import { SpellMenu } from "./SpellMenu";
import { useSpellActions } from "./useSpellActions";
import { useSpellcheckServices } from "./SpellcheckContext";

/* Los manejadores aceptan eventos de `input` o de `textarea` según `as`. */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Handlers = { onChange?: (e: ChangeEvent<any>) => void; onKeyDown?: (e: KeyboardEvent<any>) => void; onInput?: (e: FormEvent<any>) => void; onBlur?: (e: FocusEvent<any>) => void; onFocus?: (e: FocusEvent<any>) => void };
type FieldProps = Omit<ComponentPropsWithoutRef<"input">, keyof Handlers | "ref"> & Handlers & { as?: "input" | "textarea"; pageId?: string; override?: readonly string[] | undefined; ignoredWords?: readonly string[] | undefined; rows?: number; ref?: Ref<any> };
/* eslint-enable @typescript-eslint/no-explicit-any */

const MIRROR_COPY = ["fontFamily", "fontSize", "fontWeight", "fontStyle", "letterSpacing", "lineHeight", "textIndent", "textTransform", "textAlign", "wordSpacing", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "borderTopWidth", "borderRightWidth", "borderBottomWidth", "borderLeftWidth", "boxSizing"] as const;
const DEBOUNCE_MS = 300;

export function SpellField(props: FieldProps) {
  const services = useSpellcheckServices();
  if (!services || typeof props.value !== "string") return <FieldTag {...props} />;
  return <Checked {...props} />;
}

function FieldTag({ as = "input", pageId: _p, override: _o, ignoredWords: _i, ...rest }: FieldProps): ReactNode {
  return as === "textarea" ? <AreaInput bare {...(rest as object)} /> : <Input bare {...rest} />;
}

function Checked(props: FieldProps) {
  const { as = "input", pageId = "field", override, ignoredWords, ref: outerRef, onContextMenu, onScroll, onKeyDown, ...rest } = props;
  const value = props.value as string;
  const services = useSpellcheckServices()!;
  const speller = useMemo(() => createSpellSession(services, () => ({ pageId, override, ignoredWords })), [services, pageId, override, ignoredWords]);
  const actions = useSpellActions(speller)!;
  const field = useRef<(HTMLInputElement & HTMLTextAreaElement) | null>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const [errors, setErrors] = useState<Misspelling[]>([]);
  const [tick, setTick] = useState(0);
  const [menu, setMenu] = useState<{ hit: Misspelling; x: number; y: number; suggestions: string[]; above?: boolean } | null>(null);

  useEffect(() => onSpellSettingsChanged(() => setTick((n) => n + 1)), []);
  useEffect(() => {
    let alive = true;
    const check = () => { void speller.check(value).then((m) => { if (alive) setErrors(m); }).catch(() => { if (alive) setErrors([]); }); };
    const id = setTimeout(check, DEBOUNCE_MS);
    const stop = speller.subscribe(check); // aceptar una palabra en cualquier parte la quita enseguida
    return () => { alive = false; clearTimeout(id); stop(); };
  }, [speller, value, tick]);

  // El espejo copia tipografía y caja del campo y se coloca exactamente encima (mismo bloque contenedor).
  const place = () => {
    const f = field.current, m = mirror.current;
    if (!f || !m) return;
    const cs = getComputedStyle(f);
    for (const k of MIRROR_COPY) (m.style as unknown as Record<string, string>)[k] = cs[k];
    Object.assign(m.style, { left: `${f.offsetLeft}px`, top: `${f.offsetTop}px`, width: `${f.offsetWidth}px`, height: `${f.offsetHeight}px` });
    m.scrollLeft = f.scrollLeft; m.scrollTop = f.scrollTop;
  };
  useLayoutEffect(place);
  useEffect(() => {
    const f = field.current;
    if (!f || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(place);
    ro.observe(f);
    return () => ro.disconnect();
  }, []);

  const setRefs = (el: (HTMLInputElement & HTMLTextAreaElement) | null) => {
    field.current = el;
    if (typeof outerRef === "function") outerRef(el); else if (outerRef) (outerRef as { current: unknown }).current = el;
  };
  const parts: ReactNode[] = [];
  let at = 0;
  for (const e of errors) {
    if (e.start < at || e.end > value.length) continue;
    parts.push(value.slice(at, e.start), <span key={e.start} className={classForSpellKind(e.kind)}>{value.slice(e.start, e.end)}</span>);
    at = e.end;
  }
  parts.push(value.slice(at));

  const mirrorStyle: CSSProperties = { position: "absolute", pointerEvents: "none", overflow: "hidden", color: "transparent", whiteSpace: as === "textarea" ? "pre-wrap" : "pre", overflowWrap: "break-word", border: "solid transparent" };
  const Tag = as;
  return (
    <>
      <Tag {...(rest as object)} {...(speller.langs().length > 0 ? { spellCheck: false } : {})} ref={setRefs as never} onScroll={(e: never) => { place(); (onScroll as ((e: never) => void) | undefined)?.(e); }}
        onKeyDown={((e: KeyboardEvent<HTMLElement>) => {
          (onKeyDown as ((e: KeyboardEvent<HTMLElement>) => void) | undefined)?.(e);
          if (!((e.ctrlKey || e.metaKey) && !e.altKey && !e.getModifierState?.("AltGraph") && e.key === ".")) return;
          const f = field.current;
          if (!f || f.selectionStart !== f.selectionEnd) return;
          const idx = f.selectionStart ?? -1;
          const hit = errors.find((m) => idx >= m.start && idx <= m.end);
          if (!hit) return;
          e.preventDefault();
          const { left, top } = f.getBoundingClientRect(); // shortcut: ancla al borde superior del campo, no a la palabra
          if (hit.suggestions && hit.suggestions.length > 0) {
            setMenu({ hit, x: left, y: top, suggestions: hit.suggestions, above: true });
            return;
          }
          void speller.suggest(hit.text).then((suggestions) => setMenu({ hit, x: left, y: top, suggestions, above: true }));
        }) as never}
        onContextMenu={((e: ReactMouseEvent<HTMLElement>) => {
          (onContextMenu as ((e: ReactMouseEvent<HTMLElement>) => void) | undefined)?.(e);
          const idx = field.current?.selectionStart ?? -1;
          const hit = errors.find((m) => idx >= m.start && idx <= m.end);
          if (!hit) return;
          e.preventDefault();
          const { clientX: x, clientY: y } = e;
          void speller.suggest(hit.text).then((suggestions) => setMenu({ hit, x, y, suggestions }));
        }) as never} />
      <div ref={mirror} className="vn-spellfield-mirror" aria-hidden="true" style={mirrorStyle}>{parts}</div>
      {menu && (
        <SpellMenu word={menu.hit.text} suggestions={menu.suggestions} x={menu.x} y={menu.y} above={menu.above} {...(menu.hit.kind ? { kind: menu.hit.kind } : {})}
          onReplace={(w) => {
            const f = field.current;
            if (!f) return;
            const next = value.slice(0, menu.hit.start) + w + value.slice(menu.hit.end);
            Object.getOwnPropertyDescriptor(Object.getPrototypeOf(f), "value")!.set!.call(f, next); // dispara el onChange de React
            f.dispatchEvent(new Event("input", { bubbles: true }));
          }}
          onAdd={() => void actions.add(menu.hit.text, "global", menu.hit.kind)}
          {...(speller.isSpanishPrimary() ? { onMarkEnglish: () => void actions.add(menu.hit.text, "global", "english") } : {})}
          onIgnore={() => speller.ignoreOnce(menu.hit.text, menu.hit.start)}
          onIgnoreAll={() => actions.ignoreAll(menu.hit.text)}
          onClose={() => setMenu(null)} />
      )}
    </>
  );
}
