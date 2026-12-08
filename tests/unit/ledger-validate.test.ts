import { describe, expect, it } from "vitest";
import { allocate, normaliseLines } from "@/core/ledger/validate";
import { DomainError, UnbalancedEntryError } from "@/core/errors";

describe("journal line validation", () => {
  it("accepts a balanced entry and rounds to 2 decimals", () => {
    const lines = normaliseLines([
      { accountKey: "INV_FEED", debit: "17500.004" },
      { accountKey: "ACCOUNTS_PAYABLE", credit: "17500" },
    ]);
    expect(lines.map((l) => [l.debit, l.credit])).toEqual([["17500.00", "0.00"], ["0.00", "17500.00"]]);
  });

  it("rejects an unbalanced entry", () => {
    expect(() =>
      normaliseLines([{ accountKey: "INV_FEED", debit: 100 }, { accountKey: "ACCOUNTS_PAYABLE", credit: 99.99 }]),
    ).toThrow(UnbalancedEntryError);
  });

  it("rejects negative and two-sided lines", () => {
    expect(() => normaliseLines([{ accountKey: "A", debit: -1 }, { accountKey: "B", credit: -1 }])).toThrow(DomainError);
    expect(() => normaliseLines([{ accountKey: "A", debit: 1, credit: 1 }, { accountKey: "B", credit: 0 }])).toThrow(DomainError);
  });

  it("drops zero lines but still needs two", () => {
    expect(() => normaliseLines([{ accountKey: "A", debit: 0 }, { accountKey: "B", credit: 0 }])).toThrow(DomainError);
  });
});

describe("allocation", () => {
  it("splits 420,000 EGP across 10 cattle equally", () => {
    const parts = allocate("420000", Array(10).fill(1));
    expect(parts).toEqual(Array(10).fill("42000.00"));
  });

  it("parts always add up exactly to the total", () => {
    const parts = allocate("100", [1, 1, 1]);
    expect(parts).toEqual(["33.34", "33.33", "33.33"]);
    const weighted = allocate("1000", ["152", "160", "155.5"]);
    expect(weighted.reduce((a, b) => a + Number(b), 0).toFixed(2)).toBe("1000.00");
  });
});
