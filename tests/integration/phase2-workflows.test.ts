import { beforeAll, describe, expect, it } from "vitest";
import { db, day, inTx, resetDatabase } from "./helpers";
import { ALL_PERMISSIONS } from "@/core/auth/permissions";
import type { ServiceContext } from "@/modules/shared/context";
import { recordPurchase, verifyPurchase } from "@/modules/purchasing/service";
import { saveItem, recordOpeningStock, recordStockCount, issueStock } from "@/modules/inventory/service";
import { recordWeighIn, transferAnimals } from "@/modules/livestock/service";
import { animalTotalCosts } from "@/modules/livestock/costs";
import { backfillFeedingByPlan, plannedFeeding, postFeedingRun, savePlan } from "@/modules/feed/service";
import { supplierBalance, costCenterTotal, accountBalance } from "@/core/ledger/balances";
import { DomainError, NegativeStockError } from "@/core/errors";

const ctx: ServiceContext = { userId: null, permissions: new Set(ALL_PERMISSIONS) };
const ids: Record<string, string> = {};

beforeAll(async () => {
  await resetDatabase();
  const sp = await db.species.findMany();
  ids.buffalo = sp.find((s) => s.key === "buffalo")!.id;
  ids.cattle = sp.find((s) => s.key === "cattle")!.id;
  ids.cash = (await db.cashAccount.findFirstOrThrow({ where: { kind: "CASH" } })).id;
  const cats = await db.inventoryCategory.findMany();
  const cat = (k: string) => cats.find((c) => c.key === k)!.id;
  ids.silage = (await inTx((tx) => saveItem(tx, ctx, { name: "Corn silage", categoryId: cat("silage"), unit: "KG", minStock: "2000", nutrition: { dryMatterPct: "32" } }))).id;
  ids.conc = (await inTx((tx) => saveItem(tx, ctx, { name: "Concentrate 16%", categoryId: cat("concentrates"), unit: "KG" }))).id;
  ids.alfalfa = (await inTx((tx) => saveItem(tx, ctx, { name: "Alfalfa hay", categoryId: cat("hay_fodder"), unit: "KG" }))).id;
  ids.salt = (await inTx((tx) => saveItem(tx, ctx, { name: "Salt licks", categoryId: cat("general"), unit: "PIECE" }))).id;
  const ings = await db.feedIngredient.findMany();
  ids.silageIng = ings.find((i) => i.itemId === ids.silage)!.id;
  ids.concIng = ings.find((i) => i.itemId === ids.conc)!.id;
  ids.alfIng = ings.find((i) => i.itemId === ids.alfalfa)!.id;
});

const animals = (prefix: string, n: number, weight: number) =>
  Array.from({ length: n }, (_, i) => ({ tag: `${prefix}${String(i + 1).padStart(2, "0")}`, sex: "MALE" as const, weightKg: String(weight + i) }));

describe("purchases", () => {
  it("receives 5 t of silage on credit with transport added to landed cost, part paid", async () => {
    const p = await inTx((tx) => recordPurchase(tx, ctx, {
      newSupplierName: "Nubaria silage co", purchaseDate: "01/10/2026", supplierInvoiceNo: "S-100",
      additionalCosts: "500", payment: { cashAccountId: ids.cash, amount: "10000" },
      lines: [
        { kind: "INVENTORY", itemId: ids.silage, quantity: "5000", unitPrice: "3.5" },
        { kind: "INVENTORY", itemId: ids.conc, quantity: "2000", unitPrice: "14" },
        { kind: "INVENTORY", itemId: ids.alfalfa, quantity: "1000", unitPrice: "9" },
      ],
    }));
    expect(p.total.toFixed(2)).toBe("55000.00");
    const silage = await db.stockBalance.findFirstOrThrow({ where: { itemId: ids.silage } });
    // 500 transport split by value: 17,500 / 54,500 × 500 = 160.55
    expect(silage.totalValue.toFixed(2)).toBe("17660.55");
    const sup = await db.supplier.findFirstOrThrow({ where: { name: "Nubaria silage co" } });
    ids.supplier = sup.id;
    expect((await supplierBalance(db, sup.id)).toFixed(2)).toBe("45000.00");
    const inv = await db.account.findUniqueOrThrow({ where: { systemKey: "INV_FEED" } });
    expect((await accountBalance(db, inv.id)).toFixed(2)).toBe("55000.00");
  });

  it("rejects the same supplier invoice twice and a repeated submit returns the first purchase", async () => {
    await expect(inTx((tx) => recordPurchase(tx, ctx, {
      supplierId: ids.supplier, purchaseDate: "02/10/2026", supplierInvoiceNo: "S-100",
      lines: [{ kind: "INVENTORY", itemId: ids.silage, quantity: "1", unitPrice: "1" }],
    }))).rejects.toThrow(/already recorded/);
    const input = { supplierId: ids.supplier, purchaseDate: "02/10/2026", idempotencyKey: "k-1",
      lines: [{ kind: "INVENTORY" as const, itemId: ids.salt, quantity: "10", unitPrice: "20" }] };
    const a = await inTx((tx) => recordPurchase(tx, ctx, input));
    const b = await inTx((tx) => recordPurchase(tx, ctx, input));
    expect(b.id).toBe(a.id);
    expect(await db.purchase.count({ where: { supplierId: ids.supplier } })).toBe(2);
  });

  it("registers 6 buffalo (14/10) and 8 buffalo (21/10) as historical purchases with arrival weights", async () => {
    await inTx((tx) => recordPurchase(tx, ctx, {
      newSupplierName: "Buffalo trader", purchaseDate: "14/10/2026", historical: true,
      lines: [{ kind: "LIVESTOCK", newGroup: { code: "BUF-001", name: "Buffalo batch 001", speciesId: ids.buffalo }, lotPrice: "300000", animals: animals("B1-", 6, 250) }],
    }));
    await inTx((tx) => recordPurchase(tx, ctx, {
      newSupplierName: "Buffalo trader", purchaseDate: "21/10/2026", historical: true,
      lines: [{ kind: "LIVESTOCK", newGroup: { code: "BUF-002", name: "Buffalo batch 002", speciesId: ids.buffalo }, lotPrice: "400000", animals: animals("B2-", 8, 260) }],
    }));
    const b1 = await db.animal.findMany({ where: { tag: { startsWith: "B1-" } } });
    expect(b1).toHaveLength(6);
    expect(b1.every((a) => a.purchasePrice!.toFixed(2) === "50000.00")).toBe(true);
    expect(b1.every((a) => a.verification === "UNVERIFIED")).toBe(true);
    expect(await db.animalWeight.count({ where: { isArrival: true } })).toBe(14);
    ids.buf1 = (await db.animalGroup.findUniqueOrThrow({ where: { code: "BUF-001" } })).id;
    ids.buf2 = (await db.animalGroup.findUniqueOrThrow({ where: { code: "BUF-002" } })).id;
    // Unverified: not in official livestock balance yet
    const liv = await db.account.findUniqueOrThrow({ where: { systemKey: "LIVESTOCK" } });
    expect((await accountBalance(db, liv.id)).toFixed(2)).toBe("0.00");
    expect((await accountBalance(db, liv.id, { includeUnverified: true })).toFixed(2)).toBe("700000.00");
  });

  it("registers 9 cattle at 42,000 EGP per head (individual prices)", async () => {
    await inTx((tx) => recordPurchase(tx, ctx, {
      newSupplierName: "Cattle trader", purchaseDate: "14/11/2026",
      lines: [{ kind: "LIVESTOCK", newGroup: { code: "CAT-001", name: "Cattle batch 001", speciesId: ids.cattle },
        animals: animals("C-", 9, 150).map((a) => ({ ...a, price: "42000" })) }],
    }));
    const p = await db.purchase.findFirstOrThrow({ where: { purchaseDate: day("2026-11-14") } });
    expect(p.total.toFixed(2)).toBe("378000.00");
    ids.cat1 = (await db.animalGroup.findUniqueOrThrow({ where: { code: "CAT-001" } })).id;
  });

  it("rejects a duplicate ear tag in the same species and rolls the whole purchase back", async () => {
    const before = await db.animal.count();
    await expect(inTx((tx) => recordPurchase(tx, ctx, {
      supplierId: ids.supplier, purchaseDate: "15/11/2026",
      lines: [{ kind: "LIVESTOCK", groupId: ids.cat1, lotPrice: "1000", animals: [{ tag: "C-01", sex: "MALE" }] }],
    }))).rejects.toThrow(/C-01/);
    expect(await db.animal.count()).toBe(before);
  });

  it("verifying a historical purchase brings it into official figures", async () => {
    const purchases = await db.purchase.findMany({ where: { verification: "UNVERIFIED" } });
    for (const p of purchases) await inTx((tx) => verifyPurchase(tx, ctx, p.id));
    const liv = await db.account.findUniqueOrThrow({ where: { systemKey: "LIVESTOCK" } });
    expect((await accountBalance(db, liv.id)).toFixed(2)).toBe("1078000.00");
  });
});

describe("weights and transfers", () => {
  it("records a bulk weigh-in and refuses dates before arrival", async () => {
    const b1 = await db.animal.findMany({ where: { tag: { startsWith: "B1-" } }, orderBy: { tag: "asc" } });
    const r = await inTx((tx) => recordWeighIn(tx, ctx, { date: "01/11/2026", entries: b1.map((a, i) => ({ animalId: a.id, weightKg: String(280 + i) })) }));
    expect(r.saved).toBe(6);
    const cattle = await db.animal.findFirstOrThrow({ where: { tag: "C-01" } });
    await expect(inTx((tx) => recordWeighIn(tx, ctx, { date: "01/11/2026", entries: [{ animalId: cattle.id, weightKg: "160" }] })))
      .rejects.toBeInstanceOf(DomainError);
  });
});

describe("feeding", () => {
  it("saves a phased plan and computes planned quantities = head × per head", async () => {
    await inTx((tx) => savePlan(tx, ctx, {
      groupId: ids.buf1, name: "Buffalo fattening",
      phases: [
        { name: "Months 1-2", startDate: "14/10/2026", endDate: "13/12/2026", items: [
          { ingredientId: ids.concIng, qtyPerHeadPerDay: "5" }, { ingredientId: ids.silageIng, qtyPerHeadPerDay: "3" }, { ingredientId: ids.alfIng, qtyPerHeadPerDay: "1" }] },
        { name: "Months 3-4", startDate: "14/12/2026", items: [
          { ingredientId: ids.concIng, qtyPerHeadPerDay: "6" }, { ingredientId: ids.silageIng, qtyPerHeadPerDay: "3" }, { ingredientId: ids.alfIng, qtyPerHeadPerDay: "1" }] },
      ],
    }));
    const p = await inTx((tx) => plannedFeeding(tx, ids.buf1, day("2026-11-02")));
    expect(p.headCount).toBe(6);
    expect(p.phase?.name).toBe("Months 1-2");
    expect(p.lines.find((l) => l.ingredientId === ids.silageIng)!.plannedQty.toFixed(3)).toBe("18.000");
  });

  it("rejects overlapping phases", async () => {
    await expect(inTx((tx) => savePlan(tx, ctx, { groupId: ids.buf2, name: "x", phases: [
      { name: "A", startDate: "01/11/2026", endDate: "30/11/2026", items: [{ ingredientId: ids.silageIng, qtyPerHeadPerDay: "3" }] },
      { name: "B", startDate: "15/11/2026", items: [{ ingredientId: ids.silageIng, qtyPerHeadPerDay: "3" }] },
    ] }))).rejects.toThrow(/overlaps/);
  });

  it("posts a feeding run: stock down at average cost, cost added to the group, planned vs actual kept", async () => {
    const silageBefore = await db.stockBalance.findFirstOrThrow({ where: { itemId: ids.silage } });
    const run = await inTx((tx) => postFeedingRun(tx, ctx, {
      groupId: ids.buf1, date: "02/11/2026",
      lines: [
        { ingredientId: ids.concIng, plannedQty: "30", actualQty: "30" },
        { ingredientId: ids.silageIng, plannedQty: "18", actualQty: "20" },
        { ingredientId: ids.alfIng, plannedQty: "6", actualQty: "6" },
      ],
    }));
    expect(run.headCount).toBe(6);
    const silageAfter = await db.stockBalance.findFirstOrThrow({ where: { itemId: ids.silage } });
    expect(silageBefore.quantity.minus(silageAfter.quantity).toFixed(3)).toBe("20.000");
    const lines = await db.feedingRunLine.findMany({ where: { runId: run.id } });
    const sil = lines.find((l) => l.ingredientId === ids.silageIng)!;
    expect(sil.plannedQty.toFixed(0)).toBe("18");
    expect(sil.actualQty.toFixed(0)).toBe("20");
    const cc = await db.costCenter.findUniqueOrThrow({ where: { groupId: ids.buf1 } });
    const total = lines.reduce((a, l) => a + Number(l.totalCost), 0);
    expect((await costCenterTotal(db, cc.id)).toFixed(2)).toBe((300000 + total).toFixed(2));
    await expect(inTx((tx) => postFeedingRun(tx, ctx, { groupId: ids.buf1, date: "02/11/2026", lines: [{ ingredientId: ids.silageIng, plannedQty: "1", actualQty: "1" }] })))
      .rejects.toThrow(/already recorded/);
  });

  it("splits a feeding cost equally across the animals present that day", async () => {
    const b1 = await db.animal.findMany({ where: { tag: { startsWith: "B1-" } } });
    const costs = await animalTotalCosts(db, b1.map((a) => a.id));
    const run = await db.feedingRun.findFirstOrThrow({ include: { lines: true } });
    const total = run.lines.reduce((a, l) => a + Number(l.totalCost), 0);
    for (const a of b1) {
      expect(costs.get(a.id)!.acquisition.toFixed(2)).toBe("50000.00");
      expect(costs.get(a.id)!.operating.toFixed(2)).toBe((total / 6).toFixed(2));
    }
  });

  it("blocks feeding beyond available stock", async () => {
    await expect(inTx((tx) => postFeedingRun(tx, ctx, { groupId: ids.buf1, date: "03/11/2026",
      lines: [{ ingredientId: ids.alfIng, plannedQty: "6", actualQty: "999999" }] }))).rejects.toBeInstanceOf(NegativeStockError);
    expect(await db.feedingRun.count({ where: { feedDate: day("2026-11-03") } })).toBe(0);
  });

  it("backfills past days from the plan and skips days already recorded", async () => {
    const r = await inTx((tx) => backfillFeedingByPlan(tx, ctx, { groupId: ids.buf1, from: "01/11/2026", to: "05/11/2026" }));
    expect(r).toEqual({ posted: 4, skipped: 1 });
  });
});

describe("transfers keep history and move cost", () => {
  it("moves an animal with its accumulated cost to another group", async () => {
    const a = await db.animal.findFirstOrThrow({ where: { tag: "B1-01" } });
    const before = (await animalTotalCosts(db, [a.id])).get(a.id)!.total;
    const cc1 = await db.costCenter.findUniqueOrThrow({ where: { groupId: ids.buf1 } });
    const cc2 = await db.costCenter.findUniqueOrThrow({ where: { groupId: ids.buf2 } });
    const t1 = await costCenterTotal(db, cc1.id), t2 = await costCenterTotal(db, cc2.id);
    await inTx((tx) => transferAnimals(tx, ctx, { animalIds: [a.id], toGroupId: ids.buf2, date: "06/11/2026", reason: "Regrouping by weight" }));
    const moved = before.toDecimalPlaces(2);
    expect((await costCenterTotal(db, cc1.id)).toFixed(2)).toBe(t1.minus(moved).toFixed(2));
    expect((await costCenterTotal(db, cc2.id)).toFixed(2)).toBe(t2.plus(moved).toFixed(2));
    const memberships = await db.animalGroupMembership.findMany({ where: { animalId: a.id }, orderBy: { fromDate: "asc" } });
    expect(memberships).toHaveLength(2);
    expect(memberships[0].toDate?.toISOString().slice(0, 10)).toBe("2026-11-06");
    expect((await inTx((tx) => plannedFeeding(tx, ids.buf1, day("2026-11-06")))).headCount).toBe(5);
  });

  it("refuses moving buffalo into a cattle group", async () => {
    const a = await db.animal.findFirstOrThrow({ where: { tag: "B1-02" } });
    await expect(inTx((tx) => transferAnimals(tx, ctx, { animalIds: [a.id], toGroupId: ids.cat1, date: "06/11/2026", reason: "x test" })))
      .rejects.toThrow(/different species/);
  });
});

describe("stock count and issues", () => {
  it("posts the difference of a physical count as a loss", async () => {
    const before = await db.stockBalance.findFirstOrThrow({ where: { itemId: ids.silage } });
    const counted = before.quantity.minus(50).toFixed(3);
    const r = await inTx((tx) => recordStockCount(tx, ctx, { date: "07/11/2026", reason: "Monthly count, pit spoilage", lines: [{ itemId: ids.silage, countedQty: counted }] }));
    expect(r.changed).toBe(1);
    const adj = await db.account.findUniqueOrThrow({ where: { systemKey: "INVENTORY_ADJUSTMENT" } });
    expect((await accountBalance(db, adj.id)).toFixed(2)).toBe(before.avgCost.times(50).toFixed(2));
  });

  it("records opening stock against opening equity", async () => {
    await inTx((tx) => recordOpeningStock(tx, ctx, { date: "01/10/2026", lines: [{ itemId: ids.salt, quantity: "5", unitCost: "20" }] }));
    const eq = await db.account.findUniqueOrThrow({ where: { systemKey: "OPENING_EQUITY" } });
    expect((await accountBalance(db, eq.id)).toFixed(2)).toBe("100.00");
  });

  it("issues general supplies as an expense", async () => {
    await inTx((tx) => issueStock(tx, ctx, { date: "08/11/2026", purpose: "Barn use", lines: [{ itemId: ids.salt, quantity: "3" }] }));
    const misc = await db.account.findUniqueOrThrow({ where: { systemKey: "EXP_MISC" } });
    expect((await accountBalance(db, misc.id)).toFixed(2)).toBe("60.00");
  });
});

describe("buying by live weight", () => {
  it("prices each animal at weight × price per kg and needs every weight", async () => {
    const p = await inTx((tx) => recordPurchase(tx, ctx, {
      supplierId: ids.supplier, purchaseDate: "20/11/2026",
      lines: [{ kind: "LIVESTOCK", groupId: ids.buf2, pricePerKg: "185", animals: [{ tag: "77", sex: "MALE", weightKg: "220" }, { tag: "78", sex: "MALE", weightKg: "231.5" }] }],
    }));
    expect(p.total.toFixed(2)).toBe("83527.50");
    const a = await db.animal.findFirstOrThrow({ where: { tag: "77" } });
    expect(a.purchasePrice!.toFixed(2)).toBe("40700.00");
    await expect(inTx((tx) => recordPurchase(tx, ctx, {
      supplierId: ids.supplier, purchaseDate: "20/11/2026",
      lines: [{ kind: "LIVESTOCK", groupId: ids.buf2, pricePerKg: "185", animals: [{ tag: "79", sex: "MALE" }] }],
    }))).rejects.toThrow(/arrival weight/);
  });
});
