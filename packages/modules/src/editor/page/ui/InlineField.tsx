import { useEffect, useRef, type KeyboardEvent } from "react";
import { TextField, cx } from "@vnote/shared/design";

/** `TextField` del sistema para filas y barras compactas: la etiqueta queda solo para lectores de pantalla (sr-only) y el control conserva su nombre accesible. */
export function InlineField({ label, value, onChange, onKeyDown, onBlur, autoFocus, placeholder, type, maxLength, className, wrapperClassName, error, readOnly }: {
  label: string; value: string; onChange: (v: string) => void; onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void; onBlur?: () => void;
  autoFocus?: boolean; placeholder?: string; type?: string; maxLength?: number; className?: string; wrapperClassName?: string; error?: string; readOnly?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (autoFocus) box.current?.querySelector("input")?.focus(); }, [autoFocus]);
  // shortcut: TextField no tiene readOnly; se aplica al <input> real hasta que el sistema lo incluya.
  useEffect(() => { const i = box.current?.querySelector("input"); if (i) i.readOnly = readOnly === true; }, [readOnly]);
  return (
    <div ref={box} className={cx("[&_label]:sr-only", wrapperClassName)} onKeyDown={onKeyDown} onBlur={onBlur}>
      <TextField label={label} value={value} onChange={(v) => onChange(maxLength ? v.slice(0, maxLength) : v)} {...(error ? { error } : {})} {...(placeholder ? { placeholder } : {})} {...(type ? { type } : {})} {...(className ? { className } : {})} />
    </div>
  );
}
