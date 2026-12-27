import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@vnote/shared/design";
import { fileNameError } from "@vnote/modules/content";

/**
 * Nombre de un archivo de código, para crearlo (`value` vacío) o renombrarlo. Enter confirma, Esc cancela y perder el foco confirma solo si el nombre vale.
 * `onDone` recibe el nombre (o `null` si se canceló) y si el foco debe volver a quien abrió el campo.
 * El error va al final y a todo el ancho: ponlo dentro de una fila `flex-wrap`.
 */
export function FileNameField({ value = "", names, onDone }: { value?: string; names: Iterable<string>; onDone: (name: string | null, refocus: boolean) => void }) {
  const { t } = useTranslation();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const [error, setError] = useState<"empty" | "duplicate" | null>(null);

  // Tras el cierre del menú que lo abrió: al cerrarse, el menú devuelve el foco a su botón.
  useEffect(() => {
    const timer = setTimeout(() => { input.current?.focus(); input.current?.select(); });
    return () => clearTimeout(timer);
  }, []);

  const finish = (name: string | null, refocus: boolean) => {
    if (done.current) return;
    done.current = true;
    onDone(name, refocus);
  };
  const typed = () => input.current?.value.trim() ?? "";
  const check = () => fileNameError(typed(), names, value || undefined);

  return (
    <>
      <Input
        ref={input} inline data-code-file-name="" className={`!w-44 max-w-full ${error ? "!border-[var(--c-danger)]" : ""}`}
        aria-label={t("editor.codeFile.name")} placeholder={t("editor.codeFile.namePlaceholder")} defaultValue={value} spellCheck={false} autoComplete="off"
        aria-invalid={error ? true : undefined} aria-describedby={error ? id : undefined}
        onChange={() => setError(null)}
        onBlur={() => finish(check() ? null : typed(), false)}
        onKeyDown={(e) => {
          e.stopPropagation(); // ni el editor de la página ni un diálogo deben atender estas teclas
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") { e.preventDefault(); finish(null, true); }
          if (e.key !== "Enter") return;
          e.preventDefault();
          const problem = check();
          if (problem) setError(problem);
          else finish(typed(), true);
        }}
      />
      {error && <p id={id} role="alert" className="order-last m-0 basis-full px-1 text-[length:var(--text-note-size)] text-[var(--c-danger)]">{t(error === "empty" ? "editor.codeFile.nameEmpty" : "editor.codeFile.nameDuplicate", { name: typed() })}</p>}
    </>
  );
}
