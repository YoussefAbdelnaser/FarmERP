import { describe, expect, it } from "vitest";
import { aggregateBatchFeed, feedEfficiency, reconcile, rollUp } from "@/core/calc/feed-report";
import { eachDay, previousPeriod, resolvePeriod } from "@/core/calc/report-period";
import { isoDate } from "@/core/dates";
import { d } from "@/core/money";

const day = (s: string) => new Date(`${s}T00:00:00Z`);
const line = (date: string, ingredientId: string, planned: string, actual: string, cost: string, headCount = 6) =>
  ({ date: day(date), headCount, ingredientId, plannedKg: planned, actualKg: actual, cost });

describe("report periods", () => {
  const today = day("2026-12-08");

  it("defaults to the current month, with data through today", () => {
    const p = resolvePeriod({}, today);
    expect([p.preset, isoDate(p.from), isoDate(p.to), isoDate(p.through)]).toEqual(["this-month", "2026-12-01", "2026-12-31", "2026-12-08"]);
  });

  it("resolves last month, this year and a custom range", () => {
    const lm = resolvePeriod({ period: "last-month" }, today);
    expect([isoDate(lm.from), isoDate(lm.to), isoDate(lm.through)]).toEqual(["2026-11-01", "2026-11-30", "2026-11-30"]);
    const y = resolvePeriod({ period: "this-year" }, today);
    expect([isoDate(y.from), isoDate(y.to)]).toEqual(["2026-01-01", "2026-12-31"]);
    const c = resolvePeriod({ period: "custom", from: "2026-10-14", to: "2026-11-13" }, today);
    expect([c.preset, isoDate(c.from), isoDate(c.to)]).toEqual(["custom", "2026-10-14", "2026-11-13"]);
  });

  it("falls back to this month for a reversed, invalid or too long custom range", () => {
    expect(resolvePeriod({ period: "custom", from: "2026-11-10", to: "2026-11-01" }, today).preset).toBe("this-month");
    expect(resolvePeriod({ period: "custom", from: "2026-02-30", to: "2026-03-01" }, today).preset).toBe("this-month");
    expect(resolvePeriod({ period: "custom", from: "2024-01-01", to: "2026-01-01" }, today).preset).toBe("this-month");
  });

  it("compares like for like with the previous period", () => {
    const cur = previousPeriod(resolvePeriod({}, today));
    expect([isoDate(cur.from), isoDate(cur.to)]).toEqual(["2026-11-01", "2026-11-08"]);
    const lm = previousPeriod(resolvePeriod({ period: "last-month" }, day("2026-03-15")));
    // a complete month compares with the whole previous month
    expect([isoDate(lm.from), isoDate(lm.to)]).toEqual(["2026-01-01", "2026-01-31"]);
    const mar = previousPeriod(resolvePeriod({ period: "this-month" }, day("2026-03-30")));
    expect([isoDate(mar.from), isoDate(mar.to)]).toEqual(["2026-02-01", "2026-02-28"]);
    const q = previousPeriod(resolvePeriod({ period: "custom", from: "2026-07-01", to: "2026-09-30" }, today));
    expect([isoDate(q.from), isoDate(q.to)]).toEqual(["2026-04-01", "2026-06-30"]);
    const c = previousPeriod(resolvePeriod({ period: "custom", from: "2026-11-11", to: "2026-11-20" }, today));
    expect([isoDate(c.from), isoDate(c.to)]).toEqual(["2026-11-01", "2026-11-10"]);
  });

  it("lists each day inclusive", () => {
    expect(eachDay(day("2026-11-29"), day("2026-12-02")).map(isoDate)).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"]);
    expect(eachDay(day("2026-12-02"), day("2026-12-01"))).toEqual([]);
  });
});

describe("batch feed aggregation", () => {
  const days = eachDay(day("2026-11-01"), day("2026-11-05")).map((date) => ({ date, heads: 6 }));

  it("sums sessions on the same day and keeps unrecorded days apart from zero", () => {
    const r = aggregateBatchFeed({
      days,
      lines: [
        line("2026-11-01", "conc", "15", "15", "210.00"), line("2026-11-01", "conc", "15", "15", "210.00"), // two sessions
        line("2026-11-01", "sil", "18", "18", "63.00"),
        line("2026-11-02", "conc", "30", "30", "420.00"), line("2026-11-02", "sil", "18", "20", "70.00"),
        line("2026-11-04", "conc", "30", "0", "0"), // recorded, fed nothing
      ],
    });
    expect(r.days.map((x) => x.recorded)).toEqual([true, true, false, true, false]);
    const nov1 = r.days[0];
    expect(nov1.ingredients.get("conc")!.actualKg.toFixed(3)).toBe("30.000");
    expect(nov1.cost.toFixed(2)).toBe("483.00");
    expect(nov1.deviates).toBe(false);
    expect(r.days[1].deviates).toBe(true);
    expect(r.days[3].cost.toFixed(2)).toBe("0.00");
    expect(r.totals).toMatchObject({ headDays: 30, recordedHeadDays: 18, daysRecorded: 3, daysWithAnimals: 5 });
    expect(r.totals.totalKg.toFixed(3)).toBe("98.000");
    expect(r.totals.totalCost.toFixed(2)).toBe("973.00");
    // per head per day over recorded head-days only: 98 / 18
    expect(r.totals.kgPerHeadDay!.toFixed(4)).toBe("5.4444");
    const sil = r.ingredients.find((i) => i.ingredientId === "sil")!;
    expect(sil.varianceKg.toFixed(3)).toBe("2.000");
    expect(sil.variancePct!.toFixed(2)).toBe("5.56");
    expect(sil.avgCostPerKg!.toFixed(4)).toBe("3.5000");
    const conc = r.ingredients.find((i) => i.ingredientId === "conc")!;
    expect(conc.variancePct!.toFixed(2)).toBe("-33.33");
    expect(conc.sharePct!.plus(sil.sharePct!).toFixed(6)).toBe("100.000000");
  });

  it("leaves out days without animals and uses the run head count on recorded days", () => {
    const r = aggregateBatchFeed({
      days: [{ date: day("2026-11-01"), heads: 0 }, { date: day("2026-11-02"), heads: 9 }, { date: day("2026-11-03"), heads: 4 }],
      lines: [line("2026-11-03", "conc", "20", "20", "280", 5)],
    });
    expect(r.days.map((x) => [isoDate(x.date), x.heads])).toEqual([["2026-11-02", 9], ["2026-11-03", 5]]);
    expect(r.totals.headDays).toBe(14);
  });

  it("returns empty figures for a batch without feeding", () => {
    const r = aggregateBatchFeed({ days, lines: [] });
    expect(r.ingredients).toEqual([]);
    expect(r.totals.kgPerHeadDay).toBeNull();
    expect(r.totals.totalCost.toFixed(2)).toBe("0.00");
  });

  it("rolls batches up into species and farm totals equal to the sum of the parts", () => {
    const a = aggregateBatchFeed({ days, lines: [line("2026-11-01", "conc", "30", "30", "420")] });
    const b = aggregateBatchFeed({ days, lines: [line("2026-11-01", "conc", "40", "41", "574", 8), line("2026-11-01", "hay", "8", "8", "72", 8)] });
    const all = rollUp([a, b]);
    expect(all.totals.totalCost.toFixed(2)).toBe("1066.00");
    expect(all.totals.headDays).toBe(a.totals.headDays + b.totals.headDays);
    expect(all.ingredients.find((i) => i.ingredientId === "conc")!.actualKg.toFixed(3)).toBe("71.000");
  });
});

describe("feed efficiency and reconciliation", () => {
  it("computes feed per kg gained only when every animal was weighed at both ends", () => {
    const feed = { totalKg: d("2700"), totalCost: d("27000") };
    const all = feedEfficiency([{ startKg: "300", endKg: "330" }, { startKg: "310", endKg: "345" }], feed);
    expect(all.kgGained!.toFixed(3)).toBe("65.000");
    expect(all.feedCostPerKgGained!.toFixed(2)).toBe("415.38");
    expect(all.feedKgPerKgGained!.toFixed(2)).toBe("41.54");
    const part = feedEfficiency([{ startKg: "300", endKg: "330" }, { startKg: null, endKg: null }], feed);
    expect([part.weighedHeads, part.heads, part.kgGained!.toFixed(0), part.feedCostPerKgGained]).toEqual([1, 2, "30", null]);
  });

  it("balances a batch roll-forward and reports any difference", () => {
    const r = reconcile("300000", { purchases: "0", feed: "27450.25", other: "1200", transfersIn: "50000", transfersOut: "-25000", released: "-60000" }, "293650.25");
    expect(r.computedClosing.toFixed(2)).toBe("293650.25");
    expect(r.difference.toFixed(2)).toBe("0.00");
    expect(reconcile("0", { purchases: "1", feed: "0", other: "0", transfersIn: "0", transfersOut: "0", released: "0" }, "2").difference.toFixed(2)).toBe("1.00");
  });
});
