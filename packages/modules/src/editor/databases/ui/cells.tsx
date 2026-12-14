import { Input } from "@vnote/shared/design";
import { SpellField } from "@vnote/modules/spellcheck/ui";
import { coreText } from "@vnote/shared/i18n";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { type Result } from "@vnote/shared";
import { COMPUTED_TYPES, type CellValue, type DateValue, type ErrorValue, type FileRef, type Property, type SelectOption } from "@vnote/modules/content";
import { Button, Checkbox, Chip, Icon, Popover, Tooltip, type ChipTone } from "@vnote/shared/design";
import { blobBytes } from "../../page/ui/cover/encode";
import { useDatabaseAssets } from "./AssetsContext";
import { NewOption, toneOf } from "./OptionsEditor";
import { Dropdown } from "@vnote/shared/design";
import { DateInput } from "../../page/ui/DateInput";

export type CellProps = {
  prop: Property;
  value: CellValue | ErrorValue | null | undefined;
  /** Devuelve el resultado de guardar (con el error del núcleo si el valor no es válido). */
  onCommit: (raw: unknown) => Promise<Result<unknown>>;
  /** Guarda la lista de opciones de la columna (permite crearlas desde la celda). */
  onOptions?: (options: SelectOption[]) => Promise<Result<unknown>>;
  /** Filas de la base relacionada y cómo vincularlas (solo en columnas de relación). */
  relatedRows?: { pageId: string; title: string }[];
  onLink?: (pageId: string, linked: boolean) => Promise<Result<unknown>>;
};

const isError = (v: unknown): v is ErrorValue => typeof v === "object" && v !== null && "error" in v;

/** Texto para mostrar un valor (también el de las propiedades calculadas). */
export function useFormatValue() {
  const { t } = useTranslation();
  return (prop: Property, v: CellValue | ErrorValue | null | undefined): string => {
    if (isError(v)) return `⚠ ${coreText(v.error.message)}`;
    if (v === null || v === undefined) return prop.type === "rollup" || prop.type === "relation" ? "" : "";
    if (prop.type === "checkbox") return v === true ? t("databases.checked") : t("databases.unchecked");
    if (prop.type === "relation") return Array.isArray(v) ? t("databases.linked", { count: v.length }) : "";
    if (prop.type === "files") return Array.isArray(v) ? (v as { name: string }[]).map((f) => f.name).join(", ") : "";
    if (prop.type === "select" || prop.type === "status") return prop.config.options?.find((o) => o.id === v)?.name ?? String(v);
    if (prop.type === "multi_select") return Array.isArray(v) ? v.map((id) => prop.config.options?.find((o) => o.id === id)?.name ?? id).join(", ") : "";
    if (typeof v === "object" && !Array.isArray(v) && "start" in v) { const d = v as DateValue; return d.end ? `${d.start} → ${d.end}` : d.start; }
    if (typeof v === "boolean") return v ? t("databases.checked") : t("databases.unchecked");
    return String(v);
  };
}

function ErrorNote({ message }: { message: string | null }) {
  return message ? <span role="alert" className="block text-[length:var(--text-note-size)] text-[var(--c-danger)]">{message}</span> : null;
}

const CELL_BTN = "!h-auto min-h-6 w-full !justify-start overflow-hidden px-1 text-left font-normal";
const CHIP_BG: Record<ChipTone, string> = { neutral: "", info: "bg-[var(--chip-info-bg)] text-[var(--chip-info-fg)]", success: "bg-[var(--chip-success-bg)] text-[var(--chip-success-fg)]", warning: "bg-[var(--chip-warning-bg)] text-[var(--chip-warning-fg)]", error: "bg-[var(--chip-error-bg)] text-[var(--chip-error-fg)]" };

function RelationCell({ prop, value, rows, onLink }: { prop: Property; value: CellProps["value"]; rows: { pageId: string; title: string }[]; onLink: NonNullable<CellProps["onLink"]> }) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const current = Array.isArray(value) ? (value as string[]) : [];
  const title = (r: { title: string }) => (r.title.trim() === "" ? t("databases.untitled") : r.title);
  return (
    <>
      <Popover trigger={
        <Button variant="ghost" size="sm" aria-label={t("databases.choose", { name: prop.name })} className={CELL_BTN}>
          {current.length === 0 ? t("databases.noValue") : rows.filter((r) => current.includes(r.pageId)).map((r) => <Chip key={r.pageId}>{title(r)}</Chip>)}
        </Button>
      }>
        <div role="group" aria-label={prop.name} className="flex max-h-64 flex-col gap-1 overflow-y-auto">
          {rows.length === 0 && <p>{t("databases.noRelatedRows")}</p>}
          {rows.map((r) => <Checkbox key={r.pageId} label={title(r)} checked={current.includes(r.pageId)} onChange={(v) => void onLink(r.pageId, v).then((x) => setError(x.ok ? null : coreText((x.error as { message: string }).message)))} />)}
        </div>
      </Popover>
      <ErrorNote message={error} />
    </>
  );
}

function FilesCell({ prop, value, onCommit, error }: { prop: Property; value: CellProps["value"]; onCommit: (raw: unknown) => Promise<boolean>; error: string | null }) {
  const { t } = useTranslation();
  const assets = useDatabaseAssets();
  const [failed, setFailed] = useState(false);
  const files = Array.isArray(value) ? (value as FileRef[]) : [];
  const attach = async (list: File[]) => {
    if (!assets) return;
    try {
      const added: FileRef[] = [];
      for (const f of list) {
        const bytes = await blobBytes(f);
        added.push({ hash: (await assets.put(bytes)).hash, name: f.name, size: bytes.length });
      }
      setFailed(false);
      await onCommit([...files, ...added]);
    } catch { setFailed(true); }
  };
  return (
    <>
      <div className="flex items-center gap-1 overflow-hidden">
        {files.map((f) => <Chip key={`${f.hash}:${f.name}`} onRemove={() => void onCommit(files.filter((x) => x !== f))} removeLabel={t("databases.removeFile", { name: f.name })}>{f.name}</Chip>)}
        {assets && (
          <label className="shrink-0 cursor-pointer rounded-[var(--radius-base)] px-1 text-[var(--c-text-muted)] hover:bg-[var(--c-raised)]">
            <Icon name="create" size={14} />
            <Input bare type="file" multiple className="sr-only" aria-label={t("databases.attach", { name: prop.name })} onChange={(e) => { const list = Array.from(e.target.files ?? []); e.target.value = ""; void attach(list); }} />
          </label>
        )}
      </div>
      <ErrorNote message={failed ? t("databases.attachFailed") : error} />
    </>
  );
}

/** Editor de una celda según el tipo de la propiedad (RF-22). Las propiedades calculadas son de solo lectura. */
export function CellEditor({ prop, value, onCommit, onOptions, relatedRows, onLink }: CellProps) {
  const { t } = useTranslation();
  const format = useFormatValue();
  const [draft, setDraft] = useState<string>(typeof value === "number" || typeof value === "string" ? String(value) : "");
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // Se sincroniza con el valor guardado, salvo que la persona esté escribiendo justo ahora en este campo
  useEffect(() => { if (document.activeElement !== inputRef.current) setDraft(typeof value === "number" || typeof value === "string" ? String(value) : ""); }, [value]);

  const commit = async (raw: unknown) => {
    const r = await onCommit(raw);
    setError(r.ok ? null : (r.error as { message: string }).message);
    return r.ok;
  };

  if (prop.type === "relation" && relatedRows && onLink) return <RelationCell prop={prop} value={value} rows={relatedRows} onLink={onLink} />;

  if (COMPUTED_TYPES.has(prop.type)) {
    return isError(value)
      ? <Tooltip label={coreText(value.error.message)}><span tabIndex={0} className="text-[var(--c-danger)]">{format(prop, value)}</span></Tooltip>
      : <span>{format(prop, value)}</span>;
  }

  switch (prop.type) {
    case "checkbox":
      return <Checkbox ariaLabel={prop.name} checked={value === true} onChange={(v) => void commit(v)} />;
    case "select":
    case "status":
      // Sin opciones todavía: se crea la primera aquí mismo
      if (prop.type === "select" && onOptions && (prop.config.options ?? []).length === 0) {
        return (
          <Popover trigger={<Button variant="ghost" size="sm" className={CELL_BTN}>{t("databases.addOption")}</Button>}>
            <NewOption options={[]} onCreate={(o) => void onOptions([o]).then((r) => { if (r.ok) void commit(o.id); })} />
          </Popover>
        );
      }
      return (
        <>
          <Dropdown aria-label={prop.name} value={typeof value === "string" ? value : ""} onChange={(e) => void commit(e.target.value === "" ? null : e.target.value)} className={`w-full ${CHIP_BG[toneOf((prop.config.options ?? []).find((o) => o.id === value))]}`}>
            <option value="">{t("databases.noValue")}</option>
            {(prop.config.options ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </Dropdown>
          <ErrorNote message={error} />
        </>
      );
    case "multi_select": {
      const options = prop.config.options ?? [];
      const current = Array.isArray(value) ? (value as string[]) : [];
      return (
        <>
          <Popover trigger={
            <Button variant="ghost" size="sm" aria-label={t("databases.choose", { name: prop.name })} className={CELL_BTN}>
              {current.length === 0 ? t("databases.noValue") : current.map((id) => { const o = options.find((x) => x.id === id); return <Chip key={id} tone={toneOf(o)}>{o?.name ?? id}</Chip>; })}
            </Button>
          }>
            <div role="group" aria-label={prop.name} className="flex max-h-64 flex-col gap-1 overflow-y-auto">
              {options.map((o) => (
                <Checkbox key={o.id} label={o.name} checked={current.includes(o.id)} onChange={(v) => void commit(v ? [...current, o.id] : current.filter((x) => x !== o.id))} />
              ))}
              {onOptions && <NewOption options={options} onCreate={(o) => void onOptions([...options, o]).then((r) => { if (r.ok) void commit([...current, o.id]); })} />}
            </div>
          </Popover>
          <ErrorNote message={error} />
        </>
      );
    }
    case "date": {
      const d = value && typeof value === "object" && "start" in value ? (value as DateValue) : null;
      const asTask = prop.config.asTask === true;
      return (
        <>
          <DateInput
            type={d?.start?.includes("T") ? "datetime-local" : "date"}
            aria-label={t("databases.startDate", { name: prop.name })}
            value={d?.start ?? ""}
            onChange={(e) => void commit(e.target.value === "" ? null : { ...(d ?? {}), start: e.target.value })}
          />
          {asTask && (
            <div className="mt-1 flex flex-col gap-1 text-[length:var(--text-note-size)]">
              <DateInput type="datetime-local" disabled={!d} aria-label={t("databases.remindAt", { name: prop.name })} value={d?.remind ?? ""} onChange={(e) => { if (!d) return; const { remind: _r, ...rest } = d; void commit(e.target.value === "" ? rest : { ...rest, remind: e.target.value }); }} />
              <Dropdown aria-label={t("task.repeat")} disabled={!d} value={d?.repeat?.freq ?? ""} onChange={(e) => { if (!d) return; const { repeat: _p, ...rest } = d; void commit(e.target.value === "" ? rest : { ...rest, repeat: { freq: e.target.value, interval: 1 } }); }}>
                <option value="">{t("task.never")}</option><option value="daily">{t("task.daily")}</option><option value="weekly">{t("task.weekly")}</option><option value="monthly">{t("task.monthly")}</option><option value="yearly">{t("task.yearly")}</option>
              </Dropdown>
            </div>
          )}
          <ErrorNote message={error} />
        </>
      );
    }
    case "files":
      return <FilesCell prop={prop} value={value} onCommit={commit} error={error} />;
    default: { // texto, número, enlace, correo, teléfono; solo el texto libre se corrige
      const Field = prop.type === "text" ? SpellField : "input";
      return (
        <>
          <Field
            ref={inputRef}
            type="text"
            inputMode={prop.type === "number" ? "decimal" : undefined}
            aria-label={prop.name}
            value={draft}
            aria-invalid={error ? true : undefined}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={(e) => { const cur = typeof value === "number" || typeof value === "string" ? String(value) : ""; const typed = e.currentTarget.value; /* se lee del campo: el borrador puede ir un render por detrás si se pulsa Enter justo al escribir */ if (typed !== cur) void commit(typed); }}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            className="w-full"
          />
          <ErrorNote message={error} />
        </>
      );
    }
  }
}
