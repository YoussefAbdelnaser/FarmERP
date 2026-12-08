import { d, div, roundMoney, sum, type Decimal, type DecimalInput } from "../money";
import { daysBetween } from "../dates";

/**
 * Livestock performance and profitability formulas (pure, unit-tested).
 * All functions return null instead of dividing by zero.
 */

export interface WeighIn {
  date: Date;
  weightKg: DecimalInput;
}

/** ADG = (current weight − previous weight) / days between the two weigh-ins. */
export function averageDailyGain(previous: WeighIn, current: WeighIn): Decimal | null {
  const days = daysBetween(previous.date, current.date);
  if (days <= 0) return null;
  return d(current.weightKg).minus(d(previous.weightKg)).div(days);
}

export interface WeightSummary {
  firstWeight: Decimal | null;
  previousWeight: Decimal | null;
  currentWeight: Decimal | null;
  totalGain: Decimal | null;
  gainPct: Decimal | null;
  /** ADG over the last interval. */
  latestAdg: Decimal | null;
  /** ADG since the first weigh-in (arrival). */
  lifetimeAdg: Decimal | null;
  daysOnFeed: number | null;
}

/** Summarise a weight history (any order). `asOf` sets days on feed (defaults to the last weigh-in). */
export function summariseWeights(history: WeighIn[], opts: { startDate?: Date | null; asOf?: Date } = {}): WeightSummary {
  const sorted = [...history].sort((a, b) => a.date.getTime() - b.date.getTime());
  const first = sorted.at(0);
  const last = sorted.at(-1);
  const prev = sorted.length >= 2 ? sorted.at(-2)! : null;
  const start = opts.startDate ?? first?.date ?? null;
  const asOf = opts.asOf ?? last?.date ?? null;
  const totalGain = first && last ? d(last.weightKg).minus(d(first.weightKg)) : null;
  return {
    firstWeight: first ? d(first.weightKg) : null,
    previousWeight: prev ? d(prev.weightKg) : null,
    currentWeight: last ? d(last.weightKg) : null,
    totalGain,
    gainPct: first && totalGain ? div(totalGain.times(100), first.weightKg) : null,
    latestAdg: prev && last ? averageDailyGain(prev, last) : null,
    lifetimeAdg: first && last && first !== last ? averageDailyGain(first, last) : null,
    daysOnFeed: start && asOf ? daysBetween(start, asOf) : null,
  };
}

export interface BatchCosts {
  purchaseCost: DecimalInput;
  feedCost: DecimalInput;
  vetCost: DecimalInput;
  laborCost: DecimalInput;
  transportCost: DecimalInput;
  otherCost: DecimalInput;
}

export function totalAttributableCost(c: BatchCosts): Decimal {
  return sum([c.purchaseCost, c.feedCost, c.vetCost, c.laborCost, c.transportCost, c.otherCost]);
}

export interface ProfitabilityInput extends BatchCosts {
  /** Total live weight expected (or actual) at sale, kg. */
  sellingWeightKg: DecimalInput;
  sellingPricePerKg: DecimalInput;
  sellingCosts?: DecimalInput; // commission, transport to market
  /** Kg gained since purchase, for feed cost per kg of gain. */
  weightGainKg?: DecimalInput;
}

export interface Profitability {
  totalCost: Decimal;
  revenue: Decimal;
  grossProfit: Decimal; // revenue − purchase − feed
  netProfit: Decimal; // revenue − all attributable costs − selling costs
  /** ROI % = net profit / total investment × 100. Investment = all attributable costs. */
  roiPct: Decimal | null;
  costPerKgLiveWeight: Decimal | null;
  breakEvenPricePerKg: Decimal | null;
  feedCostPerKgGain: Decimal | null;
}

export function profitability(i: ProfitabilityInput): Profitability {
  const totalCost = totalAttributableCost(i);
  const sellingCosts = d(i.sellingCosts ?? 0);
  const revenue = roundMoney(d(i.sellingWeightKg).times(d(i.sellingPricePerKg)));
  const grossProfit = revenue.minus(d(i.purchaseCost)).minus(d(i.feedCost));
  const netProfit = revenue.minus(totalCost).minus(sellingCosts);
  return {
    totalCost,
    revenue,
    grossProfit,
    netProfit,
    roiPct: div(netProfit.times(100), totalCost),
    costPerKgLiveWeight: div(totalCost, i.sellingWeightKg),
    breakEvenPricePerKg: div(totalCost.plus(sellingCosts), i.sellingWeightKg),
    feedCostPerKgGain: i.weightGainKg === undefined ? null : div(i.feedCost, i.weightGainKg),
  };
}

export interface HoldLongerInput {
  headCount: number;
  currentWeightKgPerHead: DecimalInput;
  extraDays: number;
  /** Expected ADG during the extra days, kg/head/day. */
  adgKg: DecimalInput;
  /** Feed cost per head per day for the extra days (from the active feeding plan). */
  feedCostPerHeadPerDay: DecimalInput;
  otherCostPerHeadPerDay?: DecimalInput;
  pricePerKgNow: DecimalInput;
  pricePerKgLater: DecimalInput;
}

/** “What if I keep them another N days?” — marginal revenue vs marginal cost. */
export function holdLongerScenario(i: HoldLongerInput) {
  const head = d(i.headCount);
  const weightNow = d(i.currentWeightKgPerHead).times(head);
  const gain = d(i.adgKg).times(i.extraDays).times(head);
  const weightLater = weightNow.plus(gain);
  const extraFeed = roundMoney(d(i.feedCostPerHeadPerDay).times(i.extraDays).times(head));
  const extraOther = roundMoney(d(i.otherCostPerHeadPerDay ?? 0).times(i.extraDays).times(head));
  const revenueNow = roundMoney(weightNow.times(d(i.pricePerKgNow)));
  const revenueLater = roundMoney(weightLater.times(d(i.pricePerKgLater)));
  const marginalProfit = revenueLater.minus(revenueNow).minus(extraFeed).minus(extraOther);
  return {
    weightNowKg: weightNow,
    weightLaterKg: weightLater,
    extraGainKg: gain,
    extraFeedCost: extraFeed,
    extraOtherCost: extraOther,
    revenueNow,
    revenueLater,
    marginalProfit,
    worthHolding: marginalProfit.gt(0),
  };
}

export interface FeedPlanLine {
  qtyPerHeadPerDay: DecimalInput;
  unitCost: DecimalInput;
}

/** Daily group consumption = active animals × daily quantity per animal, and its cost. */
export function dailyFeedRequirement(headCount: number, lines: FeedPlanLine[]) {
  const perLine = lines.map((l) => {
    const quantity = d(l.qtyPerHeadPerDay).times(headCount);
    return { quantity, cost: roundMoney(quantity.times(d(l.unitCost))) };
  });
  const totalCost = sum(perLine.map((l) => l.cost));
  return {
    lines: perLine,
    totalKg: sum(perLine.map((l) => l.quantity)),
    totalCost,
    costPerHead: headCount > 0 ? roundMoney(totalCost.div(headCount)) : d(0),
  };
}
