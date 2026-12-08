import { beforeAll, describe, expect, it } from "vitest";
import { db, day, inTx, resetDatabase } from "./helpers";
import { ALL_PERMISSIONS } from "@/core/auth/permissions";
import type { ServiceContext } from "@/modules/shared/context";
import { recordPurchase } from "@/modules/purchasing/service";
import { saveItem, issueStock } from "@/modules/inventory/service";
import { recordWeighIn, transferAnimals } from "@/modules/livestock/service";
import { backfillFeedingByPlan, postFeedingRun, savePlan } from "@/modules/feed/service";
import { recordSale } from "@/modules/sales/service";
import { recordExpense } from "@/modules/finance/expenses";
import { costCenterTotal } from "@/core/ledger/balances";
import { animalFeedByIngredient, animalTotalCosts } from "@/modules/livestock/costs";
import { resolvePeriod } from "@/core/calc/report-period";
import { isoDate } from "@/core/dates";
import { d, sum } from "@/core/money";
import { buildFeedReport, type FeedReport } from "@/modules/reports/feed";
import { feedReportWorkbook } from "@/modules/reports/feed-export";

/**
 * Report 1 acceptance (spec 4.7), November 2026:
 * - BUF-001 (6 buffalo): plan changes phase on 15/11, nothing recorded on 10/11, two sessions on 12/11,
 *   a deviation on 11/11, one animal transferred in from BUF-002 on 20/11, a vet expense and a stock issue.
 * - BUF-002 (3 buffalo): one animal transferred out on 20/11, the other two sold on 25/11 (sold out mid-month).
 * - CAT-001 (9 cattle) arrives 14/11.
 */
const ctx: ServiceContext = { userId: null, permissions: new Set(ALL_PERMISSIONS) };
const ids: Record<string, string> = {};
const NOV = resolvePeriod({ period: "custom", from: "2026-11-01", to: "2026-11-30" }, day("2026-12-08"));
let report: FeedReport;

const animals = (prefix: string, n: number, weight: number) =>
  Array.from({ length: n }, (_, i) => ({ tag: `${prefix}${i + 1}`, sex: "MALE" as const, weightKg: String(weight + i * 5) }));
const phase = (name: string, startDate: string, endDate: string | undefined, conc: string, sil: string) => ({
  name, startDate, endDate, items: [{ ingredientId: ids.concIng, qtyPerHeadPerDay: conc }, { ingredientId: ids.silIng, qtyPerHeadPerDay: sil }],
});

beforeAll(async () => {
  await resetDatabase();
  const sp = await db.species.findMany();
  ids.buffalo = sp.find((s) => s.key === "buffalo")!.id;
  ids.cattle = sp.find((s) => s.key === "cattle")!.id;
  ids.cash = (await db.cashAccount.findFirstOrThrow({ where: { kind: "CASH" } })).id;
  const cats = await db.inventoryCategory.findMany();
  const cat = (k: string) => cats.find((c) => c.key === k)!.id;
  ids.conc = (await inTx((tx) => saveItem(tx, ctx, { name: "Concentrate 16%", nameAr: "علف مركز 16%", categoryId: cat("concentrates"), unit: "KG" }))).id;
  // Silage kept in tons: feeding is in kg and converted.
  ids.sil = (await inTx((tx) => saveItem(tx, ctx, { name: "Corn silage", nameAr: "سيلاج ذرة", categoryId: cat("silage"), unit: "TON" }))).id;
  ids.salt = (await inTx((tx) => saveItem(tx, ctx, { name: "Mineral mix", categoryId: cat("general"), unit: "KG" }))).id;
  const ings = await db.feedIngredient.findMany();
  ids.concIng = ings.find((i) => i.itemId === ids.conc)!.id;
  ids.silIng = ings.find((i) => i.itemId === ids.sil)!.id;

  await inTx((tx) => recordPurchase(tx, ctx, {
    newSupplierName: "Feed supplier", purchaseDate: "01/10/2026",
    lines: [
      { kind: "INVENTORY", itemId: ids.conc, quantity: "20000", unitPrice: "14.25" },
      { kind: "INVENTORY", itemId: ids.sil, quantity: "40", unitPrice: "3500" },
      { kind: "INVENTORY", itemId: ids.salt, quantity: "100", unitPrice: "12" },
    ],
  }));
  await inTx((tx) => recordPurchase(tx, ctx, {
    newSupplierName: "Buffalo trader", purchaseDate: "14/10/2026",
    lines: [
      { kind: "LIVESTOCK", newGroup: { code: "BUF-001", name: "Buffalo batch 1", speciesId: ids.buffalo }, lotPrice: "300000", animals: animals("B1-", 6, 250) },
      { kind: "LIVESTOCK", newGroup: { code: "BUF-002", name: "Buffalo batch 2", speciesId: ids.buffalo }, lotPrice: "150000", animals: animals("B2-", 3, 260) },
    ],
  }));
  await inTx((tx) => recordPurchase(tx, ctx, {
    newSupplierName: "Cattle trader", purchaseDate: "14/11/2026",
    lines: [{ kind: "LIVESTOCK", newGroup: { code: "CAT-001", name: "Cattle batch 1", speciesId: ids.cattle }, animals: animals("C-", 9, 150).map((a) => ({ ...a, price: "42000" })) }],
  }));
  const group = (code: string) => db.animalGroup.findUniqueOrThrow({ where: { code } }).then((g) => g.id);
  ids.buf1 = await group("BUF-001"); ids.buf2 = await group("BUF-002"); ids.cat1 = await group("CAT-001");

  await inTx((tx) => savePlan(tx, ctx, { groupId: ids.buf1, name: "Buffalo fattening", phases: [
    phase("Start", "14/10/2026", "14/11/2026", "5", "3"), phase("Grow", "15/11/2026", undefined, "6", "4")] }));
  await inTx((tx) => savePlan(tx, ctx, { groupId: ids.buf2, name: "Buffalo 2", phases: [phase("All", "14/10/2026", undefined, "5", "3")] }));
  await inTx((tx) => savePlan(tx, ctx, { groupId: ids.cat1, name: "Cattle", phases: [phase("All", "14/11/2026", undefined, "4", "2")] }));

  // October feeding goes into BUF-001's opening balance.
  await inTx((tx) => backfillFeedingByPlan(tx, ctx, { groupId: ids.buf1, from: "14/10/2026", to: "31/10/2026" }));
  // 11/11: deviation; 12/11: two sessions.
  await inTx((tx) => postFeedingRun(tx, ctx, { groupId: ids.buf1, date: "11/11/2026", lines: [
    { ingredientId: ids.concIng, plannedQty: "30", actualQty: "28" }, { ingredientId: ids.silIng, plannedQty: "18", actualQty: "18" }] }));
  for (const session of ["AM", "PM"]) {
    await inTx((tx) => postFeedingRun(tx, ctx, { groupId: ids.buf1, date: "12/11/2026", session, lines: [
      { ingredientId: ids.concIng, plannedQty: "15", actualQty: "15" }, { ingredientId: ids.silIng, plannedQty: "9", actualQty: "9" }] }));
  }
  await inTx((tx) => backfillFeedingByPlan(tx, ctx, { groupId: ids.buf1, from: "01/11/2026", to: "09/11/2026" }));
  await inTx((tx) => backfillFeedingByPlan(tx, ctx, { groupId: ids.buf2, from: "01/11/2026", to: "19/11/2026" }));
  await inTx((tx) => backfillFeedingByPlan(tx, ctx, { groupId: ids.cat1, from: "14/11/2026", to: "30/11/2026" }));

  // Weigh-ins on the 1st; the transfer and the sale happen in between.
  const b1 = await db.animal.findMany({ where: { tag: { startsWith: "B1-" } }, orderBy: { tag: "asc" } });
  const b2 = await db.animal.findMany({ where: { tag: { startsWith: "B2-" } }, orderBy: { tag: "asc" } });
  await inTx((tx) => recordWeighIn(tx, ctx, { date: "01/11/2026", entries: [...b1, ...b2].map((a, i) => ({ animalId: a.id, weightKg: String(280 + i * 5) })) }));
  await inTx((tx) => transferAnimals(tx, ctx, { animalIds: [b2[0].id], toGroupId: ids.buf1, date: "20/11/2026", reason: "Regroup by size" }));
  await inTx((tx) => backfillFeedingByPlan(tx, ctx, { groupId: ids.buf1, from: "13/11/2026", to: "30/11/2026" }));
  await inTx((tx) => backfillFeedingByPlan(tx, ctx, { groupId: ids.buf2, from: "20/11/2026", to: "24/11/2026" }));
  await inTx((tx) => recordSale(tx, ctx, { newCustomerName: "Trader", saleDate: "25/11/2026",
    lines: b2.slice(1).map((a) => ({ kind: "LIVESTOCK" as const, animalId: a.id, weightKg: "330", pricePerKg: "190" })) }));
  await inTx((tx) => recordWeighIn(tx, ctx, { date: "01/12/2026", entries: [...b1, b2[0]].map((a, i) => ({ animalId: a.id, weightKg: String(310 + i * 5) })) }));

  // Other capitalised costs: a vet visit and a stock issue to BUF-001.
  const vet = (await db.expenseCategory.findUniqueOrThrow({ where: { key: "veterinary_services" } })).id;
  await inTx((tx) => recordExpense(tx, ctx, { date: "05/11/2026", categoryId: vet, description: "Vet visit", amount: "750", cashAccountId: ids.cash, groupId: ids.buf1 }));
  await inTx((tx) => issueStock(tx, ctx, { date: "06/11/2026", groupId: ids.buf1, purpose: "Mineral mix", lines: [{ itemId: ids.salt, quantity: "10" }] }));

  report = await buildFeedReport(db, { period: NOV, compare: true });
});

const batch = (code: string) => report.species.flatMap((s) => s.batches).find((b) => b.code === code)!;

describe("feed report: figures tie to feeding runs", () => {
  it("per-ingredient actual kg and cost equal the sum of the batch's feeding run lines", async () => {
    for (const code of ["BUF-001", "BUF-002", "CAT-001"]) {
      const b = batch(code);
      const lines = await db.feedingRunLine.findMany({ where: { run: { group: { code }, feedDate: { gte: day("2026-11-01"), lte: day("2026-11-30") } } } });
      for (const ing of b.feed.ingredients) {
        const mine = lines.filter((l) => l.ingredientId === ing.ingredientId);
        expect(ing.actualKg.toFixed(3)).toBe(sum(mine.map((l) => l.actualQty.toString())).toFixed(3));
        expect(ing.cost.toFixed(2)).toBe(sum(mine.map((l) => (l.totalCost ?? 0).toString())).toFixed(2));
      }
      expect(b.feed.ingredients).toHaveLength(2);
    }
  });

  it("species and farm totals are the sum of their batches", () => {
    const buffalo = report.species.find((s) => s.key === "buffalo")!;
    expect(buffalo.batches.map((b) => b.code)).toEqual(["BUF-001", "BUF-002"]);
    expect(buffalo.summary.totals.totalCost.toFixed(2)).toBe(sum(buffalo.batches.map((b) => b.feed.totals.totalCost)).toFixed(2));
    expect(buffalo.summary.totals.headDays).toBe(buffalo.batches.reduce((a, b) => a + b.feed.totals.headDays, 0));
    const all = report.species.flatMap((s) => s.batches);
    expect(report.farm.totals.totalCost.toFixed(2)).toBe(sum(all.map((b) => b.feed.totals.totalCost)).toFixed(2));
    expect(report.farm.totals.totalKg.toFixed(3)).toBe(sum(all.map((b) => b.feed.totals.totalKg)).toFixed(3));
    expect(report.ingredients.map((i) => i.name)).toEqual(["Concentrate 16%", "Corn silage"]);
  });

  it("compares with October for the same filter", () => {
    expect(report.previous).not.toBeNull();
    expect([isoDate(report.previous!.from), isoDate(report.previous!.to)]).toEqual(["2026-10-01", "2026-10-31"]);
    // BUF-001 only was fed in October: 18 days × 6 head × 5 kg concentrate
    expect(report.previous!.byIngredient.get(ids.concIng)!.kg.toFixed(3)).toBe("540.000");
  });
});

describe("feed report: daily grid", () => {
  it("shows a day with no feeding as not recorded and sums two sessions", () => {
    const b = batch("BUF-001");
    const dayRow = (s: string) => b.feed.days.find((x) => isoDate(x.date) === s)!;
    expect(b.feed.days).toHaveLength(30);
    expect(dayRow("2026-11-10").recorded).toBe(false);
    expect(dayRow("2026-11-10").heads).toBe(6);
    expect(dayRow("2026-11-12").ingredients.get(ids.concIng)!.actualKg.toFixed(3)).toBe("30.000");
    expect(dayRow("2026-11-11").deviates).toBe(true);
    expect(dayRow("2026-11-12").deviates).toBe(false);
    expect(b.feed.totals.daysRecorded).toBe(29);
  });

  it("follows a mid-month phase change and shows both phases in the plan in force", () => {
    const b = batch("BUF-001");
    expect(b.phases.map((p) => [p.name, isoDate(p.startDate), p.endDate ? isoDate(p.endDate) : null])).toEqual([
      ["Start", "2026-10-14", "2026-11-14"], ["Grow", "2026-11-15", null]]);
    const conc = (s: string) => b.feed.days.find((x) => isoDate(x.date) === s)!.ingredients.get(ids.concIng)!.plannedKg.toFixed(3);
    expect(conc("2026-11-14")).toBe("30.000"); // 6 × 5
    expect(conc("2026-11-15")).toBe("36.000"); // 6 × 6
    expect(conc("2026-11-20")).toBe("42.000"); // 7 × 6 after the transfer
  });

  it("counts the transferred animal in the new batch from the transfer date", () => {
    const heads = (code: string, s: string) => batch(code).feed.days.find((x) => isoDate(x.date) === s)?.heads;
    expect([heads("BUF-001", "2026-11-19"), heads("BUF-001", "2026-11-20")]).toEqual([6, 7]);
    expect([heads("BUF-002", "2026-11-19"), heads("BUF-002", "2026-11-20")]).toEqual([3, 2]);
  });

  it("shows a batch that sold out mid-month only for the days it had animals", () => {
    const b = batch("BUF-002");
    expect(isoDate(b.feed.days.at(-1)!.date)).toBe("2026-11-24");
    expect(b.feed.totals.daysWithAnimals).toBe(24);
    expect(b.feed.totals.headDays).toBe(19 * 3 + 5 * 2);
    const c = batch("CAT-001");
    expect(isoDate(c.feed.days[0].date)).toBe("2026-11-14");
  });
});

describe("feed report: reconciliation and gain", () => {
  it("balances every batch to the ledger to the piastre", async () => {
    for (const code of ["BUF-001", "BUF-002", "CAT-001"]) {
      const b = batch(code);
      const cc = await db.costCenter.findUniqueOrThrow({ where: { groupId: b.id } });
      const ledger = await costCenterTotal(db, cc.id, { to: day("2026-11-30"), accountKeys: ["LIVESTOCK"] });
      expect(b.reconciliation.ledgerClosing.toFixed(2)).toBe(ledger.toFixed(2));
      expect(b.reconciliation.difference.toFixed(2)).toBe("0.00");
    }
  });

  it("splits the batch cost movement into its parts", () => {
    const b1 = batch("BUF-001").reconciliation;
    expect(b1.opening.gt(300000)).toBe(true); // purchase + October feed
    expect(b1.lines.purchases.toFixed(2)).toBe("0.00");
    expect(b1.lines.other.toFixed(2)).toBe("870.00"); // vet 750 + 10 kg mineral mix at 12
    expect(b1.lines.transfersIn.gt(50000)).toBe(true);
    const b2 = batch("BUF-002").reconciliation;
    expect(b2.lines.transfersOut.neg().toFixed(2)).toBe(b1.lines.transfersIn.toFixed(2));
    expect(b2.lines.released.isNeg()).toBe(true);
    expect(b2.ledgerClosing.toFixed(2)).toBe("0.00");
    const c = batch("CAT-001").reconciliation;
    expect([c.opening.toFixed(2), c.lines.purchases.toFixed(2)]).toEqual(["0.00", "378000.00"]);
    expect(batch("BUF-001").movements.map((m) => m.kind)).toEqual(["other", "other", "transfersIn"]);
  });

  it("computes kg gained, with feed ratios only when every animal was weighed at both ends", () => {
    const e = batch("BUF-001").efficiency;
    // 6 original animals weighed on 01/11 and 01/12; the transferred animal has only 01/12 within BUF-001.
    expect([e.weighedHeads, e.heads]).toEqual([6, 7]);
    expect(e.kgGained!.gt(0)).toBe(true);
    expect(e.feedCostPerKgGained).toBeNull();
  });

  it("filters by species and batch", async () => {
    const cattle = await buildFeedReport(db, { period: NOV, speciesId: ids.cattle });
    expect(cattle.species.map((s) => s.key)).toEqual(["cattle"]);
    const one = await buildFeedReport(db, { period: NOV, groupId: ids.buf2 });
    expect(one.species.flatMap((s) => s.batches).map((b) => b.code)).toEqual(["BUF-002"]);
    expect(one.farm.totals.totalCost.toFixed(2)).toBe(batch("BUF-002").feed.totals.totalCost.toFixed(2));
  });
});

describe("feed report: Excel export", () => {
  it("builds Summary, one sheet per batch and a long Daily sheet with numbers as numbers", () => {
    const wb = feedReportWorkbook(report, { locale: "en", showMoney: true, farmName: "Test farm", t: (k) => k, filtersLabel: "November 2026" });
    expect(wb.map((s) => s.sheet)).toEqual(["sheetSummary", "BUF-001", "BUF-002", "CAT-001", "sheetDaily"]);
    const daily = wb.at(-1)!;
    const header = daily.data.findIndex((r) => r.some((c) => c && typeof c === "object" && c.value === "date"));
    const firstRow = daily.data[header + 1];
    expect(firstRow.filter((c) => c && typeof c === "object" && typeof c.value === "number").length).toBeGreaterThan(0);
    // rows = every (batch, recorded day, ingredient)
    const expected = report.species.flatMap((s) => s.batches).reduce((a, b) => a + b.feed.days.reduce((x, dd) => x + dd.ingredients.size, 0), 0);
    expect(daily.data.length - header - 1).toBe(expected);
  });

  it("leaves money out without finance.view_amounts and sets Arabic sheets right-to-left", () => {
    const wb = feedReportWorkbook(report, { locale: "ar", showMoney: false, farmName: "Test farm", t: (k) => k, filtersLabel: "x" });
    expect(wb.every((s) => s.rightToLeft)).toBe(true);
    const texts = wb.flatMap((s) => s.data.flat()).map((c) => (c && typeof c === "object" ? c.value : c));
    expect(texts).not.toContain("cost");
    expect(texts).not.toContain("totalCost");
    expect(d(1).toNumber()).toBe(1);
  });
});

describe("animal cost split (spec 4.6)", () => {
  it("splits an animal's operating cost into feed by ingredient and other group costs", async () => {
    const a = await db.animal.findFirstOrThrow({ where: { tag: "B1-1" } });
    const feed = await animalFeedByIngredient(db, a.id);
    const op = (await animalTotalCosts(db, [a.id], { includeUnverified: true })).get(a.id)!.operating;
    expect(feed.map((f) => f.name)).toEqual(["Concentrate 16%", "Corn silage"]);
    // Other = its sixth of the vet visit (750) and the mineral mix issue (120) on 05-06/11, when BUF-001 had 6 head.
    expect(op.minus(sum(feed.map((f) => f.cost))).toFixed(2)).toBe("145.00");
    // Its concentrate: October 18 days at 5 kg, November plan/actual on recorded days.
    expect(feed[0].kg.gt(90)).toBe(true);
  });
});
