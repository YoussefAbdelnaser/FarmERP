import type { Tx } from "../db";
import type { InventoryTxnType, SourceType } from "@/generated/prisma/enums";
import { DomainError, NegativeStockError } from "../errors";
import { d, cost, money, qty, roundQty, type Decimal, type DecimalInput } from "../money";
import { nextNumber } from "../sequence";
import { writeAudit } from "../audit";
import { applyIssue, applyReceipt, stateFrom } from "./wac";

export interface MovementLine {
  itemId: string;
  /** Defaults to the default storage location. */
  locationId?: string;
  /** Positive = into stock, negative = out of stock. */
  quantity: DecimalInput;
  /** Required for receipts (positive quantity). Ignored for issues, which use average cost. */
  unitCost?: DecimalInput;
  lotId?: string | null;
  costCenterId?: string | null;
  /** Reason recorded when this line is allowed to take stock below zero. */
  negativeOverrideReason?: string;
}

export interface PostMovementInput {
  type: InventoryTxnType;
  date: Date;
  sourceType: SourceType;
  sourceId?: string | null;
  notes?: string;
  lines: MovementLine[];
  userId?: string | null;
  /** Caller must have checked the `stock.override_negative` permission before setting this. */
  allowNegative?: boolean;
}

export interface PostedMovementLine {
  itemId: string;
  locationId: string;
  quantity: Decimal;
  unitCost: Decimal;
  /** Signed: positive for receipts, negative for issues. */
  totalCost: Decimal;
  /** Value correction from receiving into negative stock. */
  revaluation: Decimal;
  inventoryAccountId: string;
  consumptionAccountId: string | null;
  costCenterId: string | null;
}

async function defaultLocationId(tx: Tx): Promise<string> {
  const loc = await tx.storageLocation.findFirst({ where: { isDefault: true, deletedAt: null }, select: { id: true } });
  if (!loc) throw new DomainError("NO_LOCATION", "No default storage location is configured");
  return loc.id;
}

/**
 * Post a stock movement: locks each affected balance row, applies weighted-average costing,
 * writes immutable transaction lines and updates balances — all in the caller's transaction.
 * Returns the costed lines so the caller can post the matching journal entry.
 */
export async function postInventoryMovement(tx: Tx, input: PostMovementInput) {
  if (input.lines.length === 0) throw new DomainError("EMPTY_MOVEMENT", "No lines to post");
  const fallbackLocation = input.lines.some((l) => !l.locationId) ? await defaultLocationId(tx) : null;

  const number = await nextNumber(tx, "INV", input.date);
  const txn = await tx.inventoryTransaction.create({
    data: {
      number,
      type: input.type,
      txnDate: input.date,
      sourceType: input.sourceType,
      sourceId: input.sourceId ?? null,
      notes: input.notes,
      createdById: input.userId ?? null,
    },
  });

  const posted: PostedMovementLine[] = [];
  for (const line of input.lines) {
    const locationId = line.locationId ?? fallbackLocation!;
    const q = roundQty(line.quantity);
    if (q.isZero()) throw new DomainError("ZERO_QUANTITY", "Quantity cannot be zero");

    const item = await tx.inventoryItem.findUnique({
      where: { id: line.itemId },
      select: { id: true, name: true, lastPurchasePrice: true, deletedAt: true,
        category: { select: { inventoryAccountId: true, consumptionAccountId: true } } },
    });
    if (!item || item.deletedAt) throw new DomainError("ITEM_NOT_FOUND", `Inventory item ${line.itemId} not found`);

    // Make sure a balance row exists, then lock it for the rest of the transaction.
    await tx.stockBalance.upsert({
      where: { itemId_locationId: { itemId: item.id, locationId } },
      create: { itemId: item.id, locationId },
      update: {},
    });
    const [bal] = await tx.$queryRaw<{ quantity: string; avgCost: string; totalValue: string }[]>`
      SELECT "quantity"::text, "avgCost"::text, "totalValue"::text FROM "stock_balances"
      WHERE "itemId" = ${item.id}::uuid AND "locationId" = ${locationId}::uuid FOR UPDATE`;
    const before = stateFrom(bal.quantity, bal.totalValue, bal.avgCost);

    let unitCost: Decimal, totalCost: Decimal, revaluation = d(0), after;
    if (q.gt(0)) {
      if (line.unitCost === undefined) throw new DomainError("MISSING_COST", `Receipt of ${item.name} needs a unit cost`);
      const r = applyReceipt(before, q, line.unitCost);
      unitCost = d(line.unitCost);
      totalCost = r.receiptValue;
      revaluation = r.revaluation;
      after = r.state;
    } else {
      const r = applyIssue(before, q.abs(), item.lastPurchasePrice ?? 0);
      if (r.wentNegative) {
        if (!input.allowNegative || !line.negativeOverrideReason) {
          throw new NegativeStockError({
            itemId: item.id, locationId,
            available: before.quantity.toFixed(3), requested: q.abs().toFixed(3),
          });
        }
        await writeAudit(tx, {
          userId: input.userId, action: "override_negative_stock", entityType: "InventoryItem", entityId: item.id,
          before: { quantity: before.quantity.toFixed(3) }, after: { quantity: r.state.quantity.toFixed(3) },
          reason: line.negativeOverrideReason,
        });
      }
      unitCost = r.unitCost;
      totalCost = r.totalCost.neg();
      after = r.state;
    }

    await tx.inventoryTransactionLine.create({
      data: {
        transactionId: txn.id,
        itemId: item.id,
        locationId,
        lotId: line.lotId ?? null,
        quantity: qty(q),
        unitCost: cost(unitCost),
        totalCost: money(totalCost),
        balanceQtyAfter: qty(after.quantity),
        avgCostAfter: cost(after.avgCost),
        negativeOverrideReason: line.negativeOverrideReason ?? null,
        costCenterId: line.costCenterId ?? null,
      },
    });
    await tx.stockBalance.update({
      where: { itemId_locationId: { itemId: item.id, locationId } },
      data: { quantity: qty(after.quantity), avgCost: cost(after.avgCost), totalValue: money(after.value) },
    });
    if (line.lotId) {
      await tx.inventoryLot.update({ where: { id: line.lotId }, data: { quantity: { increment: qty(q) } } });
    }

    posted.push({
      itemId: item.id, locationId, quantity: q, unitCost, totalCost, revaluation,
      inventoryAccountId: item.category.inventoryAccountId,
      consumptionAccountId: item.category.consumptionAccountId,
      costCenterId: line.costCenterId ?? null,
    });
  }

  return { transaction: txn, lines: posted };
}
