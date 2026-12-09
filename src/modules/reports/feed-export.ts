import { d } from "@/core/money";
import { formatDate } from "@/core/dates";
import { RECON_KINDS } from "@/core/calc/feed-report";
import type { BatchReport, FeedReport, Ingredient, Summary } from "./feed";
import { toWorkbook, type CellValue, type Column, type SheetModel, type Table } from "./export";

/**
 * Tables of the feed report, shared by the Excel export (spec 4.3 D) and the CSV export:
 * "Summary" (farm + species subtotals), one sheet per batch (plan, ingredients, daily grid, totals,
 * reconciliation) and "Daily" in long format (date, species, batch, ingredient, planned, actual, cost).
 */

export type Translate = (key: string, values?: Record<string, string | number>) => string;

export interface FeedExportOptions {
  locale: string;
  showMoney: boolean;
  farmName: string;
  filtersLabel: string;
  /** Translations of the "reportFeed" namespace. */
  t: Translate;
  generatedAt?: Date;
}

const localName = (x: { name: string; nameAr: string | null }, locale: string) => (locale === "ar" && x.nameAr ? x.nameAr : x.name);

function ingredientTable(key: string, title: string, s: Summary, ings: Ingredient[], o: FeedExportOptions, previous?: FeedReport["previous"]): Table {
  const { t } = o;
  const columns: Column[] = [
    { key: "ingredient", label: t("ingredient"), kind: "text", width: 24 },
    { key: "plannedKg", label: t("plannedKg"), kind: "kg" },
    { key: "actualKg", label: t("actualKg"), kind: "kg" },
    { key: "varianceKg", label: t("varianceKg"), kind: "kg" },
    { key: "variancePct", label: t("variancePct"), kind: "pct" },
    { key: "kgPerHeadDay", label: t("kgPerHeadDay"), kind: "kg" },
    { key: "avgCostPerKg", label: t("avgCostPerKg"), kind: "cost" },
    { key: "cost", label: t("cost"), kind: "money" },
    { key: "sharePct", label: t("sharePct"), kind: "pct", money: true },
  ];
  if (previous) {
    columns.push(
      { key: "prevKg", label: t("prevKg"), kind: "kg" }, { key: "changeKg", label: t("changeKg"), kind: "kg" },
      { key: "prevCost", label: t("prevCost"), kind: "money" }, { key: "changeCost", label: t("changeCost"), kind: "money" },
    );
  }
  const byId = new Map(s.ingredients.map((i) => [i.ingredientId, i]));
  const ids = ings.map((i) => i.id).filter((id) => byId.has(id) || previous?.byIngredient.has(id));
  const rows: Record<string, CellValue>[] = ids.map((id) => {
    const i = byId.get(id);
    const prev = previous?.byIngredient.get(id);
    const row: Record<string, CellValue> = {
      ingredient: localName(ings.find((x) => x.id === id)!, o.locale),
      plannedKg: i?.plannedKg ?? 0, actualKg: i?.actualKg ?? 0, varianceKg: i?.varianceKg ?? 0, variancePct: i?.variancePct,
      kgPerHeadDay: i?.kgPerHeadDay, avgCostPerKg: i?.avgCostPerKg, cost: i?.cost ?? 0, sharePct: i?.sharePct,
    };
    if (previous) {
      row.prevKg = prev?.kg ?? 0; row.changeKg = d(i?.actualKg).minus(d(prev?.kg));
      row.prevCost = prev?.cost ?? 0; row.changeCost = d(i?.cost).minus(d(prev?.cost));
    }
    return row;
  });
  const tot = s.totals;
  const total: Record<string, CellValue> = {
    ingredient: t("total"), plannedKg: tot.plannedKg, actualKg: tot.totalKg, varianceKg: tot.totalKg.minus(tot.plannedKg),
    variancePct: tot.plannedKg.isZero() ? null : tot.totalKg.minus(tot.plannedKg).div(tot.plannedKg).times(100),
    kgPerHeadDay: tot.kgPerHeadDay, avgCostPerKg: tot.totalKg.isZero() ? null : tot.totalCost.div(tot.totalKg),
    cost: tot.totalCost, sharePct: tot.totalCost.isZero() ? null : 100,
  };
  if (previous) {
    total.prevKg = previous.totalKg; total.changeKg = tot.totalKg.minus(previous.totalKg);
    total.prevCost = previous.totalCost; total.changeCost = tot.totalCost.minus(previous.totalCost);
  }
  rows.push(total);
  return { key, title, columns, rows, boldRows: [rows.length - 1] };
}

export function batchTables(b: BatchReport, r: FeedReport, o: FeedExportOptions): Table[] {
  const { t } = o;
  const ings = r.ingredients.filter((i) => b.feed.ingredients.some((x) => x.ingredientId === i.id) || b.phases.some((p) => p.items.some((x) => x.ingredientId === i.id)));
  const prefix = `batch-${b.code}`;

  const plan: Table = {
    key: `${prefix}-plan`, title: t("planInForce"),
    columns: [
      { key: "phase", label: t("phase"), kind: "text", width: 20 }, { key: "from", label: t("from"), kind: "date", width: 12 },
      { key: "to", label: t("to"), kind: "date", width: 12 }, { key: "feedings", label: t("feedingsPerDay"), kind: "int" },
      ...ings.map((i): Column => ({ key: i.id, label: `${localName(i, o.locale)} (${t("kgPerHeadDayShort")})`, kind: "kg" })),
    ],
    rows: b.phases.map((p) => ({
      phase: `${p.planName} · ${p.name}`, from: p.startDate, to: p.endDate ?? t("openEnded"), feedings: p.feedingsPerDay,
      ...Object.fromEntries(p.items.map((it) => [it.ingredientId, it.kgPerHeadPerDay])),
    })),
  };

  const ingredients = ingredientTable(`${prefix}-ingredients`, t("ingredientSummary"), b.feed, ings, o);

  const daily: Table = {
    key: `${prefix}-daily`, title: t("dailyGrid"),
    columns: [
      { key: "date", label: t("date"), kind: "date", width: 12 }, { key: "heads", label: t("heads"), kind: "int" },
      ...ings.flatMap((i): Column[] => [
        { key: `p:${i.id}`, label: `${localName(i, o.locale)} · ${t("plannedKg")}`, kind: "kg" },
        { key: `a:${i.id}`, label: `${localName(i, o.locale)} · ${t("actualKg")}`, kind: "kg" },
      ]),
      { key: "cost", label: t("dayCost"), kind: "money" }, { key: "status", label: t("status"), kind: "text", width: 16 },
    ],
    rows: b.feed.days.map((dd) => ({
      date: dd.date, heads: dd.heads,
      ...Object.fromEntries([...dd.ingredients].flatMap(([id, v]) => [[`p:${id}`, v.plannedKg], [`a:${id}`, v.actualKg]])),
      cost: dd.recorded ? dd.cost : null,
      status: !dd.recorded ? t("notRecorded") : dd.deviates ? t("deviation") : "",
    })),
  };

  const tot = b.feed.totals, e = b.efficiency;
  const totals: Table = {
    key: `${prefix}-totals`, title: t("periodTotals"),
    columns: [
      { key: "headDays", label: t("headDays"), kind: "int" },
      { key: "daysRecorded", label: t("daysRecorded"), kind: "text" },
      { key: "totalKg", label: t("totalKg"), kind: "kg" },
      { key: "totalCost", label: t("totalCost"), kind: "money" },
      { key: "kgPerHeadDay", label: t("kgPerHeadDay"), kind: "kg" },
      { key: "costPerHeadDay", label: t("costPerHeadDay"), kind: "money" },
      { key: "kgGained", label: t("kgGained"), kind: "kg" },
      { key: "weighed", label: t("weighedHeads"), kind: "text" },
      { key: "feedCostPerKgGained", label: t("feedCostPerKgGained"), kind: "money" },
      { key: "feedKgPerKgGained", label: t("feedKgPerKgGained"), kind: "ratio" },
    ],
    rows: [{
      headDays: tot.headDays, daysRecorded: `${tot.daysRecorded} / ${tot.daysWithAnimals}`, totalKg: tot.totalKg, totalCost: tot.totalCost,
      kgPerHeadDay: tot.kgPerHeadDay, costPerHeadDay: tot.costPerHeadDay, kgGained: e.kgGained,
      weighed: `${e.weighedHeads} / ${e.heads}`, feedCostPerKgGained: e.feedCostPerKgGained, feedKgPerKgGained: e.feedKgPerKgGained,
    }],
  };

  const rc = b.reconciliation;
  const recon: Table = {
    key: `${prefix}-reconciliation`, title: t("reconciliation"),
    columns: [{ key: "line", label: t("line"), kind: "text", width: 36 }, { key: "amount", label: t("amount"), kind: "money" }],
    rows: [
      { line: t("opening"), amount: rc.opening },
      ...RECON_KINDS.map((k) => ({ line: t(k), amount: rc.lines[k] })),
      { line: t("computedClosing"), amount: rc.computedClosing },
      { line: t("ledgerClosing"), amount: rc.ledgerClosing },
      { line: t("difference"), amount: rc.difference },
    ],
    boldRows: [RECON_KINDS.length + 1, RECON_KINDS.length + 2],
  };

  const movements: Table = {
    key: `${prefix}-movements`, title: t("movements"),
    columns: [
      { key: "date", label: t("date"), kind: "date", width: 12 }, { key: "entry", label: t("entry"), kind: "text", width: 16 },
      { key: "kind", label: t("type"), kind: "text", width: 18 }, { key: "description", label: t("description"), kind: "text", width: 40 },
      { key: "amount", label: t("amount"), kind: "money" },
    ],
    rows: b.movements.map((m) => ({ date: m.date, entry: m.number, kind: t(m.kind), description: m.description, amount: m.amount })),
  };
  return [plan, ingredients, daily, totals, ...(o.showMoney ? [recon, movements] : [])];
}

export function feedReportSheets(r: FeedReport, o: FeedExportOptions): SheetModel[] {
  const { t } = o;
  const summary: SheetModel = {
    name: t("sheetSummary"),
    tables: [
      ingredientTable("summary", t("farmSummary"), r.farm, r.ingredients, o, r.previous),
      ...r.species.map((s) => ingredientTable(`species-${s.key}`, `${t("speciesSubtotal")}: ${localName(s, o.locale)}`, s.summary, r.ingredients, o)),
    ],
  };
  const batches = r.species.flatMap((s) => s.batches.map((b): SheetModel => ({ name: b.code, tables: batchTables(b, r, o) })));
  const ingName = new Map(r.ingredients.map((i) => [i.id, localName(i, o.locale)]));
  const daily: SheetModel = {
    name: t("sheetDaily"),
    tables: [{
      key: "daily",
      columns: [
        { key: "date", label: t("date"), kind: "date", width: 12 }, { key: "species", label: t("species"), kind: "text", width: 14 },
        { key: "batch", label: t("batch"), kind: "text", width: 12 }, { key: "ingredient", label: t("ingredient"), kind: "text", width: 24 },
        { key: "heads", label: t("heads"), kind: "int" },
        { key: "plannedKg", label: t("plannedKg"), kind: "kg" }, { key: "actualKg", label: t("actualKg"), kind: "kg" },
        { key: "cost", label: t("cost"), kind: "money" },
      ],
      rows: r.species.flatMap((s) => s.batches.flatMap((b) => b.feed.days.flatMap((dd) => [...dd.ingredients].map(([id, v]) => ({
        date: dd.date, species: localName(s, o.locale), batch: b.code, ingredient: ingName.get(id) ?? id, heads: dd.heads,
        plannedKg: v.plannedKg, actualKg: v.actualKg, cost: v.cost,
      }))))),
    }],
  };
  return [summary, ...batches, daily];
}

/** All tables of the report by key (for CSV). */
export function feedReportTables(r: FeedReport, o: FeedExportOptions): Table[] {
  return feedReportSheets(r, o).flatMap((s) => s.tables);
}

export function feedReportWorkbook(r: FeedReport, o: FeedExportOptions) {
  return toWorkbook(feedReportSheets(r, o), {
    farmName: o.farmName, reportName: o.t("title"), filters: o.filtersLabel,
    generatedLabel: o.t("generated"), generatedAt: o.generatedAt ?? new Date(),
  }, { showMoney: o.showMoney, rtl: o.locale === "ar" });
}

export const periodLabel = (r: FeedReport) => `${formatDate(r.period.from)} – ${formatDate(r.period.to)}`;
