import { d, div, sum, type Decimal, type DecimalInput } from "../money";
import { isoDate } from "../dates";

/**
 * Feed report aggregation (pure, unit-tested). Quantities are kg, costs EGP, all exact decimals.
 *
 * - A day with no feeding run is "not recorded", which is different from a day fed 0 kg.
 * - Several sessions on the same day are summed.
 * - Head-days count every day the batch had animals: the run's head count on recorded days, the
 *   membership count on other days. Per-head-per-day figures divide by head-days on RECORDED days only,
 *   so a missing record is never read as "ate nothing".
 * - Planned kg is what each feeding run stored as planned (unrecorded days have no plan figure), so the
 *   variance shows how feeding differed from plan, not how many days are missing.
 */

export interface FeedLineInput {
  date: Date;
  /** Heads fed in that run (stored on the run). */
  headCount: number;
  ingredientId: string;
  plannedKg: DecimalInput;
  actualKg: DecimalInput;
  cost: DecimalInput | null;
}

export interface BatchFeedInput {
  /** Every day of the period up to today, with the animals in the batch that day (from memberships). */
  days: { date: Date; heads: number }[];
  /** Feeding run lines of the batch in the period. */
  lines: FeedLineInput[];
}

export interface IngredientDay { plannedKg: Decimal; actualKg: Decimal; cost: Decimal }

export interface DayRow {
  date: Date;
  heads: number;
  recorded: boolean;
  /** Ingredient id -> quantities that day (sessions summed). Empty when not recorded. */
  ingredients: Map<string, IngredientDay>;
  cost: Decimal;
  /** Any ingredient fed differently from plan. */
  deviates: boolean;
}

export interface IngredientSummary {
  ingredientId: string;
  plannedKg: Decimal;
  actualKg: Decimal;
  varianceKg: Decimal;
  /** Variance ÷ planned × 100; null when nothing was planned. */
  variancePct: Decimal | null;
  kgPerHeadDay: Decimal | null;
  avgCostPerKg: Decimal | null;
  cost: Decimal;
  /** Share of the total feed cost, %. */
  sharePct: Decimal | null;
}

export interface FeedTotals {
  headDays: number;
  /** Head-days on days with a feeding record. */
  recordedHeadDays: number;
  /** Days with a feeding record. */
  daysRecorded: number;
  /** Days the batch had animals (or was fed). */
  daysWithAnimals: number;
  plannedKg: Decimal;
  totalKg: Decimal;
  totalCost: Decimal;
  kgPerHeadDay: Decimal | null;
  costPerHeadDay: Decimal | null;
}

export interface BatchFeedResult {
  days: DayRow[];
  ingredients: IngredientSummary[];
  totals: FeedTotals;
}

const pct = (a: Decimal, b: Decimal) => (b.isZero() ? null : a.div(b).times(100));

/** Ingredient summaries + totals from per-ingredient sums (shared by batches, species and the farm). */
export function summarise(
  sums: Map<string, IngredientDay>,
  counts: { headDays: number; recordedHeadDays: number; daysRecorded: number; daysWithAnimals: number },
): { ingredients: IngredientSummary[]; totals: FeedTotals } {
  const totalCost = sum([...sums.values()].map((s) => s.cost));
  const totalKg = sum([...sums.values()].map((s) => s.actualKg));
  const plannedKg = sum([...sums.values()].map((s) => s.plannedKg));
  const ingredients = [...sums.entries()].map(([ingredientId, s]) => {
    const varianceKg = s.actualKg.minus(s.plannedKg);
    return {
      ingredientId,
      plannedKg: s.plannedKg,
      actualKg: s.actualKg,
      varianceKg,
      variancePct: pct(varianceKg, s.plannedKg),
      kgPerHeadDay: div(s.actualKg, counts.recordedHeadDays),
      avgCostPerKg: div(s.cost, s.actualKg),
      cost: s.cost,
      sharePct: pct(s.cost, totalCost),
    };
  });
  return {
    ingredients,
    totals: {
      ...counts,
      plannedKg,
      totalKg,
      totalCost,
      kgPerHeadDay: div(totalKg, counts.recordedHeadDays),
      costPerHeadDay: div(totalCost, counts.recordedHeadDays),
    },
  };
}

export function aggregateBatchFeed(input: BatchFeedInput): BatchFeedResult {
  const byDay = new Map<string, { heads: number; ingredients: Map<string, IngredientDay> }>();
  for (const l of input.lines) {
    const key = isoDate(l.date);
    const day = byDay.get(key) ?? { heads: 0, ingredients: new Map<string, IngredientDay>() };
    day.heads = Math.max(day.heads, l.headCount);
    const cur = day.ingredients.get(l.ingredientId) ?? { plannedKg: d(0), actualKg: d(0), cost: d(0) };
    day.ingredients.set(l.ingredientId, {
      plannedKg: cur.plannedKg.plus(d(l.plannedKg)),
      actualKg: cur.actualKg.plus(d(l.actualKg)),
      cost: cur.cost.plus(d(l.cost)),
    });
    byDay.set(key, day);
  }

  const days: DayRow[] = [];
  const sums = new Map<string, IngredientDay>();
  let headDays = 0, recordedHeadDays = 0, daysRecorded = 0;
  const seen = new Set<string>();
  for (const { date, heads } of [...input.days].sort((a, b) => a.date.getTime() - b.date.getTime())) {
    const key = isoDate(date);
    seen.add(key);
    const rec = byDay.get(key);
    if (!rec && heads === 0) continue; // the batch had no animals that day
    if (rec) {
      days.push(recordedDay(date, rec));
      headDays += rec.heads;
      recordedHeadDays += rec.heads;
      daysRecorded++;
      addInto(sums, rec.ingredients);
    } else {
      days.push({ date, heads, recorded: false, ingredients: new Map(), cost: d(0), deviates: false });
      headDays += heads;
    }
  }
  // Runs on days outside the given calendar (should not happen) still count, so totals equal the run lines.
  for (const [key, rec] of byDay) {
    if (seen.has(key)) continue;
    days.push(recordedDay(new Date(`${key}T00:00:00Z`), rec));
    headDays += rec.heads; recordedHeadDays += rec.heads; daysRecorded++;
    addInto(sums, rec.ingredients);
  }
  days.sort((a, b) => a.date.getTime() - b.date.getTime());
  const { ingredients, totals } = summarise(sums, { headDays, recordedHeadDays, daysRecorded, daysWithAnimals: days.length });
  return { days, ingredients, totals };
}

function recordedDay(date: Date, rec: { heads: number; ingredients: Map<string, IngredientDay> }): DayRow {
  const values = [...rec.ingredients.values()];
  return {
    date, heads: rec.heads, recorded: true, ingredients: rec.ingredients,
    cost: sum(values.map((v) => v.cost)),
    deviates: values.some((v) => !v.plannedKg.equals(v.actualKg)),
  };
}

function addInto(target: Map<string, IngredientDay>, add: Map<string, IngredientDay>) {
  for (const [id, v] of add) {
    const cur = target.get(id) ?? { plannedKg: d(0), actualKg: d(0), cost: d(0) };
    target.set(id, { plannedKg: cur.plannedKg.plus(v.plannedKg), actualKg: cur.actualKg.plus(v.actualKg), cost: cur.cost.plus(v.cost) });
  }
}

/** Roll several batches (or species) up: sums of their ingredients and day counts. */
export function rollUp(parts: { ingredients: IngredientSummary[]; totals: FeedTotals }[]) {
  const sums = new Map<string, IngredientDay>();
  for (const p of parts) {
    addInto(sums, new Map(p.ingredients.map((i) => [i.ingredientId, { plannedKg: i.plannedKg, actualKg: i.actualKg, cost: i.cost }])));
  }
  const add = (k: "headDays" | "recordedHeadDays" | "daysRecorded" | "daysWithAnimals") => parts.reduce((a, p) => a + p.totals[k], 0);
  return summarise(sums, {
    headDays: add("headDays"), recordedHeadDays: add("recordedHeadDays"),
    daysRecorded: add("daysRecorded"), daysWithAnimals: add("daysWithAnimals"),
  });
}

export interface AnimalGainInput {
  /** First and last weigh-in of the animal while it was in the batch during the period (null if fewer than two). */
  startKg: DecimalInput | null;
  endKg: DecimalInput | null;
}

export interface FeedEfficiency {
  /** Animals with weigh-ins at both ends / animals in the batch during the period. */
  weighedHeads: number;
  heads: number;
  kgGained: Decimal | null;
  /** Only when every animal was weighed at both ends, so feed and gain cover the same animals. */
  feedCostPerKgGained: Decimal | null;
  feedKgPerKgGained: Decimal | null;
}

export function feedEfficiency(animals: AnimalGainInput[], feed: { totalKg: Decimal; totalCost: Decimal }): FeedEfficiency {
  const weighed = animals.filter((a) => a.startKg !== null && a.endKg !== null);
  const kgGained = weighed.length ? sum(weighed.map((a) => d(a.endKg).minus(d(a.startKg)))) : null;
  const complete = weighed.length > 0 && weighed.length === animals.length && kgGained !== null && kgGained.gt(0);
  return {
    weighedHeads: weighed.length,
    heads: animals.length,
    kgGained,
    feedCostPerKgGained: complete ? feed.totalCost.div(kgGained!) : null,
    feedKgPerKgGained: complete ? feed.totalKg.div(kgGained!) : null,
  };
}

/** Kinds of movement on a batch's livestock cost, in the order they are shown. */
export const RECON_KINDS = ["purchases", "feed", "other", "transfersIn", "transfersOut", "released"] as const;
export type ReconKind = (typeof RECON_KINDS)[number];

export interface Reconciliation {
  opening: Decimal;
  lines: Record<ReconKind, Decimal>;
  /** Opening + every movement (released and transfers out are negative). */
  computedClosing: Decimal;
  /** Closing balance per the ledger. */
  ledgerClosing: Decimal;
  /** Ledger − computed: zero when the batch balances. */
  difference: Decimal;
}

/**
 * Batch cost roll-forward for the period:
 * opening + purchases + feed (from daily feeding) + other capitalised costs + transfers in
 * − transfers out − cost released on sales and deaths = closing, compared with the ledger.
 * Amounts are signed as they move the batch cost (transfers out and released are negative).
 */
export function reconcile(opening: DecimalInput, lines: Record<ReconKind, DecimalInput>, ledgerClosing: DecimalInput): Reconciliation {
  const l = Object.fromEntries(RECON_KINDS.map((k) => [k, d(lines[k])])) as Record<ReconKind, Decimal>;
  const computedClosing = d(opening).plus(sum(RECON_KINDS.map((k) => l[k])));
  return { opening: d(opening), lines: l, computedClosing, ledgerClosing: d(ledgerClosing), difference: d(ledgerClosing).minus(computedClosing) };
}
