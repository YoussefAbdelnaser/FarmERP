import { beforeAll, describe, expect, it } from "vitest";
import { db, inTx, resetDatabase } from "./helpers";
import { ALL_PERMISSIONS } from "@/core/auth/permissions";
import type { ServiceContext } from "@/modules/shared/context";
import { recordPurchase } from "@/modules/purchasing/service";
import { saveItem } from "@/modules/inventory/service";
import { postFeedingRun, savePlan } from "@/modules/feed/service";
import { recordSale } from "@/modules/sales/service";
import { recordPayment } from "@/modules/finance/payments";
import { recordExpense, recordMoneyMove } from "@/modules/finance/expenses";
import { billRent, saveLease } from "@/modules/sales/leases";
import { animalTotalCosts } from "@/modules/livestock/costs";
import { accountBalance, costCenterTotal, customerBalance, supplierBalance } from "@/core/ledger/balances";

const ctx: ServiceContext = { userId: null, permissions: new Set(ALL_PERMISSIONS) };
const ids: Record<string, string> = {};
const acct = async (key: string) => accountBalance(db, (await db.account.findUniqueOrThrow({ where: { systemKey: key } })).id);
const cashBal = async (kind: "CASH" | "BANK" | "INSTAPAY" | "MOBILE_WALLET") => {
  const c = await db.cashAccount.findFirstOrThrow({ where: { kind } });
  return accountBalance(db, c.accountId);
};

beforeAll(async () => {
  await resetDatabase();
  ids.cattle = (await db.species.findUniqueOrThrow({ where: { key: "cattle" } })).id;
  for (const k of ["CASH", "BANK", "INSTAPAY", "MOBILE_WALLET"] as const) ids[k] = (await db.cashAccount.findFirstOrThrow({ where: { kind: k } })).id;
  const cat = (await db.inventoryCategory.findUniqueOrThrow({ where: { key: "silage" } })).id;
  ids.silage = (await inTx((tx) => saveItem(tx, ctx, { name: "Corn silage", categoryId: cat, unit: "KG" }))).id;
  ids.silageIng = (await db.feedIngredient.findFirstOrThrow({ where: { itemId: ids.silage } })).id;
  // Owner starts the bank account with 1,000,000 EGP on 01/10/2026.
  await inTx((tx) => recordMoneyMove(tx, ctx, { kind: "OPENING", date: "01/10/2026", amount: "1000000", toAccountId: ids.BANK }));
});

describe("silage purchase flows into stock, payables and cash", () => {
  it("buys 20 t silage on credit, then pays in two parts from bank and InstaPay", async () => {
    const p = await inTx((tx) => recordPurchase(tx, ctx, {
      newSupplierName: "Silage co", purchaseDate: "01/11/2026",
      lines: [{ kind: "INVENTORY", itemId: ids.silage, quantity: "20000", unitPrice: "3.5" }],
    }));
    ids.supplier = p.supplierId; ids.purchase = p.id;
    expect((await db.stockBalance.findFirstOrThrow({ where: { itemId: ids.silage } })).totalValue.toFixed(2)).toBe("70000.00");
    expect((await supplierBalance(db, p.supplierId)).toFixed(2)).toBe("70000.00");

    await inTx((tx) => recordPayment(tx, ctx, { direction: "OUT", supplierId: ids.supplier, cashAccountId: ids.BANK, amount: "50000", date: "05/11/2026", allocations: [{ purchaseId: p.id, amount: "50000" }] }));
    await expect(inTx((tx) => recordPayment(tx, ctx, { direction: "OUT", supplierId: ids.supplier, cashAccountId: ids.INSTAPAY, amount: "25000", date: "06/11/2026", allocations: [{ purchaseId: p.id, amount: "25000" }] })))
      .rejects.toThrow(/still due/);
    await inTx((tx) => recordMoneyMove(tx, ctx, { kind: "TRANSFER", date: "06/11/2026", amount: "30000", fromAccountId: ids.BANK, toAccountId: ids.INSTAPAY }));
    await inTx((tx) => recordPayment(tx, ctx, { direction: "OUT", supplierId: ids.supplier, cashAccountId: ids.INSTAPAY, amount: "20000", date: "06/11/2026", allocations: [{ purchaseId: p.id, amount: "20000" }] }));
    expect((await supplierBalance(db, ids.supplier)).toFixed(2)).toBe("0.00");
    expect((await cashBal("BANK")).toFixed(2)).toBe("920000.00");
    expect((await cashBal("INSTAPAY")).toFixed(2)).toBe("10000.00");
  });
});

describe("cattle sale releases the animal's accumulated cost", () => {
  it("buys 9 cattle at 42,000, feeds them, and sells one by live weight with part payment", async () => {
    await inTx((tx) => recordPurchase(tx, ctx, {
      newSupplierName: "Cattle trader", purchaseDate: "14/11/2026", payment: { cashAccountId: ids.BANK, amount: "378000" },
      lines: [{ kind: "LIVESTOCK", newGroup: { code: "CAT-001", name: "Cattle 1", speciesId: ids.cattle },
        animals: Array.from({ length: 9 }, (_, i) => ({ tag: `C-${i + 1}`, sex: "MALE" as const, weightKg: String(300 + i), price: "42000" })) }],
    }));
    ids.group = (await db.animalGroup.findUniqueOrThrow({ where: { code: "CAT-001" } })).id;
    await inTx((tx) => savePlan(tx, ctx, { groupId: ids.group, name: "Cattle", phases: [{ name: "P1", startDate: "14/11/2026", items: [{ ingredientId: ids.silageIng, qtyPerHeadPerDay: "10" }] }] }));
    await inTx((tx) => postFeedingRun(tx, ctx, { groupId: ids.group, date: "15/11/2026", lines: [{ ingredientId: ids.silageIng, plannedQty: "90", actualQty: "90" }] }));
    // 90 kg × 3.5 = 315 EGP → 35 EGP per head. A vet visit charged to the group: 900 → 100 per head.
    const vet = (await db.expenseCategory.findUniqueOrThrow({ where: { key: "veterinary_services" } })).id;
    await inTx((tx) => recordMoneyMove(tx, ctx, { kind: "CAPITAL", date: "16/11/2026", amount: "5000", toAccountId: ids.CASH }));
    await inTx((tx) => recordExpense(tx, ctx, { date: "16/11/2026", categoryId: vet, description: "Vet visit, cattle", amount: "900", cashAccountId: ids.CASH, groupId: ids.group }));

    const c1 = await db.animal.findFirstOrThrow({ where: { tag: "C-1" } });
    const cost = (await animalTotalCosts(db, [c1.id])).get(c1.id)!.total;
    expect(cost.toFixed(2)).toBe("42135.00");
    const cc = await db.costCenter.findUniqueOrThrow({ where: { groupId: ids.group } });
    const groupBefore = await costCenterTotal(db, cc.id, { accountKeys: ["LIVESTOCK"] });

    const sale = await inTx((tx) => recordSale(tx, ctx, {
      newCustomerName: "Butcher Hassan", saleDate: "20/11/2026",
      receipt: { cashAccountId: ids.MOBILE_WALLET, amount: "30000" },
      lines: [{ kind: "LIVESTOCK", animalId: c1.id, weightKg: "330", pricePerKg: "205" }],
    }));
    ids.customer = sale.customerId; ids.sale = sale.id;
    expect(sale.total.toFixed(2)).toBe("67650.00");
    expect((await customerBalance(db, sale.customerId)).toFixed(2)).toBe("37650.00");
    expect((await cashBal("MOBILE_WALLET")).toFixed(2)).toBe("30000.00");
    expect((await acct("REV_LIVESTOCK")).toFixed(2)).toBe("67650.00");
    expect((await acct("COGS_LIVESTOCK")).toFixed(2)).toBe("42135.00");
    expect((await costCenterTotal(db, cc.id, { accountKeys: ["LIVESTOCK"] })).toFixed(2)).toBe(groupBefore.minus(cost).toFixed(2));
    const sold = await db.animal.findUniqueOrThrow({ where: { id: c1.id } });
    expect(sold.status).toBe("SOLD");
    expect(sold.currentGroupId).toBeNull();
    // Remaining 8 animals still carry exactly the group's balance.
    const rest = await db.animal.findMany({ where: { tag: { startsWith: "C-" }, status: "ACTIVE" } });
    const restCosts = await animalTotalCosts(db, rest.map((a) => a.id));
    const restTotal = [...restCosts.values()].reduce((a, c) => a + Number(c.total), 0);
    expect(restTotal.toFixed(2)).toBe((await costCenterTotal(db, cc.id, { accountKeys: ["LIVESTOCK"] })).toFixed(2));
  });

  it("refuses selling the same animal again", async () => {
    const c1 = await db.animal.findFirstOrThrow({ where: { tag: "C-1" } });
    await expect(inTx((tx) => recordSale(tx, ctx, { customerId: ids.customer, saleDate: "21/11/2026", lines: [{ kind: "LIVESTOCK", animalId: c1.id, price: "1" }] })))
      .rejects.toThrow(/not active/);
  });

  it("receives the rest later in cash, and the sale is settled", async () => {
    await inTx((tx) => recordPayment(tx, ctx, { direction: "IN", customerId: ids.customer, cashAccountId: ids.CASH, amount: "37650", date: "22/11/2026", allocations: [{ saleId: ids.sale, amount: "37650" }] }));
    expect((await customerBalance(db, ids.customer)).toFixed(2)).toBe("0.00");
  });

  it("sells stock (silage) at average cost", async () => {
    await inTx((tx) => recordSale(tx, ctx, { newCustomerName: "Neighbour", saleDate: "22/11/2026", lines: [{ kind: "INVENTORY", itemId: ids.silage, quantity: "1000", unitPrice: "4" }] }));
    expect((await acct("COGS_INVENTORY")).toFixed(2)).toBe("3500.00");
  });
});

describe("expenses and rent income", () => {
  it("records machinery hire paid in cash and fuel on credit", async () => {
    const mach = (await db.expenseCategory.findUniqueOrThrow({ where: { key: "machinery" } })).id;
    const fuel = (await db.expenseCategory.findUniqueOrThrow({ where: { key: "fuel" } })).id;
    await inTx((tx) => recordExpense(tx, ctx, { date: "18/11/2026", categoryId: mach, description: "Tractor hire, wheat land prep", amount: "2500", cashAccountId: ids.CASH }));
    await inTx((tx) => recordExpense(tx, ctx, { date: "18/11/2026", categoryId: fuel, description: "Diesel", amount: "1200", supplierId: ids.supplier }));
    expect((await acct("EXP_MACHINERY_RENTAL")).toFixed(2)).toBe("2500.00");
    expect((await supplierBalance(db, ids.supplier)).toFixed(2)).toBe("1200.00");
  });

  it("bills the yearly 2,000,000 land rent and receives it by bank", async () => {
    const lease = await inTx((tx) => saveLease(tx, ctx, { newTenantName: "Tenant", feddans: "110", startDate: "01/01/2026", endDate: "31/12/2028", rentAmount: "2000000", frequency: "ANNUAL" }));
    expect(Number(lease.areaM2)).toBeCloseTo(110 * 4200.833, 0);
    const s = await inTx((tx) => billRent(tx, ctx, { leaseId: lease.id, date: "20/11/2026", periodLabel: "2026", receipt: { cashAccountId: ids.BANK, amount: "2000000" } }));
    expect((await acct("REV_LAND_RENT")).toFixed(2)).toBe("2000000.00");
    expect((await customerBalance(db, s.customerId)).toFixed(2)).toBe("0.00");
  });
});

describe("paying for opening feed stock bought before go-live", () => {
  it("a payment against a historical purchase stays unverified with it, and both join official figures on verify", async () => {
    const { verifyPurchase } = await import("@/modules/purchasing/service");
    const p = await inTx((tx) => recordPurchase(tx, ctx, {
      newSupplierName: "Old feed supplier", purchaseDate: "20/09/2026", historical: true,
      lines: [{ kind: "INVENTORY", itemId: ids.silage, quantity: "1000", unitPrice: "3.5" }],
    }));
    const pay = await inTx((tx) => recordPayment(tx, ctx, { direction: "OUT", supplierId: p.supplierId, cashAccountId: ids.CASH, amount: "3500", date: "25/09/2026", allocations: [{ purchaseId: p.id, amount: "3500" }] }));
    const je = await db.journalEntry.findFirstOrThrow({ where: { sourceType: "PAYMENT", sourceId: pay.id } });
    expect(je.verification).toBe("UNVERIFIED");
    expect((await supplierBalance(db, p.supplierId)).toFixed(2)).toBe("0.00");
    expect((await supplierBalance(db, p.supplierId, { includeUnverified: true })).toFixed(2)).toBe("0.00");
    await inTx((tx) => verifyPurchase(tx, ctx, p.id));
    expect((await db.journalEntry.findFirstOrThrow({ where: { sourceType: "PAYMENT", sourceId: pay.id } })).verification).toBe("VERIFIED");
    expect((await supplierBalance(db, p.supplierId)).toFixed(2)).toBe("0.00");
  });
});
