import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ROLLUP_FUNCTIONS, type Property, type RollupFunction } from "@vnote/modules/content";
import { Dropdown, INPUT } from "@vnote/shared/design";
import type { DatabaseController } from "./databaseController";
import { useDatabase } from "./useDatabase";

export type RelationDraft = { targetDatabaseId: string; pairedName: string };
export type RollupDraft = { relationPropertyId: string; fn: RollupFunction; targetPropertyId: string };

export function RelationFields({ controller, draft, onChange }: { controller: DatabaseController; draft: RelationDraft; onChange: (d: RelationDraft) => void }) {
  const { t } = useTranslation();
  const [databases, setDatabases] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => { void controller.listDatabases().then(setDatabases); }, [controller]);
  return (
    <>
      <label className="flex flex-col gap-1 text-sm">{t("databases.relatedDatabase")}
        <Dropdown aria-label={t("databases.relatedDatabase")} value={draft.targetDatabaseId} onChange={(e) => onChange({ ...draft, targetDatabaseId: e.target.value })}>
          <option value="">{t("databases.noValue")}</option>
          {databases.map((d) => <option key={d.id} value={d.id}>{d.name.trim() === "" ? t("databases.untitled") : d.name}</option>)}
        </Dropdown>
      </label>
      <label className="flex flex-col gap-1 text-sm">{t("databases.pairedName")}
        <input aria-label={t("databases.pairedName")} value={draft.pairedName} onChange={(e) => onChange({ ...draft, pairedName: e.target.value })} className={INPUT} />
      </label>
    </>
  );
}

const NUMERIC = new Set(["number", "formula", "rollup"]);

export function RollupFields({ controller, draft, onChange }: { controller: DatabaseController; draft: RollupDraft; onChange: (d: RollupDraft) => void }) {
  const { t } = useTranslation();
  const relations = useDatabase(controller).properties.filter((p) => p.type === "relation");
  const relation = relations.find((p) => p.id === draft.relationPropertyId);
  const target = relation ? String(relation.config.targetDatabaseId) : null;
  const [targets, setTargets] = useState<Property[]>([]);
  useEffect(() => { if (target) void controller.propertiesOf(target).then((all) => setTargets(all.filter((p) => NUMERIC.has(p.type)))); else setTargets([]); }, [controller, target]);
  // Con una sola relación no hay nada que elegir
  useEffect(() => { if (!relation && relations[0]) onChange({ ...draft, relationPropertyId: relations[0].id }); });
  if (relations.length === 0) return <p className="text-sm">{t("databases.needRelation")}</p>;
  return (
    <>
      <label className="flex flex-col gap-1 text-sm">{t("databases.rollupRelation")}
        <Dropdown aria-label={t("databases.rollupRelation")} value={draft.relationPropertyId} onChange={(e) => onChange({ ...draft, relationPropertyId: e.target.value, targetPropertyId: "" })}>
          {relations.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Dropdown>
      </label>
      <label className="flex flex-col gap-1 text-sm">{t("databases.rollupFunction")}
        <Dropdown aria-label={t("databases.rollupFunction")} value={draft.fn} onChange={(e) => onChange({ ...draft, fn: e.target.value as RollupFunction })}>
          {ROLLUP_FUNCTIONS.map((f) => <option key={f} value={f}>{t(`databases.fn.${f}`)}</option>)}
        </Dropdown>
      </label>
      {draft.fn !== "count" && (
        <label className="flex flex-col gap-1 text-sm">{t("databases.rollupTarget")}
          <Dropdown aria-label={t("databases.rollupTarget")} value={draft.targetPropertyId} onChange={(e) => onChange({ ...draft, targetPropertyId: e.target.value })}>
            <option value="">{t("databases.noValue")}</option>
            {targets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Dropdown>
        </label>
      )}
    </>
  );
}
