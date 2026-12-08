import { beforeAll, describe, expect, it } from "vitest";
import { db, day, inTx, resetDatabase } from "./helpers";
import { postJournalEntry, reverseJournalEntry } from "@/core/ledger/post";
import { accountBalance, supplierBalance, trialBalance } from "@/core/ledger/balances";
import { DomainError, PeriodClosedError } from "@/core/errors";

let supplierId: string;

beforeAll(async () => {
  await resetDatabase();
  supplierId = (await db.supplier.create({ data: { code: "SUP-1", name: "Silage supplier" } })).id;
});

describe("ledger posting", () => {
  it("posts a balanced feed purchase on credit and updates the supplier balance", async () => {
    const entry = await inTx((tx) =>
      postJournalEntry(tx, {
        date: day("2026-11-10"), description: "5 t silage", sourceType: "PURCHASE",
        lines: [
          { accountKey: "INV_FEED", debit: "17500" },
          { accountKey: "ACCOUNTS_PAYABLE", credit: "17500", supplierId },
        ],
      }),
    );
    expect(entry.number).toMatch(/^JE-2026-\d{5}$/);
    expect((await supplierBalance(db, supplierId)).toFixed(2)).toBe("17500.00");
  });

  it("partial payment reduces payable and cash", async () => {
    await inTx((tx) =>
      postJournalEntry(tx, {
        date: day("2026-11-11"), description: "Pay silage supplier", sourceType: "PAYMENT",
        lines: [
          { accountKey: "ACCOUNTS_PAYABLE", debit: "10000", supplierId },
          { accountKey: "CASH_BOX", credit: "10000" },
        ],
      }),
    );
    expect((await supplierBalance(db, supplierId)).toFixed(2)).toBe("7500.00");
    const cash = await db.account.findUniqueOrThrow({ where: { systemKey: "CASH_BOX" } });
    expect((await accountBalance(db, cash.id)).toFixed(2)).toBe("-10000.00");
  });

  it("trial balance always balances", async () => {
    const tb = await trialBalance(db);
    const dr = tb.reduce((a, r) => a.plus(r.debit), tb[0].debit.minus(tb[0].debit));
    const cr = tb.reduce((a, r) => a.plus(r.credit), tb[0].credit.minus(tb[0].credit));
    expect(dr.eq(cr)).toBe(true);
  });

  it("rejects an unbalanced entry before it reaches the database", async () => {
    await expect(
      inTx((tx) =>
        postJournalEntry(tx, {
          date: day("2026-11-12"), description: "bad", sourceType: "MANUAL_JOURNAL",
          lines: [{ accountKey: "INV_FEED", debit: 100 }, { accountKey: "CASH_BOX", credit: 90 }],
        }),
      ),
    ).rejects.toBeInstanceOf(DomainError);
  });

  it("database trigger rejects an unbalanced entry written directly", async () => {
    const acc = await db.account.findMany({ where: { systemKey: { in: ["INV_FEED", "CASH_BOX"] } } });
    await expect(
      db.journalEntry.create({
        data: {
          number: "JE-TEST-1", entryDate: day("2026-11-12"), description: "direct", sourceType: "MANUAL_JOURNAL",
          lines: { create: [{ accountId: acc[0].id, debit: "100" }, { accountId: acc[1].id, credit: "50" }] },
        },
      }),
    ).rejects.toThrow(/not balanced/);
  });

  it("refuses to update or delete journal lines", async () => {
    const line = await db.journalLine.findFirstOrThrow();
    await expect(db.journalLine.update({ where: { id: line.id }, data: { memo: "x" } })).rejects.toThrow(/immutable/);
    await expect(db.journalLine.delete({ where: { id: line.id } })).rejects.toThrow(/immutable/);
  });

  it("reverses an entry with a mirror image and keeps both", async () => {
    const entry = await db.journalEntry.findFirstOrThrow({ where: { sourceType: "PAYMENT" } });
    await inTx((tx) => reverseJournalEntry(tx, entry.id, { date: day("2026-11-13"), reason: "wrong account" }));
    expect((await supplierBalance(db, supplierId)).toFixed(2)).toBe("17500.00");
    const original = await db.journalEntry.findUniqueOrThrow({ where: { id: entry.id } });
    expect(original.status).toBe("REVERSED");
    await expect(
      inTx((tx) => reverseJournalEntry(tx, entry.id, { date: day("2026-11-13"), reason: "again" })),
    ).rejects.toBeInstanceOf(DomainError);
  });

  it("blocks postings into a closed period", async () => {
    await db.fiscalPeriod.create({
      data: { year: 2026, month: 10, startDate: day("2026-10-01"), endDate: day("2026-10-31"), closedAt: new Date() },
    });
    await expect(
      inTx((tx) =>
        postJournalEntry(tx, {
          date: day("2026-10-15"), description: "late", sourceType: "MANUAL_JOURNAL",
          lines: [{ accountKey: "INV_FEED", debit: 1 }, { accountKey: "CASH_BOX", credit: 1 }],
        }),
      ),
    ).rejects.toBeInstanceOf(PeriodClosedError);
  });

  it("excludes unverified entries from balances unless asked", async () => {
    await inTx((tx) =>
      postJournalEntry(tx, {
        date: day("2026-11-14"), description: "historical, not yet verified", sourceType: "OPENING_BALANCE",
        verification: "UNVERIFIED",
        lines: [{ accountKey: "ACCOUNTS_PAYABLE", debit: 500, supplierId }, { accountKey: "CASH_BOX", credit: 500 }],
      }),
    );
    expect((await supplierBalance(db, supplierId)).toFixed(2)).toBe("17500.00");
    expect((await supplierBalance(db, supplierId, { includeUnverified: true })).toFixed(2)).toBe("17000.00");
  });
});
