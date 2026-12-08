"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Plus, Trash2, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Field, FormResult, newKey, nm, todayText, useAction } from "@/components/forms/form-kit";
import { backfillAction, feedingRunAction, plannedFeedingAction, savePlanAction } from "@/app/actions/feed";
import { formatMoney, formatNumber } from "@/lib/format";

type Ingredient = { id: string; name: string; nameAr: string | null; unit: string; stock: string };
type Group = { id: string; code: string; name: string; heads?: number };

interface PItem { key: string; ingredientId: string; qty: string }
interface Phase { key: string; name: string; startDate: string; endDate: string; feedingsPerDay: string; items: PItem[] }
const blankItem = (): PItem => ({ key: newKey(), ingredientId: "", qty: "" });
const blankPhase = (n: number, start = ""): Phase => ({ key: newKey(), name: `Phase ${n}`, startDate: start, endDate: "", feedingsPerDay: "2", items: [blankItem()] });

export interface PlanValues { id: string; groupId: string; name: string; notes: string; phases: Phase[] }

export function PlanEditor({ groups, ingredients, plan }: { groups: Group[]; ingredients: Ingredient[]; plan?: PlanValues }) {
  const t = useTranslations("plan");
  const locale = useLocale();
  const router = useRouter();
  const [groupId, setGroupId] = React.useState(plan?.groupId ?? groups[0]?.id ?? "");
  const [name, setName] = React.useState(plan?.name ?? "");
  const [phases, setPhases] = React.useState<Phase[]>(plan?.phases ?? [blankPhase(1, todayText())]);
  const { pending, result, run } = useAction(savePlanAction);
  const heads = groups.find((g) => g.id === groupId)?.heads ?? 0;
  const updP = (k: string, p: Partial<Phase>) => setPhases((ps) => ps.map((x) => (x.key === k ? { ...x, ...p } : x)));
  const updI = (pk: string, ik: string, p: Partial<PItem>) => setPhases((ps) => ps.map((x) => (x.key === pk ? { ...x, items: x.items.map((i) => (i.key === ik ? { ...i, ...p } : i)) } : x)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await run({
      groupId, name,
      phases: phases.map((p) => ({
        name: p.name, startDate: p.startDate, endDate: p.endDate.trim() || undefined, feedingsPerDay: Number(p.feedingsPerDay || 2),
        items: p.items.filter((i) => i.ingredientId && i.qty.trim()).map((i) => ({ ingredientId: i.ingredientId, qtyPerHeadPerDay: i.qty.trim() })),
      })),
    }, plan?.id);
    if (r.ok) router.push("/feed");
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Card className="grid gap-4 p-4 sm:grid-cols-2">
        <Field label={t("group")} htmlFor="pg" hint={heads ? t("heads", { n: heads }) : undefined}>
          <Select id="pg" value={groupId} onChange={(e) => setGroupId(e.target.value)} disabled={!!plan}>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.code} · {g.name}</option>)}
          </Select>
        </Field>
        <Field label={t("name")} htmlFor="pn"><Input id="pn" value={name} onChange={(e) => setName(e.target.value)} required /></Field>
      </Card>
      {phases.map((p, pi) => {
        const perHead = p.items.reduce((a, i) => a + Number(i.qty || 0), 0);
        return (
          <Card key={p.key} className="flex flex-col gap-3 p-4">
            <div className="flex flex-wrap items-end gap-3">
              <Field label={t("phaseName")} htmlFor={`n${p.key}`} className="w-48"><Input id={`n${p.key}`} value={p.name} onChange={(e) => updP(p.key, { name: e.target.value })} required /></Field>
              <Field label={t("start")} htmlFor={`s${p.key}`} className="w-36"><Input id={`s${p.key}`} dir="ltr" placeholder="DD/MM/YYYY" value={p.startDate} onChange={(e) => updP(p.key, { startDate: e.target.value })} required /></Field>
              <Field label={t("end")} htmlFor={`e${p.key}`} className="w-36"><Input id={`e${p.key}`} dir="ltr" placeholder={pi === phases.length - 1 ? t("openEnded") : "DD/MM/YYYY"} value={p.endDate} onChange={(e) => updP(p.key, { endDate: e.target.value })} /></Field>
              <Field label={t("feedingsPerDay")} htmlFor={`f${p.key}`} className="w-28"><Input id={`f${p.key}`} dir="ltr" inputMode="numeric" value={p.feedingsPerDay} onChange={(e) => updP(p.key, { feedingsPerDay: e.target.value })} /></Field>
              <div className="ms-auto flex gap-1">
                <Button type="button" variant="ghost" size="icon" aria-label={t("copyPhase")} title={t("copyPhase")} onClick={() => setPhases((ps) => [...ps, { ...p, key: newKey(), name: `Phase ${ps.length + 1}`, startDate: "", endDate: "", items: p.items.map((i) => ({ ...i, key: newKey() })) }])}><Copy /></Button>
                <Button type="button" variant="ghost" size="icon" aria-label={t("removePhase")} onClick={() => setPhases((ps) => (ps.length > 1 ? ps.filter((x) => x.key !== p.key) : ps))}><Trash2 /></Button>
              </div>
            </div>
            <table className="w-full text-sm">
              <thead className="text-muted-foreground">
                <tr><th className="p-1 text-start font-medium">{t("ingredient")}</th><th className="p-1 text-start font-medium">{t("perHead")}</th><th className="p-1 text-end font-medium">{t("groupPerDay")}</th><th /></tr>
              </thead>
              <tbody>
                {p.items.map((i) => (
                  <tr key={i.key}>
                    <td className="p-1">
                      <Select aria-label={t("ingredient")} value={i.ingredientId} onChange={(e) => updI(p.key, i.key, { ingredientId: e.target.value })}>
                        <option value="">—</option>
                        {ingredients.map((g) => <option key={g.id} value={g.id}>{nm(g, locale)}</option>)}
                      </Select>
                    </td>
                    <td className="p-1"><Input aria-label={t("perHead")} dir="ltr" inputMode="decimal" className="w-28" value={i.qty} onChange={(e) => updI(p.key, i.key, { qty: e.target.value })} /></td>
                    <td className="p-1 text-end tabular-nums" dir="ltr">{i.qty ? formatNumber(Number(i.qty) * heads, locale, 1) : ""}</td>
                    <td className="p-1 text-end"><Button type="button" variant="ghost" size="icon" aria-label={t("removeIngredient")} onClick={() => updP(p.key, { items: p.items.length > 1 ? p.items.filter((x) => x.key !== i.key) : p.items })}><Trash2 /></Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex items-center justify-between">
              <Button type="button" variant="outline" size="sm" onClick={() => updP(p.key, { items: [...p.items, blankItem()] })}><Plus />{t("addIngredient")}</Button>
              <span className="text-xs text-muted-foreground" dir="auto">{t("totals", { perHead: formatNumber(perHead, locale, 2), group: formatNumber(perHead * heads, locale, 1) })}</span>
            </div>
          </Card>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => setPhases((ps) => [...ps, blankPhase(ps.length + 1)])}><Plus />{t("addPhase")}</Button>
        <Button type="submit" disabled={pending}>{t("save")}</Button>
      </div>
      <p className="text-xs text-muted-foreground">{t("note")}</p>
      <FormResult result={result} />
    </form>
  );
}

type Planned = Awaited<ReturnType<typeof plannedFeedingAction>>;

export function DailyFeedingForm({ groups, ingredients, defaultGroup, canOverride }: { groups: Group[]; ingredients: Ingredient[]; defaultGroup?: string; canOverride: boolean }) {
  const t = useTranslations("daily");
  const locale = useLocale();
  const router = useRouter();
  const [groupId, setGroupId] = React.useState(defaultGroup ?? groups[0]?.id ?? "");
  const [date, setDate] = React.useState(todayText());
  const [planned, setPlanned] = React.useState<Planned>(null);
  const [actual, setActual] = React.useState<Record<string, string>>({});
  const [extra, setExtra] = React.useState<{ key: string; ingredientId: string; qty: string }[]>([]);
  const [notes, setNotes] = React.useState("");
  const [override, setOverride] = React.useState("");
  const [loading, startLoad] = React.useTransition();
  const [key, setKey] = React.useState(newKey);
  const { pending, result, run, reset } = useAction(feedingRunAction);

  React.useEffect(() => {
    if (!groupId || !/^\d{2}\/\d{2}\/\d{4}$/.test(date)) return;
    startLoad(async () => {
      const p = await plannedFeedingAction(groupId, date);
      setPlanned(p);
      setActual(Object.fromEntries((p?.lines ?? []).map((l) => [l.ingredientId, l.plannedQty])));
      setExtra([]);
    });
  }, [groupId, date]);

  const lines = [
    ...(planned?.lines ?? []).map((l) => ({ ingredientId: l.ingredientId, plannedQty: l.plannedQty, actualQty: actual[l.ingredientId] ?? "0" })),
    ...extra.filter((x) => x.ingredientId && x.qty.trim()).map((x) => ({ ingredientId: x.ingredientId, plannedQty: "0", actualQty: x.qty.trim() })),
  ];
  const cost = (planned?.lines ?? []).reduce((a, l) => a + Number(actual[l.ingredientId] || 0) * Number(l.avgCost), 0);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await run({ groupId, date, notes: notes || undefined, overrideReason: override.trim() || undefined, idempotencyKey: key, lines });
    if (r.ok) { setKey(newKey()); setNotes(""); setOverride(""); router.refresh(); }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Card className="grid gap-4 p-4 sm:grid-cols-3">
        <Field label={t("group")} htmlFor="dg">
          <Select id="dg" value={groupId} onChange={(e) => { setGroupId(e.target.value); reset(); }}>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.code} · {g.name}</option>)}
          </Select>
        </Field>
        <Field label={t("date")} htmlFor="dd" hint="DD/MM/YYYY"><Input id="dd" dir="ltr" value={date} onChange={(e) => { setDate(e.target.value); reset(); }} required /></Field>
        <div className="flex flex-col justify-end gap-1 text-sm">
          {loading ? <span className="text-muted-foreground">…</span> : planned && (
            <>
              <span>{t("headCount", { n: planned.headCount })}</span>
              <span className="text-muted-foreground">{planned.phase ? t("phase", { name: planned.phase.name }) : t("noPlan")}</span>
            </>
          )}
        </div>
      </Card>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-start font-medium">{t("ingredient")}</th>
                <th className="px-3 py-2 text-end font-medium">{t("perHead")}</th>
                <th className="px-3 py-2 text-end font-medium">{t("planned")}</th>
                <th className="px-3 py-2 text-start font-medium">{t("actual")}</th>
                <th className="px-3 py-2 text-end font-medium">{t("difference")}</th>
                <th className="px-3 py-2 text-end font-medium">{t("inStock")}</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(planned?.lines ?? []).map((l) => {
                const a = Number(actual[l.ingredientId] || 0);
                const diff = a - Number(l.plannedQty);
                const short = a > Number(l.stock);
                return (
                  <tr key={l.ingredientId}>
                    <td className="px-3 py-1.5">{nm(l, locale)}</td>
                    <td className="px-3 py-1.5 text-end tabular-nums" dir="ltr">{formatNumber(l.perHead, locale, 2)}</td>
                    <td className="px-3 py-1.5 text-end tabular-nums" dir="ltr">{formatNumber(l.plannedQty, locale, 1)}</td>
                    <td className="px-3 py-1.5"><Input aria-label={`${t("actual")} ${l.name}`} dir="ltr" inputMode="decimal" className="w-28" value={actual[l.ingredientId] ?? ""} onChange={(e) => setActual({ ...actual, [l.ingredientId]: e.target.value })} /></td>
                    <td className={`px-3 py-1.5 text-end tabular-nums ${diff !== 0 ? "text-warning" : ""}`} dir="ltr">{diff !== 0 ? formatNumber(diff, locale, 1) : ""}</td>
                    <td className={`px-3 py-1.5 text-end tabular-nums ${short ? "font-medium text-destructive" : "text-muted-foreground"}`} dir="ltr">{formatNumber(l.stock, locale, 1)}</td>
                  </tr>
                );
              })}
              {extra.map((x) => (
                <tr key={x.key}>
                  <td className="px-3 py-1.5" colSpan={3}>
                    <Select aria-label={t("ingredient")} value={x.ingredientId} onChange={(e) => setExtra(extra.map((y) => (y.key === x.key ? { ...y, ingredientId: e.target.value } : y)))}>
                      <option value="">—</option>
                      {ingredients.filter((i) => !planned?.lines.some((l) => l.ingredientId === i.id)).map((i) => <option key={i.id} value={i.id}>{nm(i, locale)}</option>)}
                    </Select>
                  </td>
                  <td className="px-3 py-1.5"><Input aria-label={t("actual")} dir="ltr" inputMode="decimal" className="w-28" value={x.qty} onChange={(e) => setExtra(extra.map((y) => (y.key === x.key ? { ...y, qty: e.target.value } : y)))} /></td>
                  <td colSpan={2} className="px-3 py-1.5 text-end"><Button type="button" variant="ghost" size="icon" aria-label={t("remove")} onClick={() => setExtra(extra.filter((y) => y.key !== x.key))}><Trash2 /></Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t p-3">
          <Button type="button" variant="outline" size="sm" onClick={() => setExtra([...extra, { key: newKey(), ingredientId: "", qty: "" }])}><Plus />{t("addUnplanned")}</Button>
          <span className="text-sm">{t("estCost")}: <span className="font-semibold tabular-nums" dir="ltr">{formatMoney(cost, locale)}</span></span>
        </div>
      </Card>
      <Field label={t("notes")} htmlFor="dn"><Input id="dn" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      {canOverride && result && !result.ok && result.code === "NEGATIVE_STOCK" && (
        <Field label={t("overrideReason")} htmlFor="do" hint={t("overrideHint")}><Input id="do" value={override} onChange={(e) => setOverride(e.target.value)} /></Field>
      )}
      <div><Button type="submit" disabled={pending || loading || !lines.length || !planned?.headCount}>{t("save")}</Button></div>
      <FormResult result={result} success={t("saved")} />
    </form>
  );
}

export function BackfillForm({ groups }: { groups: Group[] }) {
  const t = useTranslations("backfill");
  const router = useRouter();
  const [groupId, setGroupId] = React.useState(groups[0]?.id ?? "");
  const [from, setFrom] = React.useState("");
  const [to, setTo] = React.useState("");
  const { pending, result, run } = useAction(backfillAction);
  return (
    <form className="flex flex-col gap-4" onSubmit={async (e) => { e.preventDefault(); const r = await run({ groupId, from, to }); if (r.ok) router.refresh(); }}>
      <Card className="grid gap-4 p-4 sm:grid-cols-3">
        <Field label={t("group")} htmlFor="bg">
          <Select id="bg" value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.code} · {g.name}</option>)}
          </Select>
        </Field>
        <Field label={t("from")} htmlFor="bf" hint="DD/MM/YYYY"><Input id="bf" dir="ltr" value={from} onChange={(e) => setFrom(e.target.value)} required /></Field>
        <Field label={t("to")} htmlFor="bt" hint="DD/MM/YYYY"><Input id="bt" dir="ltr" value={to} onChange={(e) => setTo(e.target.value)} required /></Field>
      </Card>
      <div><Button type="submit" disabled={pending}>{t("run")}</Button></div>
      <FormResult result={result} success={result?.ok && result.data ? t("done", { posted: result.data.posted, skipped: result.data.skipped }) : undefined} />
    </form>
  );
}
