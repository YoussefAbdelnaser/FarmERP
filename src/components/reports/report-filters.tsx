"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";

export interface FilterValues {
  period: string; from: string; to: string; species: string; batch: string; compare: boolean; planned: boolean;
}

/**
 * Report filters as a plain GET form: the chosen view lives in the URL and can be bookmarked.
 * Picking a preset applies it at once; typing dates switches to a custom range.
 */
export function ReportFilters({
  values, species, batches, showCompare = true, showPlanned = false,
}: {
  values: FilterValues;
  species: { id: string; name: string }[];
  batches: { id: string; code: string; speciesId: string }[];
  showCompare?: boolean;
  showPlanned?: boolean;
}) {
  const t = useTranslations("reports");
  const form = useRef<HTMLFormElement>(null);
  const [period, setPeriod] = useState(values.period);
  const [sp, setSp] = useState(values.species);
  const custom = period === "custom";
  const dates = custom ? "" : "opacity-60";
  return (
    <form ref={form} method="get" className="flex flex-wrap items-end gap-3 print:hidden" aria-label={t("filters")}>
      <div className="flex flex-col gap-1">
        <Label htmlFor="f-period">{t("period")}</Label>
        <Select id="f-period" name="period" value={period} className="w-40"
          onChange={(e) => { setPeriod(e.target.value); if (e.target.value !== "custom") setTimeout(() => form.current?.requestSubmit()); }}>
          {["this-month", "last-month", "this-year", "custom"].map((p) => <option key={p} value={p}>{t(`p_${p}`)}</option>)}
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="f-from">{t("from")}</Label>
        <Input id="f-from" name="from" defaultValue={values.from} placeholder="DD/MM/YYYY" dir="ltr" className={`w-32 ${dates}`}
          onChange={() => setPeriod("custom")} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="f-to">{t("to")}</Label>
        <Input id="f-to" name="to" defaultValue={values.to} placeholder="DD/MM/YYYY" dir="ltr" className={`w-32 ${dates}`}
          onChange={() => setPeriod("custom")} />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="f-species">{t("species")}</Label>
        <Select id="f-species" name="species" value={sp} onChange={(e) => setSp(e.target.value)} className="w-40">
          <option value="">{t("allSpecies")}</option>
          {species.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="f-batch">{t("batch")}</Label>
        <Select id="f-batch" name="batch" defaultValue={values.batch} className="w-40">
          <option value="">{t("allBatches")}</option>
          {batches.filter((b) => !sp || b.speciesId === sp).map((b) => <option key={b.id} value={b.id}>{b.code}</option>)}
        </Select>
      </div>
      {showCompare && (
        <label className="flex h-9 items-center gap-2 text-sm">
          <input type="checkbox" name="compare" value="1" defaultChecked={values.compare} className="size-4" />{t("compare")}
        </label>
      )}
      {showPlanned && (
        <label className="flex h-9 items-center gap-2 text-sm">
          <input type="checkbox" name="planned" value="1" defaultChecked={values.planned} className="size-4" />{t("showPlanned")}
        </label>
      )}
      <Button type="submit" variant="outline"><Filter />{t("apply")}</Button>
    </form>
  );
}
