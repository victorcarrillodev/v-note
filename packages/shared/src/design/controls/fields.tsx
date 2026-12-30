import { useId, useRef, type ComponentProps, type ReactNode } from "react";
import { cx } from "../cx";
import { Dropdown } from "./ChoiceMenu";
import { Button } from "./Button";
import { INPUT } from "./formStyles";

const CONTROL = "w-full rounded-[var(--radius-md)] border bg-[var(--c-card)] px-2.5 outline-none transition-colors duration-[var(--motion-fast)] text-[length:var(--text-ui-size)] text-[var(--c-text)] placeholder:text-[var(--c-text-placeholder)] disabled:cursor-not-allowed disabled:opacity-60";
const border = (error?: string) => (error ? "border-[var(--c-danger)]" : "border-[var(--c-border-control)] hover:border-[var(--c-text-muted)]");

function Field({ id, label, error, children }: { id: string; label: string; error?: string | undefined; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-[length:var(--text-ui-small-size)] font-medium text-[var(--c-text)]">{label}</label>
      {children}
      {error && <p id={`${id}-error`} role="alert" className="flex items-center gap-1 text-[length:var(--text-note-size)] text-[var(--c-danger)]">{error}</p>}
    </div>
  );
}
const describe = (id: string, error?: string) => ({ "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined });

/** Campo de texto con etiqueta visible; el error se comunica con borde, `aria-invalid` y un MENSAJE (no solo color). */
export function TextField({ label, value, onChange, error, type = "text", placeholder, disabled, className, ariaLabel, spellCheck }: { ariaLabel?: string; spellCheck?: boolean; label: string; value: string; onChange: (v: string) => void; error?: string; type?: string; placeholder?: string; disabled?: boolean; className?: string }) {
  const id = useId();
  return (
    <Field id={id} label={label} error={error}>
      <input id={id} type={type} spellCheck={spellCheck} {...(ariaLabel ? { "aria-label": ariaLabel } : {})} value={value} placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value)} {...describe(id, error)} className={cx(CONTROL, "h-8", border(error), className)} />
    </Field>
  );
}

export function TextArea({ label, value, onChange, error, placeholder, className }: { label: string; value: string; onChange: (v: string) => void; error?: string; placeholder?: string; className?: string }) {
  const id = useId();
  const rows = Math.min(12, Math.max(3, value.split("\n").length));
  return (
    <Field id={id} label={label} error={error}>
      <textarea id={id} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} {...describe(id, error)} className={cx(CONTROL, "py-1", border(error), className)} />
    </Field>
  );
}

export function Select({ label, value, onChange, options, error }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; error?: string }) {
  const id = useId();
  return (
    <Field id={id} label={label} error={error}>
      <Dropdown id={id} value={value} onChange={(e) => onChange(e.target.value)} className={error ? "!border-[var(--c-danger)]" : ""}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Dropdown>
    </Field>
  );
}

const INLINE = "h-7 w-full min-w-0 rounded-[var(--radius-xs)] border border-transparent bg-transparent px-1 text-[length:var(--text-ui-small-size)] text-[var(--c-text)] hover:border-[var(--c-border)] focus:border-[var(--c-text-muted)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60";

/** Campo de una línea sin etiqueta propia (búsquedas, edición en el sitio, campos dentro de otra etiqueta): mismo estilo que `TextField`; pasa `aria-label` o envuélvelo en un `<label>`. */
export function Input({ inline = false, bare = false, className, ...rest }: ComponentProps<"input"> & { /** Sin borde en reposo, para editar en celdas o en el sitio. */ inline?: boolean; /** Sin estilo propio: solo para envolturas (corrector ortográfico) que reciben las clases del campo que decoran. */ bare?: boolean }) {
  return <input {...rest} className={bare ? className : cx(inline ? INLINE : INPUT, className)} />;
}

/** Área de texto sin etiqueta propia (notas rápidas, comentarios): mismo estilo que `TextArea`; pasa `aria-label`. */
export function AreaInput({ bare = false, className, ...rest }: ComponentProps<"textarea"> & { /** Sin estilo propio: solo para envolturas que reciben las clases del campo que decoran. */ bare?: boolean }) {
  return <textarea {...rest} className={bare ? className : cx(CONTROL, border(), "resize-y py-1", className)} />;
}

/** Botón que abre el selector de archivos del sistema (el `<input type="file">` queda oculto dentro). `onFiles` recibe los archivos elegidos. */
export function FilePicker({ label, onFiles, accept, multiple, directory, disabled, size, className }: { label: string; onFiles: (files: File[]) => void; accept?: string; multiple?: boolean; directory?: boolean; disabled?: boolean; size?: "md" | "sm"; className?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button disabled={disabled} {...(size ? { size } : {})} {...(className ? { className } : {})} onClick={() => ref.current?.click()}>{label}</Button>
      <input ref={ref} type="file" hidden tabIndex={-1} aria-label={label} disabled={disabled} {...(accept ? { accept } : {})} {...(multiple || directory ? { multiple: true } : {})} {...(directory ? ({ webkitdirectory: "" } as Record<string, string>) : {})}
        onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
    </>
  );
}
