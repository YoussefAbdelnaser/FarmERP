import "server-only";
import type { Tx } from "@/core/db";
import { prisma } from "@/core/db";
import { d, sum, type Decimal } from "@/core/money";
import {
  aggregateBatchFeed, feedEfficiency, reconcile, rollUp,
  type BatchFeedResult, type FeedEfficiency, type FeedTotals, type IngredientSummary, type Reconciliation, type ReconKind,
} from "@/core/calc/feed-report";
import { addDays, eachDay, previousPeriod, type ReportPeriod } from "@/core/calc/report-period";

type Client = Tx | typeof prisma;

/**
 * Report 1: feed by batch and species, day by day (docs/specs/reports-analytics.md, section 4).
 * Feed figures come from feeding runs only (the owner records all feed through Daily feeding);
 * the batch reconciliation ties them to the ledger. Ledger figures are VERIFIED entries only.
 */

export interface FeedReportFilters {
  period: ReportPeriod;
  speciesId?: string | null;
  groupId?: string | null;
  compare?: boolean;
}

export interface Ingredient { id: string; name: string; nameAr: string | null }

export interface PhaseRow {
  id: string; planName: string; name: string; startDate: Date; endDate: Date | null; feedingsPerDay: number;
  items: { ingredientId: string; kgPerHeadPerDay: Decimal }[];
}

export interface Movement {
  date: Date; number: string; description: string; sourceType: string; kind: ReconKind; amount: Decimal;
}

export interface BatchReport {
  id: string; code: string; name: string; status: string;
  feed: BatchFeedResult;
  phases: PhaseRow[];
  efficiency: FeedEfficiency;
  reconciliation: Reconciliation;
  /** Ledger movements on the batch cost other than daily feeding, one per entry. */
  movements: Movement[];
}

export interface Summary { ingredients: IngredientSummary[]; totals: FeedTotals }

export interface SpeciesReport {
  id: string; key: string; name: string; nameAr: string | null;
  summary: Summary;
  batches: BatchReport[];
}

export interface FeedReport {
  period: ReportPeriod;
  /** Ingredients that appear anywhere in the report, by English name. */
  ingredients: Ingredient[];
  farm: Summary;
  species: SpeciesReport[];
  previous: { from: Date; to: Date; byIngredient: Map<string, { kg: Decimal; cost: Decimal }>; totalKg: Decimal; totalCost: Decimal } | null;
  /** Livestock-cost entries in the period still awaiting verification (left out of the figures). */
  unverifiedEntries: number;
}

const KIND_BY_SOURCE: Record<string, ReconKind> = {
  PURCHASE: "purchases", FEEDING_RUN: "feed", SALE: "released", ANIMAL_DEATH: "released",
};

export async function buildFeedReport(db: Client, f: FeedReportFilters): Promise<FeedReport> {
  const { period } = f;
  const from = period.from, through = period.through;
  const empty = rollUp([]);
  if (through < from) {
    return { period, ingredients: [], farm: empty, species: [], previous: null, unverifiedEntries: 0 };
  }
  const groupWhere = {
    deletedAt: null,
    ...(f.speciesId ? { speciesId: f.speciesId } : {}),
    ...(f.groupId ? { id: f.groupId } : {}),
  };
  // Batches with animals or feeding in the period (ended or sold-out batches appear for the days they had animals).
  const groups = await db.animalGroup.findMany({
    where: {
      ...groupWhere,
      OR: [
        { memberships: { some: { fromDate: { lte: through }, OR: [{ toDate: null }, { toDate: { gt: from } }] } } },
        { feedingRuns: { some: { feedDate: { gte: from, lte: through } } } },
      ],
    },
    include: { species: true, costCenter: { select: { id: true } } },
    orderBy: { code: "asc" },
  });
  const groupIds = groups.map((g) => g.id);
  const ccIds = groups.map((g) => g.costCenter?.id).filter((x): x is string => !!x);

  const [memberships, runLines, phases, ledger, unverifiedEntries, previous] = await Promise.all([
    db.animalGroupMembership.findMany({
      where: { groupId: { in: groupIds }, fromDate: { lte: through }, OR: [{ toDate: null }, { toDate: { gt: from } }] },
      select: { animalId: true, groupId: true, fromDate: true, toDate: true },
    }),
    db.feedingRunLine.findMany({
      where: { run: { groupId: { in: groupIds }, feedDate: { gte: from, lte: through } } },
      include: { run: { select: { groupId: true, feedDate: true, headCount: true, phaseId: true } }, ingredient: { include: { item: { select: { name: true, nameAr: true } } } } },
    }),
    db.feedingPlanPhase.findMany({
      where: {
        plan: { groupId: { in: groupIds } },
        startDate: { lte: period.to }, OR: [{ endDate: null }, { endDate: { gte: from } }],
      },
      include: { plan: { select: { groupId: true, name: true, isActive: true } }, items: { include: { ingredient: { include: { item: { select: { name: true, nameAr: true } } } } } }, runs: { where: { feedDate: { gte: from, lte: through } }, select: { id: true }, take: 1 } },
      orderBy: { startDate: "asc" },
    }),
    ccIds.length
      ? db.journalLine.findMany({
        where: { costCenterId: { in: ccIds }, account: { systemKey: "LIVESTOCK" }, entry: { verification: "VERIFIED", entryDate: { lte: through } } },
        select: { costCenterId: true, debit: true, credit: true, entry: { select: { id: true, number: true, entryDate: true, description: true, sourceType: true } } },
      })
      : Promise.resolve([]),
    ccIds.length
      ? db.journalEntry.count({
        where: { verification: "UNVERIFIED", entryDate: { gte: from, lte: through }, lines: { some: { costCenterId: { in: ccIds }, account: { systemKey: "LIVESTOCK" } } } },
      })
      : Promise.resolve(0),
    f.compare ? previousFeed(db, f) : Promise.resolve(null),
  ]);

  // Weigh-ins of the animals in these batches, from the period start to the day after it ends (the 1st weigh-in).
  const animalIds = [...new Set(memberships.map((m) => m.animalId))];
  const weights = animalIds.length
    ? await db.animalWeight.findMany({
      where: { animalId: { in: animalIds }, weighDate: { gte: from, lte: addDays(through, 1) } },
      select: { animalId: true, weighDate: true, weightKg: true }, orderBy: { weighDate: "asc" },
    })
    : [];

  const ingredients = new Map<string, Ingredient>();
  const noteIngredient = (id: string, item: { name: string; nameAr: string | null }) => {
    if (!ingredients.has(id)) ingredients.set(id, { id, name: item.name, nameAr: item.nameAr });
  };
  for (const l of runLines) noteIngredient(l.ingredientId, l.ingredient.item);

  const calendar = eachDay(from, through);
  const batches = new Map<string, BatchReport>();
  for (const g of groups) {
    const ms = memberships.filter((m) => m.groupId === g.id);
    const days = calendar.map((date) => ({
      date,
      heads: ms.filter((m) => m.fromDate <= date && (!m.toDate || m.toDate > date)).length,
    }));
    const lines = runLines.filter((l) => l.run.groupId === g.id).map((l) => ({
      date: l.run.feedDate, headCount: l.run.headCount, ingredientId: l.ingredientId,
      plannedKg: l.plannedQty, actualKg: l.actualQty, cost: l.totalCost,
    }));
    const feed = aggregateBatchFeed({ days, lines });

    // Plan in force: phases of the active plan overlapping the period, plus any phase a run in the period used.
    const groupPhases: PhaseRow[] = phases
      .filter((p) => p.plan.groupId === g.id && (p.plan.isActive || p.runs.length > 0))
      .map((p) => {
        for (const it of p.items) noteIngredient(it.ingredientId, it.ingredient.item);
        return {
          id: p.id, planName: p.plan.name, name: p.name, startDate: p.startDate, endDate: p.endDate, feedingsPerDay: p.feedingsPerDay,
          items: p.items.map((it) => ({ ingredientId: it.ingredientId, kgPerHeadPerDay: d(it.qtyPerHeadPerDay) })),
        };
      });

    // Gain per animal while in this batch during the period.
    const end = addDays(through, 1);
    const gains = ms.map((m) => {
      const start = m.fromDate > from ? m.fromDate : from;
      const stop = m.toDate && m.toDate < end ? m.toDate : end;
      const w = weights.filter((x) => x.animalId === m.animalId && x.weighDate >= start && x.weighDate <= stop);
      const first = w.at(0), last = w.at(-1);
      return first && last && last.weighDate > first.weighDate ? { startKg: first.weightKg, endKg: last.weightKg } : { startKg: null, endKg: null };
    });

    // Batch cost roll-forward from the ledger; feed from the feeding runs themselves.
    const cc = g.costCenter?.id;
    const own = ledger.filter((l) => l.costCenterId === cc);
    const net = (l: (typeof own)[number]) => d(l.debit).minus(d(l.credit));
    const opening = sum(own.filter((l) => l.entry.entryDate < from).map(net));
    const ledgerClosing = sum(own.map(net));
    const byEntry = new Map<string, Movement>();
    for (const l of own) {
      if (l.entry.entryDate < from || l.entry.sourceType === "FEEDING_RUN") continue;
      const amount = net(l);
      let kind: ReconKind = KIND_BY_SOURCE[l.entry.sourceType] ?? "other";
      if (l.entry.sourceType === "ANIMAL_TRANSFER") kind = amount.isNeg() ? "transfersOut" : "transfersIn";
      const key = `${l.entry.id}:${kind}`;
      const cur = byEntry.get(key);
      if (cur) cur.amount = cur.amount.plus(amount);
      else byEntry.set(key, { date: l.entry.entryDate, number: l.entry.number, description: l.entry.description, sourceType: l.entry.sourceType, kind, amount });
    }
    const movements = [...byEntry.values()].sort((a, b) => a.date.getTime() - b.date.getTime() || a.number.localeCompare(b.number));
    const totalOf = (k: ReconKind) => sum(movements.filter((m) => m.kind === k).map((m) => m.amount));
    const reconciliation = reconcile(opening, {
      purchases: totalOf("purchases"), feed: feed.totals.totalCost, other: totalOf("other"),
      transfersIn: totalOf("transfersIn"), transfersOut: totalOf("transfersOut"), released: totalOf("released"),
    }, ledgerClosing);

    batches.set(g.id, {
      id: g.id, code: g.code, name: g.name, status: g.status, feed, phases: groupPhases,
      efficiency: feedEfficiency(gains, feed.totals), reconciliation, movements,
    });
  }

  const speciesMap = new Map<string, SpeciesReport>();
  for (const g of groups) {
    const s = speciesMap.get(g.speciesId) ?? { id: g.speciesId, key: g.species.key, name: g.species.name, nameAr: g.species.nameAr, summary: empty, batches: [] };
    s.batches.push(batches.get(g.id)!);
    speciesMap.set(g.speciesId, s);
  }
  const species = [...speciesMap.values()].sort((a, b) => a.name.localeCompare(b.name));
  for (const s of species) s.summary = rollUp(s.batches.map((b) => b.feed));
  const farm = rollUp(species.map((s) => s.summary));

  if (previous) for (const [id, v] of previous.names) noteIngredient(id, v);
  return {
    period,
    ingredients: [...ingredients.values()].sort((a, b) => a.name.localeCompare(b.name)),
    farm,
    species,
    previous: previous ? { from: previous.from, to: previous.to, byIngredient: previous.byIngredient, totalKg: previous.totalKg, totalCost: previous.totalCost } : null,
    unverifiedEntries,
  };
}

/** Feed per ingredient in the comparison period, for the same species/batch filter. */
async function previousFeed(db: Client, f: FeedReportFilters) {
  const { from, to } = previousPeriod(f.period);
  const rows = await db.feedingRunLine.findMany({
    where: {
      run: {
        feedDate: { gte: from, lte: to },
        group: { deletedAt: null, ...(f.speciesId ? { speciesId: f.speciesId } : {}), ...(f.groupId ? { id: f.groupId } : {}) },
      },
    },
    select: { ingredientId: true, actualQty: true, totalCost: true, ingredient: { select: { item: { select: { name: true, nameAr: true } } } } },
  });
  const byIngredient = new Map<string, { kg: Decimal; cost: Decimal }>();
  const names = new Map<string, { name: string; nameAr: string | null }>();
  for (const r of rows) {
    const cur = byIngredient.get(r.ingredientId) ?? { kg: d(0), cost: d(0) };
    byIngredient.set(r.ingredientId, { kg: cur.kg.plus(d(r.actualQty)), cost: cur.cost.plus(d(r.totalCost)) });
    names.set(r.ingredientId, r.ingredient.item);
  }
  const vals = [...byIngredient.values()];
  return { from, to, byIngredient, names, totalKg: sum(vals.map((v) => v.kg)), totalCost: sum(vals.map((v) => v.cost)) };
}

/** Options for the report filters: species and batches that exist (deleted ones left out). */
export async function feedReportOptions(db: Client = prisma) {
  const [species, groups] = await Promise.all([
    db.species.findMany({ where: { deletedAt: null, groups: { some: { deletedAt: null } } }, orderBy: { name: "asc" } }),
    db.animalGroup.findMany({ where: { deletedAt: null }, select: { id: true, code: true, name: true, speciesId: true }, orderBy: { code: "asc" } }),
  ]);
  return { species, groups };
}
