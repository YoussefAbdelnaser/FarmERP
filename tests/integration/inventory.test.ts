import { beforeAll, describe, expect, it } from "vitest";
import { db, day, inTx, resetDatabase } from "./helpers";
import { postInventoryMovement } from "@/core/inventory/engine";
import { NegativeStockError } from "@/core/errors";

let silageId: string;

beforeAll(async () => {
  await resetDatabase();
  const cat = await db.inventoryCategory.findUniqueOrThrow({ where: { key: "silage" } });
  silageId = (await db.inventoryItem.create({
    data: { sku: "FEED-SIL", name: "Corn silage", categoryId: cat.id, unit: "KG", minStock: "1000" },
  })).id;
});

const balance = () => db.stockBalance.findFirstOrThrow({ where: { itemId: silageId } });

describe("inventory engine", () => {
  it("receives 5 t of silage at 3.50 EGP/kg", async () => {
    const r = await inTx((tx) =>
      postInventoryMovement(tx, {
        type: "PURCHASE_RECEIPT", date: day("2026-11-10"), sourceType: "PURCHASE",
        lines: [{ itemId: silageId, quantity: "5000", unitCost: "3.5" }],
      }),
    );
    expect(r.lines[0].totalCost.toFixed(2)).toBe("17500.00");
    const b = await balance();
    expect(b.quantity.toFixed(3)).toBe("5000.000");
    expect(b.totalValue.toFixed(2)).toBe("17500.00");
  });

  it("consumes 100 kg at average cost and returns the cost for the ledger", async () => {
    const r = await inTx((tx) =>
      postInventoryMovement(tx, {
        type: "FEEDING", date: day("2026-11-11"), sourceType: "FEEDING_RUN",
        lines: [{ itemId: silageId, quantity: "-100" }],
      }),
    );
    expect(r.lines[0].totalCost.toFixed(2)).toBe("-350.00");
    const b = await balance();
    expect(b.quantity.toFixed(3)).toBe("4900.000");
    expect(b.totalValue.toFixed(2)).toBe("17150.00");
  });

  it("blocks consumption beyond available stock", async () => {
    await expect(
      inTx((tx) =>
        postInventoryMovement(tx, {
          type: "FEEDING", date: day("2026-11-12"), sourceType: "FEEDING_RUN",
          lines: [{ itemId: silageId, quantity: "-6000" }],
        }),
      ),
    ).rejects.toBeInstanceOf(NegativeStockError);
    expect((await balance()).quantity.toFixed(3)).toBe("4900.000"); // rolled back
  });

  it("allows an authorised override with a reason and audits it", async () => {
    await inTx((tx) =>
      postInventoryMovement(tx, {
        type: "FEEDING", date: day("2026-11-12"), sourceType: "FEEDING_RUN", allowNegative: true,
        lines: [{ itemId: silageId, quantity: "-5000", negativeOverrideReason: "Delivery arrived, not yet entered" }],
      }),
    );
    expect((await balance()).quantity.toFixed(3)).toBe("-100.000");
    const audit = await db.auditLog.findFirst({ where: { action: "override_negative_stock", entityId: silageId } });
    expect(audit?.reason).toContain("Delivery");
  });

  it("numbers movements and makes their lines immutable", async () => {
    const txns = await db.inventoryTransaction.findMany({ orderBy: { number: "asc" } });
    expect(txns.map((t) => t.number)).toEqual(["INV-2026-00001", "INV-2026-00002", "INV-2026-00003"]);
    const line = await db.inventoryTransactionLine.findFirstOrThrow();
    await expect(db.inventoryTransactionLine.delete({ where: { id: line.id } })).rejects.toThrow(/immutable/);
  });

  it("rolls back the whole movement if any line fails", async () => {
    const before = await balance();
    await expect(
      inTx((tx) =>
        postInventoryMovement(tx, {
          type: "PURCHASE_RECEIPT", date: day("2026-11-13"), sourceType: "PURCHASE",
          lines: [{ itemId: silageId, quantity: "1000", unitCost: "3.5" }, { itemId: silageId, quantity: "10" }],
        }),
      ),
    ).rejects.toThrow(/unit cost/);
    expect((await balance()).quantity.toFixed(3)).toBe(before.quantity.toFixed(3));
  });
});
