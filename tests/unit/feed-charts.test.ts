import { describe, expect, it } from "vitest";
import { d } from "@/core/money";
import { batchBars, dailyPerHead, ingredientBars } from "@/core/calc/feed-charts";
import { aggregateBatchFeed, type DayRow, type FeedTotals, type IngredientSummary } from "@/core/calc/feed-report";

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const row = (date: string, heads: number, items: [string, string, string][] | null): DayRow => ({
  date: day(date), heads, recorded: items !== null, cost: d(0), deviates: false,
  ingredients: new Map((items ?? []).map(([id, planned, actual]) => [id, { plannedKg: d(planned), actualKg: d(actual), cost: d(0) }])),
});

describe("dailyPerHead", () => {
  it("divides the day's kg by the heads, sums ingredients and leaves gaps for unrecorded days", () => {
    const pts = dailyPerHead([
      row("2026-11-01", 3, [["conc", "6", "6"], ["sil", "30", "31"]]),
      row("2026-11-02", 3, null),
      row("2026-11-03", 0, null),
      row("2026-11-04", 4, [["conc", "0", "2"]]),
    ]);
    expect(pts).toEqual([
      { date: "2026-11-01", kg: 12.333, planned: 12 },
      { date: "2026-11-02", kg: null, planned: null },
      { date: "2026-11-04", kg: 0.5, planned: null },
    ]);
  });

  it("keeps a day fed 0 kg as 0, not as a gap", () => {
    expect(dailyPerHead([row("2026-11-01", 2, [["conc", "4", "0"]])])[0]).toEqual({ date: "2026-11-01", kg: 0, planned: 2 });
  });
});

describe("ranked bars", () => {
  const ing = (id: string, kg: string, cost: string): IngredientSummary =>
    ({ ingredientId: id, actualKg: d(kg), cost: d(cost) } as IngredientSummary);

  it("ranks ingredients by cost, or by kg when amounts are hidden, and drops empty ones", () => {
    const list = [ing("conc", "100", "1500"), ing("sil", "900", "1350"), ing("hay", "0", "0")];
    expect(ingredientBars(list, "cost")).toEqual([{ id: "conc", value: 1500 }, { id: "sil", value: 1350 }]);
    expect(ingredientBars(list, "kg")).toEqual([{ id: "sil", value: 900 }, { id: "conc", value: 100 }]);
  });

  it("ranks batches by feed per head per day and leaves out batches with nothing recorded", () => {
    const totals = (kg: string | null, cost: string | null) => ({ kgPerHeadDay: kg && d(kg), costPerHeadDay: cost && d(cost) } as FeedTotals);
    const list = [
      { id: "a", totals: totals("12.3456", "95.555") },
      { id: "b", totals: totals("14", "88") },
      { id: "c", totals: totals(null, null) },
    ];
    expect(batchBars(list, "cost")).toEqual([{ id: "a", value: 95.56 }, { id: "b", value: 88 }]);
    expect(batchBars(list, "kg")).toEqual([{ id: "b", value: 14 }, { id: "a", value: 12.346 }]);
  });

  it("matches the totals the report computes", () => {
    const r = aggregateBatchFeed({
      days: [{ date: day("2026-11-01"), heads: 2 }, { date: day("2026-11-02"), heads: 2 }],
      lines: [{ date: day("2026-11-01"), headCount: 2, ingredientId: "conc", plannedKg: "4", actualKg: "5", cost: "50" }],
    });
    expect(batchBars([{ id: "x", totals: r.totals }], "kg")).toEqual([{ id: "x", value: 2.5 }]);
    expect(batchBars([{ id: "x", totals: r.totals }], "cost")).toEqual([{ id: "x", value: 25 }]);
    expect(dailyPerHead(r.days)).toEqual([
      { date: "2026-11-01", kg: 2.5, planned: 2 },
      { date: "2026-11-02", kg: null, planned: null },
    ]);
  });
});
