import { useState } from "react";
import { useTranslation } from "react-i18next";
import { coreText } from "@vnote/shared/i18n";
import type { Property } from "@vnote/modules/content";
import { Button, Checkbox, ConfirmDialog, INPUT, Popover } from "@vnote/shared/design";
import type { DatabaseController } from "./databaseController";
import { OptionsEditor } from "./OptionsEditor";

/** Menú «⋯» de una columna: nombre, ajustes de su tipo, posición y borrado con confirmación. */
export function PropertyMenu({ controller, prop, first, last }: { controller: DatabaseController; prop: Property; first: boolean; last: boolean }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState(prop.name);
  const [expression, setExpression] = useState("");
  const [error, setError] = useState<string | null>(null);
  const hasOptions = prop.type === "select" || prop.type === "multi_select" || prop.type === "status";
  const show = (o: boolean) => {
    if (o) { setName(prop.name); setExpression(String(prop.config.expression ?? "")); setError(null); }
    setOpen(o);
  };
  const run = async (action: Promise<{ ok: boolean; error?: { message: string } }>, close = false) => {
    const r = await action;
    setError(r.ok ? null : coreText(r.error!.message));
    if (r.ok && close) setOpen(false);
  };
  return (
    <>
      <Popover align="end" open={open} onOpenChange={show} trigger={<button type="button" aria-label={t("databases.propertyOptions", { name: prop.name })} className="ml-auto opacity-60">⋯</button>}>
        <div className="flex max-h-[60vh] w-72 max-w-full flex-col gap-2 overflow-y-auto font-normal">
          <label className="flex flex-col gap-1 text-[length:var(--text-ui-small-size)]">{t("databases.newPropertyName")}
            <input aria-label={t("databases.newPropertyName")} value={name} onChange={(e) => setName(e.target.value)} className={INPUT} />
          </label>
          <Button size="sm" onClick={() => void run(controller.renameProperty(prop.id, name), true)}>{t("databases.rename")}</Button>
          {prop.type === "date" && <Checkbox label={t("databases.useAsTask")} checked={prop.config.asTask === true} onChange={(v) => void run(controller.updatePropertyConfig(prop.id, { asTask: v }))} />}
          {hasOptions && <OptionsEditor prop={prop} onChange={(options) => void run(controller.updatePropertyConfig(prop.id, { options }))} />}
          {prop.type === "formula" && (
            <>
              <label className="flex flex-col gap-1 text-[length:var(--text-ui-small-size)]">{t("databases.formula")}
                <input aria-label={t("databases.formula")} value={expression} onChange={(e) => setExpression(e.target.value)} className={`${INPUT} font-mono`} />
              </label>
              <Button size="sm" onClick={() => void run(controller.updateFormula(prop.id, expression), true)}>{t("databases.saveFormula")}</Button>
            </>
          )}
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" disabled={first} onClick={() => void run(controller.shiftProperty(prop.id, -1))}>{t("databases.moveLeft")}</Button>
            <Button size="sm" variant="ghost" disabled={last} onClick={() => void run(controller.shiftProperty(prop.id, 1))}>{t("databases.moveRight")}</Button>
          </div>
          <Button size="sm" variant="danger" onClick={() => { setOpen(false); setDeleting(true); }}>{t("databases.deleteProperty")}</Button>
          {error && <p role="alert" className="text-[length:var(--text-ui-small-size)] text-[var(--c-danger)]">{error}</p>}
        </div>
      </Popover>
      <ConfirmDialog open={deleting} onOpenChange={setDeleting} title={t("databases.deletePropertyTitle", { name: prop.name })}
        description={t(prop.type === "relation" ? "databases.deleteRelationBody" : "databases.deletePropertyBody")}
        confirmLabel={t("databases.deleteProperty")} cancelLabel={t("databases.cancel")} onConfirm={() => { setDeleting(false); void controller.deleteProperty(prop.id); }} />
    </>
  );
}
