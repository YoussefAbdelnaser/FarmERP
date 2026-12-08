import { describe, expect, it } from "vitest";
import { applyIssue, applyReceipt, emptyState, daysOfStockRemaining } from "@/core/inventory/wac";

describe("weighted average cost", () => {
  it("values a first receipt at its cost (5 t silage at 3.50 EGP/kg)", () => {
    const r = applyReceipt(emptyState(), "5000", "3.5");
    expect(r.receiptValue.toFixed(2)).toBe("17500.00");
    expect(r.state.quantity.toFixed(3)).toBe("5000.000");
    expect(r.state.avgCost.toFixed(4)).toBe("3.5000");
  });

  it("averages two receipts at different prices", () => {
    const a = applyReceipt(emptyState(), "1000", "3.5").state; // 3,500
    const b = applyReceipt(a, "1000", "4").state; // 4,000
    expect(b.value.toFixed(2)).toBe("7500.00");
    expect(b.avgCost.toFixed(4)).toBe("3.7500");
  });

  it("issues at average cost and keeps the average unchanged", () => {
    const s = applyReceipt(emptyState(), "5000", "3.5").state;
    const r = applyIssue(s, "100");
    expect(r.totalCost.toFixed(2)).toBe("350.00");
    expect(r.state.quantity.toFixed(3)).toBe("4900.000");
    expect(r.state.value.toFixed(2)).toBe("17150.00");
    expect(r.state.avgCost.toFixed(4)).toBe("3.5000");
    expect(r.wentNegative).toBe(false);
  });

  it("leaves no rounding residue when the last unit is issued", () => {
    let s = applyReceipt(emptyState(), "3", "10").state; // 30.00
    s = applyReceipt(s, "3", "10.01").state; // 60.03, avg 10.005
    const first = applyIssue(s, "5");
    const last = applyIssue(first.state, "1");
    expect(first.totalCost.plus(last.totalCost).toFixed(2)).toBe("60.03");
    expect(last.state.value.toFixed(2)).toBe("0.00");
    expect(last.state.quantity.isZero()).toBe(true);
  });

  it("flags an issue that would take stock below zero", () => {
    const s = applyReceipt(emptyState(), "50", "4").state;
    const r = applyIssue(s, "80");
    expect(r.wentNegative).toBe(true);
    expect(r.state.quantity.toFixed(3)).toBe("-30.000");
  });

  it("revalues when receiving into negative stock", () => {
    const neg = applyIssue(applyReceipt(emptyState(), "50", "4").state, "80").state; // -30 @4, value -120
    const r = applyReceipt(neg, "100", "5");
    expect(r.state.quantity.toFixed(3)).toBe("70.000");
    expect(r.state.value.toFixed(2)).toBe("350.00");
    // before: -120 + 500 = 380 ; after valued at 5: 350 -> -30 correction
    expect(r.revaluation.toFixed(2)).toBe("-30.00");
  });

  it("rejects zero or negative quantities", () => {
    expect(() => applyReceipt(emptyState(), "0", "1")).toThrow();
    expect(() => applyIssue(emptyState(), "-1")).toThrow();
  });

  it("estimates days until depletion", () => {
    expect(daysOfStockRemaining("4900", "42")?.toFixed(1)).toBe("116.7");
    expect(daysOfStockRemaining("100", "0")).toBeNull();
  });
});
