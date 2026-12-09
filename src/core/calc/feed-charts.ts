import { d, div, sum, type Decimal } from "../money";
import { isoDate } from "../dates";
import type { DayRow, FeedTotals, IngredientSummary } from "./feed-report";

/**
 * Chart series for the feed report (pure, unit-tested). Figures are worked out exactly with decimals and
 * only turned into plain numbers at the end, because the chart library draws numbers. They are for display
 * only and are never added up again.
 */

const plot = (v: Decimal | null, dp: number) => (v === null ? null : v.toDecimalPlaces(dp).toNumber());

export interface DailyPoint {
  /** yyyy-mm-dd */
  date: string;
  /** Kg fed per head that day; null when nothing was recorded, so the line shows a gap rather than a drop to 0. */
  kg: number | null;
  /** Planned kg per head that day; null when the day has no plan figure. */
  planned: number | null;
}

/** Kg per head per day, actual and planned, for each day the batch had animals. */
export function dailyPerHead(days: DayRow[]): DailyPoint[] {
  return days.filter((r) => r.heads > 0).map((r) => {
    const items = [...r.ingredients.values()];
    const planned = sum(items.map((i) => i.plannedKg));
    return {
      date: isoDate(r.date),
      kg: r.recorded ? plot(div(sum(items.map((i) => i.actualKg)), r.heads), 3) : null,
      planned: r.recorded && planned.gt(0) ? plot(div(planned, r.heads), 3) : null,
    };
  });
}

export interface Bar { id: string; value: number }

/** One bar per ingredient (cost, or kg when amounts are hidden), largest first; empty ingredients left out. */
export function ingredientBars(ingredients: IngredientSummary[], measure: "cost" | "kg"): Bar[] {
  return ingredients
    .map((i) => ({ id: i.ingredientId, v: measure === "cost" ? i.cost : i.actualKg }))
    .filter((b) => b.v.gt(0))
    .sort((a, b) => b.v.cmp(a.v))
    .map((b) => ({ id: b.id, value: plot(b.v, 2)! }));
}

/** One bar per batch (feed cost, or kg, per head per day), largest first; batches with no recorded feeding left out. */
export function batchBars(batches: { id: string; totals: FeedTotals }[], measure: "cost" | "kg"): Bar[] {
  return batches
    .map((b) => ({ id: b.id, v: measure === "cost" ? b.totals.costPerHeadDay : b.totals.kgPerHeadDay }))
    .filter((b): b is { id: string; v: Decimal } => b.v !== null && d(b.v).gt(0))
    .sort((a, b) => b.v.cmp(a.v))
    .map((b) => ({ id: b.id, value: plot(b.v, measure === "cost" ? 2 : 3)! }));
}
