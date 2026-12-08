import { describe, expect, it } from "vitest";
import {
  averageDailyGain, dailyFeedRequirement, holdLongerScenario, profitability, summariseWeights,
} from "@/core/calc/livestock";

const day = (s: string) => new Date(`${s}T00:00:00Z`);

describe("weight tracking", () => {
  it("computes ADG = (current - previous) / days", () => {
    const adg = averageDailyGain({ date: day("2026-11-01"), weightKg: 300 }, { date: day("2026-12-01"), weightKg: 336 });
    expect(adg?.toFixed(3)).toBe("1.200");
  });

  it("returns null for same-day weigh-ins", () => {
    expect(averageDailyGain({ date: day("2026-11-01"), weightKg: 1 }, { date: day("2026-11-01"), weightKg: 2 })).toBeNull();
  });

  it("summarises a weight history", () => {
    const s = summariseWeights([
      { date: day("2026-12-01"), weightKg: "190" },
      { date: day("2026-10-15"), weightKg: "155" },
      { date: day("2026-11-01"), weightKg: "170" },
    ]);
    expect(s.firstWeight?.toFixed(0)).toBe("155");
    expect(s.previousWeight?.toFixed(0)).toBe("170");
    expect(s.currentWeight?.toFixed(0)).toBe("190");
    expect(s.totalGain?.toFixed(0)).toBe("35");
    expect(s.gainPct?.toFixed(2)).toBe("22.58");
    expect(s.latestAdg?.toFixed(3)).toBe("0.667");
    expect(s.daysOnFeed).toBe(47);
  });
});

describe("batch profitability", () => {
  const base = {
    purchaseCost: "420000", feedCost: "60000", vetCost: "5000", laborCost: "10000", transportCost: "3000", otherCost: "2000",
    sellingWeightKg: "3500", sellingPricePerKg: "200", weightGainKg: "1950",
  };

  it("applies the core formulas", () => {
    const p = profitability(base);
    expect(p.totalCost.toFixed(2)).toBe("500000.00");
    expect(p.revenue.toFixed(2)).toBe("700000.00");
    expect(p.netProfit.toFixed(2)).toBe("200000.00");
    expect(p.grossProfit.toFixed(2)).toBe("220000.00");
    expect(p.roiPct?.toFixed(2)).toBe("40.00");
    expect(p.breakEvenPricePerKg?.toFixed(2)).toBe("142.86");
    expect(p.costPerKgLiveWeight?.toFixed(2)).toBe("142.86");
    expect(p.feedCostPerKgGain?.toFixed(2)).toBe("30.77");
  });

  it("includes selling costs in net profit and break-even", () => {
    const p = profitability({ ...base, sellingCosts: "7000" });
    expect(p.netProfit.toFixed(2)).toBe("193000.00");
    expect(p.breakEvenPricePerKg?.toFixed(2)).toBe("144.86");
  });

  it("never divides by zero", () => {
    const p = profitability({ ...base, sellingWeightKg: 0, purchaseCost: 0, feedCost: 0, vetCost: 0, laborCost: 0, transportCost: 0, otherCost: 0 });
    expect(p.roiPct).toBeNull();
    expect(p.breakEvenPricePerKg).toBeNull();
  });
});

describe("scenarios", () => {
  it("evaluates holding 10 head for another 30 days", () => {
    const r = holdLongerScenario({
      headCount: 10, currentWeightKgPerHead: 350, extraDays: 30, adgKg: "1.2",
      feedCostPerHeadPerDay: "60", pricePerKgNow: 200, pricePerKgLater: 215,
    });
    expect(r.extraGainKg.toFixed(0)).toBe("360");
    expect(r.extraFeedCost.toFixed(2)).toBe("18000.00");
    expect(r.revenueNow.toFixed(2)).toBe("700000.00");
    expect(r.revenueLater.toFixed(2)).toBe("829900.00");
    expect(r.marginalProfit.toFixed(2)).toBe("111900.00");
    expect(r.worthHolding).toBe(true);
  });

  it("computes daily group feed = head × qty per head", () => {
    const r = dailyFeedRequirement(14, [
      { qtyPerHeadPerDay: 5, unitCost: "12" }, // concentrate
      { qtyPerHeadPerDay: 3, unitCost: "3.5" }, // silage
      { qtyPerHeadPerDay: 1, unitCost: "8" }, // alfalfa
    ]);
    expect(r.totalKg.toFixed(0)).toBe("126");
    expect(r.lines[1].quantity.toFixed(0)).toBe("42");
    expect(r.lines[1].cost.toFixed(2)).toBe("147.00");
    expect(r.totalCost.toFixed(2)).toBe("1099.00");
    expect(r.costPerHead.toFixed(2)).toBe("78.50");
  });
});
