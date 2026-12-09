import { Fragment } from "react";
import { getTranslations } from "next-intl/server";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { d, type Decimal } from "@/core/money";
import { formatDate } from "@/core/dates";
import { RECON_KINDS } from "@/core/calc/feed-report";
import { batchBars, dailyPerHead, ingredientBars } from "@/core/calc/feed-charts";
import { formatMoney } from "@/lib/format";
import type { BatchReport, FeedReport, Ingredient, SpeciesReport, Summary } from "@/modules/reports/feed";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { DailyFeedChart, RankedBarChart } from "./feed-charts";

/** Display helpers for the feed report (screen only; files use the export tables). */
export interface Fmt { locale: string; showMoney: boolean }

const tag = (locale: string) => (locale === "ar" ? "ar-EG-u-nu-latn" : "en-EG");
type Num = Decimal | number | null | undefined;

/** Fixed decimals: totals in kg 1 dp, per-head figures 3 dp (grams), percentages 1 dp. */
export function qtyText(v: Num, f: Fmt, dp = 1) {
  if (v === null || v === undefined) return "—";
  const n = d(v).toDecimalPlaces(dp);
  return new Intl.NumberFormat(tag(f.locale), { minimumFractionDigits: dp, maximumFractionDigits: dp }).format(n.isZero() ? 0 : n.toNumber());
}
/** Money with the currency, for figures shown on their own. */
export const moneyText = (v: Num, f: Fmt, dp = 2) => (v === null || v === undefined ? "—" : f.showMoney ? formatMoney(d(v), f.locale, dp) : "•••");
/** Money as a plain number, for table columns whose header already says EGP. */
export const amountText = (v: Num, f: Fmt, dp = 2) => (v === null || v === undefined ? "—" : f.showMoney ? qtyText(v, f, dp) : "•••");
export const pctText = (v: Num, f: Fmt) => (v === null || v === undefined ? "—" : `${qtyText(v, f, 1)}%`);
const perHead = (v: Num, f: Fmt) => qtyText(v, f, 3);
const intText = (v: number, f: Fmt) => new Intl.NumberFormat(tag(f.locale)).format(v);
export const localName = (x: { name: string; nameAr: string | null }, f: Fmt) => (f.locale === "ar" && x.nameAr ? x.nameAr : x.name);

// Numbers keep dir="ltr" (minus signs, separators); in RTL their cell still aligns with the header (left).
const num = "text-end tabular-nums rtl:text-left";
const signed = (v: Decimal | null | undefined) => (v && v.isNeg() ? "text-destructive" : undefined);

export async function IngredientSummaryTable({ summary, ingredients, previous, f }: {
  summary: Summary; ingredients: Ingredient[]; previous?: FeedReport["previous"]; f: Fmt;
}) {
  const t = await getTranslations("reportFeed");
  const byId = new Map(summary.ingredients.map((i) => [i.ingredientId, i]));
  const rows = ingredients.filter((i) => byId.has(i.id) || previous?.byIngredient.has(i.id));
  const tot = summary.totals;
  const totVar = tot.totalKg.minus(tot.plannedKg);
  return (
    <Table>
      <THead>
        <tr>
          <TH>{t("ingredient")}</TH><TH className="text-end">{t("plannedKg")}</TH><TH className="text-end">{t("actualKg")}</TH>
          <TH className="text-end">{t("varianceKg")}</TH><TH className="text-end">{t("variancePct")}</TH><TH className="text-end">{t("kgPerHeadDay")}</TH>
          {f.showMoney && <><TH className="text-end">{t("avgCostPerKg")}</TH><TH className="text-end">{t("cost")}</TH><TH className="text-end">{t("sharePct")}</TH></>}
          {previous && <><TH className="text-end">{t("prevKg")}</TH><TH className="text-end">{t("changeKg")}</TH>
            {f.showMoney && <><TH className="text-end">{t("prevCost")}</TH><TH className="text-end">{t("changeCost")}</TH></>}</>}
        </tr>
      </THead>
      <TBody>
        {rows.map((ing) => {
          const i = byId.get(ing.id);
          const prev = previous?.byIngredient.get(ing.id);
          const changeKg = d(i?.actualKg).minus(d(prev?.kg));
          const changeCost = d(i?.cost).minus(d(prev?.cost));
          return (
            <tr key={ing.id}>
              <TD className="font-medium">{localName(ing, f)}</TD>
              <TD className={num} dir="ltr">{qtyText(i?.plannedKg ?? 0, f)}</TD>
              <TD className={num} dir="ltr">{qtyText(i?.actualKg ?? 0, f)}</TD>
              <TD className={cn(num, signed(i?.varianceKg))} dir="ltr">{qtyText(i?.varianceKg ?? 0, f)}</TD>
              <TD className={cn(num, signed(i?.variancePct))} dir="ltr">{pctText(i?.variancePct, f)}</TD>
              <TD className={num} dir="ltr">{perHead(i?.kgPerHeadDay, f)}</TD>
              {f.showMoney && <>
                <TD className={num} dir="ltr">{amountText(i?.avgCostPerKg, f, 2)}</TD>
                <TD className={num} dir="ltr">{amountText(i?.cost ?? 0, f)}</TD>
                <TD className={num} dir="ltr">{pctText(i?.sharePct, f)}</TD>
              </>}
              {previous && <>
                <TD className={num} dir="ltr">{qtyText(prev?.kg ?? 0, f)}</TD>
                <TD className={cn(num, signed(changeKg))} dir="ltr">{qtyText(changeKg, f)}</TD>
                {f.showMoney && <><TD className={num} dir="ltr">{amountText(prev?.cost ?? 0, f)}</TD><TD className={cn(num, signed(changeCost))} dir="ltr">{amountText(changeCost, f)}</TD></>}
              </>}
            </tr>
          );
        })}
        <tr className="bg-muted/40 font-semibold">
          <TD>{t("total")}</TD>
          <TD className={num} dir="ltr">{qtyText(tot.plannedKg, f)}</TD>
          <TD className={num} dir="ltr">{qtyText(tot.totalKg, f)}</TD>
          <TD className={cn(num, signed(totVar))} dir="ltr">{qtyText(totVar, f)}</TD>
          <TD className={num} dir="ltr">{pctText(tot.plannedKg.isZero() ? null : totVar.div(tot.plannedKg).times(100), f)}</TD>
          <TD className={num} dir="ltr">{perHead(tot.kgPerHeadDay, f)}</TD>
          {f.showMoney && <>
            <TD className={num} dir="ltr">{amountText(tot.totalKg.isZero() ? null : tot.totalCost.div(tot.totalKg), f, 2)}</TD>
            <TD className={num} dir="ltr">{amountText(tot.totalCost, f)}</TD>
            <TD className={num} dir="ltr">{tot.totalCost.isZero() ? "—" : "100%"}</TD>
          </>}
          {previous && <>
            <TD className={num} dir="ltr">{qtyText(previous.totalKg, f)}</TD>
            <TD className={cn(num, signed(tot.totalKg.minus(previous.totalKg)))} dir="ltr">{qtyText(tot.totalKg.minus(previous.totalKg), f)}</TD>
            {f.showMoney && <><TD className={num} dir="ltr">{amountText(previous.totalCost, f)}</TD>
              <TD className={cn(num, signed(tot.totalCost.minus(previous.totalCost)))} dir="ltr">{amountText(tot.totalCost.minus(previous.totalCost), f)}</TD></>}
          </>}
        </tr>
      </TBody>
    </Table>
  );
}

export async function SpeciesTotalsTable({ species, farm, f }: { species: SpeciesReport[]; farm: Summary; f: Fmt }) {
  const t = await getTranslations("reportFeed");
  const row = (label: string, s: Summary, bold = false) => (
    <tr className={bold ? "bg-muted/40 font-semibold" : undefined}>
      <TD className={bold ? undefined : "font-medium"}>{label}</TD>
      <TD className={num} dir="ltr">{intText(s.totals.headDays, f)}</TD>
      <TD className={num} dir="ltr">{qtyText(s.totals.totalKg, f)}</TD>
      <TD className={num} dir="ltr">{perHead(s.totals.kgPerHeadDay, f)}</TD>
      {f.showMoney && <><TD className={num} dir="ltr">{moneyText(s.totals.totalCost, f)}</TD><TD className={num} dir="ltr">{moneyText(s.totals.costPerHeadDay, f)}</TD></>}
    </tr>
  );
  return (
    <Table>
      <THead><tr>
        <TH>{t("species")}</TH><TH className="text-end">{t("headDays")}</TH><TH className="text-end">{t("totalKg")}</TH><TH className="text-end">{t("kgPerHeadDay")}</TH>
        {f.showMoney && <><TH className="text-end">{t("totalCost")}</TH><TH className="text-end">{t("costPerHeadDay")}</TH></>}
      </tr></THead>
      <TBody>
        {species.map((s) => <Fragment key={s.id}>{row(localName(s, f), s.summary)}</Fragment>)}
        {row(t("total"), farm, true)}
      </TBody>
    </Table>
  );
}


export async function PlanTable({ batch, ingredients, f }: { batch: BatchReport; ingredients: Ingredient[]; f: Fmt }) {
  const t = await getTranslations("reportFeed");
  if (!batch.phases.length) return <p className="px-4 pb-4 text-sm text-muted-foreground">{t("noPlan")}</p>;
  const ings = ingredients.filter((i) => batch.phases.some((p) => p.items.some((x) => x.ingredientId === i.id)));
  return (
    <Table>
      <THead><tr>
        <TH>{t("phase")}</TH><TH>{t("from")}</TH><TH>{t("to")}</TH><TH className="text-end">{t("feedingsPerDay")}</TH>
        {ings.map((i) => <TH key={i.id} className="text-end">{localName(i, f)} <span className="font-normal">({t("kgPerHeadDayShort")})</span></TH>)}
      </tr></THead>
      <TBody>
        {batch.phases.map((p) => (
          <tr key={p.id}>
            <TD><span className="font-medium">{p.name}</span> <span className="text-muted-foreground">· {p.planName}</span></TD>
            <TD className="tabular-nums rtl:text-right" dir="ltr">{formatDate(p.startDate)}</TD>
            <TD className="tabular-nums rtl:text-right" dir="ltr">{p.endDate ? formatDate(p.endDate) : t("openEnded")}</TD>
            <TD className={num}>{p.feedingsPerDay}</TD>
            {ings.map((i) => {
              const it = p.items.find((x) => x.ingredientId === i.id);
              return <TD key={i.id} className={num} dir="ltr">{it ? perHead(it.kgPerHeadPerDay, f) : "—"}</TD>;
            })}
          </tr>
        ))}
      </TBody>
    </Table>
  );
}

export async function DailyGrid({ batch, ingredients, f, showPlanned }: { batch: BatchReport; ingredients: Ingredient[]; f: Fmt; showPlanned: boolean }) {
  const t = await getTranslations("reportFeed");
  const ings = ingredients.filter((i) => batch.feed.ingredients.some((x) => x.ingredientId === i.id));
  const cols = ings.length + (f.showMoney ? 1 : 0);
  return (
    <Table className="text-xs print:text-[9px]">
      <THead><tr>
        <TH>{t("date")}</TH><TH className="text-end">{t("heads")}</TH>
        {ings.map((i) => <TH key={i.id} className="text-end">{localName(i, f)}</TH>)}
        {f.showMoney && <TH className="text-end">{t("dayCost")}</TH>}
      </tr></THead>
      <TBody>
        {batch.feed.days.map((day) => (
          <tr key={day.date.toISOString()} className={cn(day.deviates && "bg-warning/15")}>
            <TD className="whitespace-nowrap tabular-nums rtl:text-right" dir="ltr">{formatDate(day.date)}</TD>
            <TD className={num}>{day.heads}</TD>
            {day.recorded ? (
              <>
                {ings.map((i) => {
                  const v = day.ingredients.get(i.id);
                  if (!v) return <TD key={i.id} className={num}>—</TD>;
                  const differs = !v.plannedKg.equals(v.actualKg);
                  return (
                    <TD key={i.id} className={cn(num, differs && "font-semibold")} dir="ltr" title={t("plannedOf", { kg: qtyText(v.plannedKg, f) })}>
                      {qtyText(v.actualKg, f)}
                      {showPlanned && <span className="block text-[10px] font-normal text-muted-foreground">{qtyText(v.plannedKg, f)}</span>}
                    </TD>
                  );
                })}
                {f.showMoney && <TD className={num} dir="ltr">{amountText(day.cost, f)}</TD>}
              </>
            ) : (
              <TD colSpan={Math.max(cols, 1)} className="text-center italic text-muted-foreground">{t("notRecorded")}</TD>
            )}
          </tr>
        ))}
      </TBody>
    </Table>
  );
}

export async function BatchTotals({ batch, f }: { batch: BatchReport; f: Fmt }) {
  const t = await getTranslations("reportFeed");
  const tot = batch.feed.totals, e = batch.efficiency;
  const item = (label: string, value: string) => (
    <div className="flex flex-col gap-0.5"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="font-medium tabular-nums" dir="ltr" style={{ unicodeBidi: "plaintext" }}>{value}</dd></div>
  );
  return (
    <div className="flex flex-col gap-2 px-4 pb-4">
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4 lg:grid-cols-6">
        {item(t("headDays"), intText(tot.headDays, f))}
        {item(t("daysRecorded"), `${tot.daysRecorded} / ${tot.daysWithAnimals}`)}
        {item(t("totalKg"), qtyText(tot.totalKg, f))}
        {item(t("kgPerHeadDay"), perHead(tot.kgPerHeadDay, f))}
        {f.showMoney && item(t("totalCost"), moneyText(tot.totalCost, f))}
        {f.showMoney && item(t("costPerHeadDay"), moneyText(tot.costPerHeadDay, f))}
        {item(t("kgGained"), qtyText(e.kgGained, f))}
        {item(t("weighedHeads"), `${e.weighedHeads} / ${e.heads}`)}
        {f.showMoney && item(t("feedCostPerKgGained"), moneyText(e.feedCostPerKgGained, f))}
        {item(t("feedKgPerKgGained"), qtyText(e.feedKgPerKgGained, f, 2))}
      </dl>
      <p className="text-xs text-muted-foreground">{t("perHeadNote")} {t("gainNote")}</p>
    </div>
  );
}

export async function Reconciliation({ batch, f }: { batch: BatchReport; f: Fmt }) {
  const t = await getTranslations("reportFeed");
  const r = batch.reconciliation;
  const ok = r.difference.isZero();
  const line = (label: string, v: Decimal, bold = false) => (
    <tr className={bold ? "font-semibold" : undefined}><TD>{label}</TD><TD className={cn(num, signed(v))} dir="ltr">{amountText(v, f)}</TD></tr>
  );
  return (
    <div className="grid gap-4 p-4 pt-0 lg:grid-cols-2">
      <div className="flex flex-col gap-2">
        <Table>
          <THead><tr><TH>{t("line")}</TH><TH className="text-end">{t("amount")}</TH></tr></THead>
          <TBody>
            {line(t("opening"), r.opening)}
            {RECON_KINDS.map((k) => <Fragment key={k}>{line(t(k), r.lines[k])}</Fragment>)}
            {line(t("computedClosing"), r.computedClosing, true)}
            {line(t("ledgerClosing"), r.ledgerClosing)}
            {line(t("difference"), r.difference, true)}
          </TBody>
        </Table>
        <p className={cn("flex items-center gap-1.5 text-sm", ok ? "text-success" : "text-destructive")}>
          {ok ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}{ok ? t("balanced") : t("unbalanced")}
        </p>
        <p className="text-xs text-muted-foreground">{t("reconNote")}</p>
      </div>
      <div className="flex flex-col gap-2">
        <h4 className="text-sm font-medium">{t("movements")}</h4>
        {batch.movements.length ? (
          <Table className="text-xs">
            <THead><tr><TH>{t("date")}</TH><TH>{t("entry")}</TH><TH>{t("description")}</TH><TH className="text-end">{t("amount")}</TH></tr></THead>
            <TBody>
              {batch.movements.map((m) => (
                <tr key={`${m.number}-${m.kind}`}>
                  <TD className="tabular-nums rtl:text-right" dir="ltr">{formatDate(m.date)}</TD>
                  <TD dir="ltr" className="text-start rtl:text-right">{m.number}</TD>
                  <TD><Badge className="me-1">{t(m.kind)}</Badge>{m.description}</TD>
                  <TD className={cn(num, signed(m.amount))} dir="ltr">{amountText(m.amount, f)}</TD>
                </tr>
              ))}
            </TBody>
          </Table>
        ) : <p className="text-sm text-muted-foreground">{t("noMovements")}</p>}
      </div>
    </div>
  );
}

/** Spec 4.3 C1–C5 for one batch. */
export async function BatchFeedSection({ batch, report, f, showPlanned, speciesName, pageBreak = false }: {
  batch: BatchReport; report: FeedReport; f: Fmt; showPlanned: boolean; speciesName?: string;
  /** Start the batch on a new printed page (not for the first batch under its heading). */
  pageBreak?: boolean;
}) {
  const t = await getTranslations("reportFeed");
  return (
    <Card className={cn("print:mt-3 print:border-0", pageBreak && "print:break-before-page")} id={`batch-${batch.code}`}>
      <CardHeader className="flex-row flex-wrap items-center gap-2">
        <CardTitle className="text-base" dir="ltr">{batch.code}</CardTitle>
        <span className="text-sm text-muted-foreground">{batch.name}{speciesName ? ` · ${speciesName}` : ""}</span>
        <Badge variant={batch.status === "ACTIVE" ? "actual" : "muted"}>{t(`batchStatus_${batch.status}`)}</Badge>
      </CardHeader>
      <section className="flex flex-col gap-1 break-inside-avoid">
        <h4 className="px-4 pt-2 text-sm font-medium">{t("planInForce")}</h4>
        <PlanTable batch={batch} ingredients={report.ingredients} f={f} />
      </section>
      <section className="flex flex-col gap-1 break-inside-avoid">
        <h4 className="px-4 pt-4 text-sm font-medium">{t("ingredientSummary")}</h4>
        <IngredientSummaryTable summary={batch.feed} ingredients={report.ingredients} f={f} />
      </section>
      <section className="flex flex-col gap-1">
        <h4 className="px-4 pt-4 text-sm font-medium">{t("dailyGrid")}</h4>
        <BatchDailyChart batch={batch} />
        <p className="px-4 text-xs text-muted-foreground print:hidden">{t("dailyHint")}</p>
        <DailyGrid batch={batch} ingredients={report.ingredients} f={f} showPlanned={showPlanned} />
      </section>
      <section className="flex flex-col gap-1 break-inside-avoid">
        <h4 className="px-4 pt-4 text-sm font-medium">{t("periodTotals")}</h4>
        <BatchTotals batch={batch} f={f} />
      </section>
      {f.showMoney && (
        <section className="flex flex-col gap-1 break-inside-avoid">
          <h4 className="px-4 pt-2 text-sm font-medium">{t("reconciliation")}</h4>
          <Reconciliation batch={batch} f={f} />
        </section>
      )}
    </Card>
  );
}


/** Kg per head per day against the plan, above the day-by-day table. */
async function BatchDailyChart({ batch }: { batch: BatchReport }) {
  const t = await getTranslations("reportFeed");
  const data = dailyPerHead(batch.feed.days);
  if (!data.some((p) => p.kg !== null)) return null;
  return (
    <div className="flex flex-col gap-1 px-4 pb-2 break-inside-avoid">
      <p className="text-xs text-muted-foreground">
        {t("chartDaily")}
        <span className="ms-3 inline-flex items-center gap-1"><span className="inline-block h-0.5 w-4 bg-chart-1" />{t("chartFed")}</span>
        <span className="ms-3 inline-flex items-center gap-1"><span className="inline-block w-4 border-t border-dashed border-muted-foreground" />{t("chartPlanned")}</span>
        {data.some((p) => p.kg === null) && <span className="ms-3">· {t("chartGap")}</span>}
      </p>
      <DailyFeedChart data={data} labels={{ actual: t("chartFed"), planned: t("chartPlanned"), unit: t("unitKgHead") }} />
    </div>
  );
}

/** Two ranked bar charts for the summary: feed by ingredient, and feed per head per day by batch. */
export async function SummaryCharts({ report, f }: { report: FeedReport; f: Fmt }) {
  const t = await getTranslations("reportFeed");
  const measure = f.showMoney ? "cost" : "kg";
  const names = new Map(report.ingredients.map((i) => [i.id, localName(i, f)]));
  const batches = report.species.flatMap((s) => s.batches);
  const codes = new Map(batches.map((b) => [b.id, b.code]));
  const ing = ingredientBars(report.farm.ingredients, measure).map((b) => ({ name: names.get(b.id) ?? "", value: b.value }));
  const per = batchBars(batches.map((b) => ({ id: b.id, totals: b.feed.totals })), measure).map((b) => ({ name: codes.get(b.id) ?? "", value: b.value }));
  if (!ing.length && !per.length) return null;
  const by = t(measure === "cost" ? "chartByCost" : "chartByKg");
  return (
    <div className="grid gap-6 px-4 pb-4 md:grid-cols-2 print:grid-cols-2 break-inside-avoid">
      {ing.length > 0 && (
        <section className="flex flex-col gap-1">
          <h4 className="text-sm font-medium">{t("chartIngredients")} <span className="font-normal text-muted-foreground">({t(measure === "cost" ? "unitEgp" : "unitKg")})</span></h4>
          <RankedBarChart data={ing} label={by} unit={t(measure === "cost" ? "unitEgp" : "unitKg")} dp={0} />
        </section>
      )}
      {per.length > 0 && (
        <section className="flex flex-col gap-1">
          <h4 className="text-sm font-medium">{t("chartBatches")} <span className="font-normal text-muted-foreground">({t(measure === "cost" ? "unitEgpHead" : "unitKgHead")})</span></h4>
          <RankedBarChart data={per} label={by} unit={t(measure === "cost" ? "unitEgpHead" : "unitKgHead")} dp={2} />
        </section>
      )}
    </div>
  );
}
