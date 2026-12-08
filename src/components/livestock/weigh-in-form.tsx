"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field, FormResult, useAction } from "@/components/forms/form-kit";
import { weighInAction } from "@/app/actions/livestock";
import { formatNumber } from "@/lib/format";

export interface WeighAnimal { id: string; tag: string; groupId: string | null; groupCode: string | null; lastWeight: string | null; lastDate: string | null; lastDateIso: string | null }

const daysBetween = (fromIso: string, toText: string) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(toText.trim());
  if (!m) return null;
  const to = Date.UTC(+m[3], +m[2] - 1, +m[1]);
  return Math.round((to - Date.parse(fromIso)) / 86_400_000);
};

export function WeighInForm({ animals, groups, defaultDate, defaultGroup }: {
  animals: WeighAnimal[]; groups: { id: string; code: string; name: string }[]; defaultDate: string; defaultGroup?: string;
}) {
  const t = useTranslations("weighIn");
  const locale = useLocale();
  const router = useRouter();
  const [date, setDate] = React.useState(defaultDate);
  const [method, setMethod] = React.useState<"SCALE" | "ESTIMATE">("SCALE");
  const [group, setGroup] = React.useState(defaultGroup ?? "");
  const [w, setW] = React.useState<Record<string, string>>({});
  const { pending, result, run, reset } = useAction(weighInAction);
  const list = animals.filter((a) => !group || a.groupId === group);
  const filled = list.filter((a) => w[a.id]?.trim());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await run({ date, method, entries: filled.map((a) => ({ animalId: a.id, weightKg: w[a.id].trim() })) });
    if (r.ok) { setW({}); router.refresh(); }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Card className="grid gap-4 p-4 sm:grid-cols-3">
        <Field label={t("date")} htmlFor="wd" hint={t("dateHint")}><Input id="wd" dir="ltr" value={date} onChange={(e) => { setDate(e.target.value); reset(); }} required /></Field>
        <Field label={t("group")} htmlFor="wg">
          <Select id="wg" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">{t("allGroups")}</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.code} · {g.name}</option>)}
          </Select>
        </Field>
        <Field label={t("method")} htmlFor="wm">
          <Select id="wm" value={method} onChange={(e) => setMethod(e.target.value as "SCALE" | "ESTIMATE")}>
            <option value="SCALE">{t("scale")}</option><option value="ESTIMATE">{t("estimate")}</option>
          </Select>
        </Field>
      </Card>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-start font-medium">{t("tag")}</th>
                <th className="px-3 py-2 text-start font-medium">{t("group")}</th>
                <th className="px-3 py-2 text-end font-medium">{t("lastWeight")}</th>
                <th className="px-3 py-2 text-start font-medium">{t("newWeight")}</th>
                <th className="px-3 py-2 text-end font-medium">{t("gain")}</th>
                <th className="px-3 py-2 text-end font-medium">{t("adg")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {list.map((a) => {
                const v = Number(w[a.id]);
                const gain = a.lastWeight && v ? v - Number(a.lastWeight) : null;
                const days = a.lastDateIso ? daysBetween(a.lastDateIso, date) : null;
                const adg = gain !== null && days && days > 0 ? gain / days : null;
                return (
                  <tr key={a.id}>
                    <td className="px-3 py-1.5 font-medium" dir="ltr">{a.tag}</td>
                    <td className="px-3 py-1.5 text-muted-foreground">{a.groupCode}</td>
                    <td className="px-3 py-1.5 text-end tabular-nums" dir="ltr">{a.lastWeight ? `${formatNumber(a.lastWeight, locale, 1)} · ${a.lastDate}` : "—"}</td>
                    <td className="px-3 py-1.5"><Input aria-label={`${t("newWeight")} ${a.tag}`} dir="ltr" inputMode="decimal" className="w-28" value={w[a.id] ?? ""} onChange={(e) => setW({ ...w, [a.id]: e.target.value })} /></td>
                    <td className={`px-3 py-1.5 text-end tabular-nums ${gain !== null && gain < 0 ? "text-destructive" : ""}`} dir="ltr">{gain !== null ? formatNumber(gain, locale, 1) : ""}</td>
                    <td className="px-3 py-1.5 text-end tabular-nums" dir="ltr">{adg !== null ? formatNumber(adg, locale, 2) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t("filled", { n: filled.length, total: list.length })}</p>
        <Button type="submit" disabled={pending || !filled.length}>{t("save")}</Button>
      </div>
      <FormResult result={result} success={result?.ok ? t("saved", { n: Number(result.data ?? 0) }) : undefined} />
    </form>
  );
}
