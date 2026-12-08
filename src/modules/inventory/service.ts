import { z } from "zod";
import type { Tx } from "@/core/db";
import { DomainError, PermissionError } from "@/core/errors";
import { d, qty, roundQty } from "@/core/money";
import { nextNumber } from "@/core/sequence";
import { writeAudit } from "@/core/audit";
import { claimIdempotencyKey, completeIdempotencyKey } from "@/core/idempotency";
import { postJournalEntry } from "@/core/ledger/post";
import type { DraftLine } from "@/core/ledger/validate";
import { postInventoryMovement } from "@/core/inventory/engine";
import { groupCostCenterId } from "../shared/cost-centers";
import { can, type ServiceContext } from "../shared/context";
import { zDate, zDecimal, zId, zOptText } from "../shared/schemas";

const UNITS = ["KG", "TON", "GRAM", "LITER", "MILLILITER", "PIECE", "BAG", "BOX", "DOSE", "BOTTLE", "METER", "SQUARE_METER", "HOUR"] as const;

export const ItemInput = z.object({
  sku: z.string().trim().max(40).optional().transform((v) => v || undefined),
  name: z.string().trim().min(1).max(120),
  nameAr: zOptText(120),
  description: zOptText(500),
  categoryId: zId,
  unit: z.enum(UNITS),
  minStock: zDecimal({ dp: 3, min0: true }).default("0"),
  /** Price per unit. Purchases update it; issues use it when there is no stock cost yet. */
  price: zDecimal({ dp: 4, min0: true }).optional(),
  tracksExpiry: z.boolean().default(false),
  defaultSupplierId: zId.optional(),
  /** Feed categories only: nutrition values. */
  nutrition: z.object({
    dryMatterPct: zDecimal({ dp: 3, min0: true }).optional(),
    crudeProteinPct: zDecimal({ dp: 3, min0: true }).optional(),
    energyMcalPerKg: zDecimal({ dp: 4, min0: true }).optional(),
    tdnPct: zDecimal({ dp: 3, min0: true }).optional(),
  }).optional(),
});

/** Create or update an inventory item. Feed items also get a feed-ingredient record. */
export async function saveItem(tx: Tx, ctx: ServiceContext, raw: z.input<typeof ItemInput>, itemId?: string) {
  const input = ItemInput.parse(raw);
  const category = await tx.inventoryCategory.findUniqueOrThrow({ where: { id: input.categoryId } });
  const sku = input.sku ?? (itemId ? undefined : await nextNumber(tx, category.key.slice(0, 4).toUpperCase(), new Date()));
  const data = {
    name: input.name, nameAr: input.nameAr ?? null, description: input.description ?? null, categoryId: category.id,
    unit: input.unit, minStock: qty(input.minStock), lastPurchasePrice: input.price ?? null, tracksExpiry: input.tracksExpiry, defaultSupplierId: input.defaultSupplierId ?? null,
  };
  const before = itemId ? await tx.inventoryItem.findUniqueOrThrow({ where: { id: itemId } }) : null;
  if (before && before.unit !== input.unit) {
    const moved = await tx.inventoryTransactionLine.count({ where: { itemId } });
    if (moved > 0) throw new DomainError("UNIT_LOCKED", "The unit cannot change after stock has moved");
  }
  const item = itemId
    ? await tx.inventoryItem.update({ where: { id: itemId }, data: { ...data, ...(input.sku ? { sku: input.sku } : {}) } })
    : await tx.inventoryItem.create({ data: { ...data, sku: sku! } });
  if (category.isFeed) {
    const n = input.nutrition ?? {};
    const nutrition = {
      dryMatterPct: n.dryMatterPct ?? null, crudeProteinPct: n.crudeProteinPct ?? null,
      energyMcalPerKg: n.energyMcalPerKg ?? null, tdnPct: n.tdnPct ?? null,
    };
    // Feed items need an ingredient record for feeding plans; nutrition values are optional.
    await tx.feedIngredient.upsert({ where: { itemId: item.id }, create: { itemId: item.id, ...nutrition }, update: input.nutrition ? nutrition : {} });
  }
  await writeAudit(tx, { userId: ctx.userId, action: itemId ? "update" : "create", entityType: "InventoryItem", entityId: item.id, before, after: item });
  return item;
}

/**
 * Removes an item from the lists. It is soft-deleted so past movements and journal entries
 * keep their history. Not allowed while stock is on hand or an active feeding plan uses it.
 */
export async function deleteItem(tx: Tx, ctx: ServiceContext, itemId: string) {
  const item = await tx.inventoryItem.findFirst({ where: { id: itemId, deletedAt: null }, include: { balances: true } });
  if (!item) throw new DomainError("ITEM_NOT_FOUND", "Item not found");
  const onHand = item.balances.reduce((a, b) => a.plus(d(b.quantity)), d(0));
  if (!onHand.isZero()) throw new DomainError("ITEM_HAS_STOCK", `${onHand.toFixed(3)} still in stock`);
  const inPlan = await tx.feedingPlanPhaseItem.count({ where: { ingredient: { itemId }, phase: { plan: { isActive: true } } } });
  if (inPlan > 0) throw new DomainError("ITEM_IN_FEED_PLAN", "An active feeding plan uses this item");
  const after = await tx.inventoryItem.update({ where: { id: itemId }, data: { deletedAt: new Date(), isActive: false } });
  await writeAudit(tx, { userId: ctx.userId, action: "delete", entityType: "InventoryItem", entityId: itemId, before: item, after });
}

const StockLines = z.array(z.object({
  itemId: zId,
  quantity: zDecimal({ dp: 3, positive: true }),
  unitCost: zDecimal({ dp: 4, min0: true }),
})).min(1).max(300);

export const OpeningStockInput = z.object({
  date: zDate,
  lines: StockLines,
  historical: z.boolean().default(false),
  idempotencyKey: z.string().max(100).optional(),
});

/** Stock already on hand when records start: valued at the cost you enter, against opening equity. */
export async function recordOpeningStock(tx: Tx, ctx: ServiceContext, raw: z.input<typeof OpeningStockInput>) {
  const input = OpeningStockInput.parse(raw);
  const claim = await claimIdempotencyKey(tx, input.idempotencyKey, "opening_stock");
  if (claim.duplicate) return { duplicate: true as const };
  const mv = await postInventoryMovement(tx, {
    type: "OPENING", date: input.date, sourceType: "OPENING_BALANCE", notes: "Opening stock", userId: ctx.userId,
    lines: input.lines.map((l) => ({ itemId: l.itemId, quantity: l.quantity, unitCost: l.unitCost })),
  });
  const lines: DraftLine[] = mv.lines.map((l) => ({ accountId: l.inventoryAccountId, debit: l.totalCost }));
  const total = mv.lines.reduce((a, l) => a.plus(l.totalCost), d(0));
  lines.push({ accountKey: "OPENING_EQUITY", credit: total });
  await postJournalEntry(tx, {
    date: input.date, description: `Opening stock ${mv.transaction.number}`, sourceType: "OPENING_BALANCE",
    sourceId: mv.transaction.id, userId: ctx.userId, lines, verification: input.historical ? "UNVERIFIED" : "VERIFIED",
  });
  await completeIdempotencyKey(tx, input.idempotencyKey, mv.transaction.id);
  return { duplicate: false as const, transaction: mv.transaction };
}

export const StockCountInput = z.object({
  date: zDate,
  reason: z.string().trim().min(3).max(300),
  lines: z.array(z.object({ itemId: zId, countedQty: zDecimal({ dp: 3, min0: true }) })).min(1).max(300),
  idempotencyKey: z.string().max(100).optional(),
});

/**
 * Physical stock count: the difference between counted and recorded quantity is posted
 * as a gain or loss at the current average cost (Inventory losses and adjustments account).
 */
export async function recordStockCount(tx: Tx, ctx: ServiceContext, raw: z.input<typeof StockCountInput>) {
  if (!can(ctx, "inventory.adjust")) throw new PermissionError("inventory.adjust");
  const input = StockCountInput.parse(raw);
  const claim = await claimIdempotencyKey(tx, input.idempotencyKey, "stock_count");
  if (claim.duplicate) return { duplicate: true as const, changed: 0 };

  const movementLines = [];
  for (const l of input.lines) {
    const bal = await tx.stockBalance.findMany({ where: { itemId: l.itemId } });
    const item = await tx.inventoryItem.findUniqueOrThrow({ where: { id: l.itemId } });
    const current = bal.reduce((a, b) => a.plus(d(b.quantity)), d(0));
    const avg = bal.find((b) => d(b.quantity).gt(0))?.avgCost ?? item.lastPurchasePrice ?? 0;
    const diff = roundQty(d(l.countedQty).minus(current));
    if (diff.isZero()) continue;
    movementLines.push(diff.gt(0)
      ? { itemId: l.itemId, quantity: diff, unitCost: d(avg) }
      : { itemId: l.itemId, quantity: diff });
  }
  if (movementLines.length === 0) return { duplicate: false as const, changed: 0 };

  const mv = await postInventoryMovement(tx, {
    type: "STOCK_COUNT", date: input.date, sourceType: "INVENTORY_ADJUSTMENT", notes: input.reason, userId: ctx.userId,
    lines: movementLines,
  });
  const journal: DraftLine[] = [];
  let net = d(0);
  for (const l of mv.lines) {
    if (l.totalCost.gt(0)) journal.push({ accountId: l.inventoryAccountId, debit: l.totalCost });
    else journal.push({ accountId: l.inventoryAccountId, credit: l.totalCost.abs() });
    net = net.plus(l.totalCost);
  }
  if (net.gt(0)) journal.push({ accountKey: "INVENTORY_ADJUSTMENT", credit: net, memo: input.reason });
  else if (net.lt(0)) journal.push({ accountKey: "INVENTORY_ADJUSTMENT", debit: net.abs(), memo: input.reason });
  if (!net.isZero() || journal.length >= 2) {
    await postJournalEntry(tx, {
      date: input.date, description: `Stock count ${mv.transaction.number}: ${input.reason}`, sourceType: "INVENTORY_ADJUSTMENT",
      sourceId: mv.transaction.id, userId: ctx.userId, lines: journal,
    });
  }
  await writeAudit(tx, { userId: ctx.userId, action: "stock_count", entityType: "InventoryTransaction", entityId: mv.transaction.id, reason: input.reason });
  await completeIdempotencyKey(tx, input.idempotencyKey, mv.transaction.id);
  return { duplicate: false as const, changed: mv.lines.length, transaction: mv.transaction };
}

export const IssueInput = z.object({
  date: zDate,
  /** Charge to a livestock group (capitalised) or leave empty for general farm use (expensed). */
  groupId: zId.optional(),
  purpose: z.string().trim().min(2).max(300),
  lines: z.array(z.object({ itemId: zId, quantity: zDecimal({ dp: 3, positive: true }) })).min(1).max(100),
  overrideReason: zOptText(300),
  idempotencyKey: z.string().max(100).optional(),
});

/** Take stock out for use (not feeding runs, which have their own workflow). */
export async function issueStock(tx: Tx, ctx: ServiceContext, raw: z.input<typeof IssueInput>) {
  const input = IssueInput.parse(raw);
  const claim = await claimIdempotencyKey(tx, input.idempotencyKey, "issue_stock");
  if (claim.duplicate) return { duplicate: true as const };
  const allowNegative = !!input.overrideReason && can(ctx, "stock.override_negative");
  const ccId = input.groupId ? await groupCostCenterId(tx, input.groupId) : null;
  const mv = await postInventoryMovement(tx, {
    type: "CONSUMPTION", date: input.date, sourceType: "INVENTORY_CONSUMPTION", notes: input.purpose, userId: ctx.userId,
    allowNegative,
    lines: input.lines.map((l) => ({ itemId: l.itemId, quantity: d(l.quantity).neg(), costCenterId: ccId, negativeOverrideReason: input.overrideReason })),
  });
  const journal: DraftLine[] = [];
  for (const l of mv.lines) {
    const amount = l.totalCost.abs();
    if (amount.isZero()) continue;
    journal.push({ accountId: l.inventoryAccountId, credit: amount });
    if (ccId) journal.push({ accountKey: "LIVESTOCK", debit: amount, costCenterId: ccId, memo: input.purpose });
    else if (l.consumptionAccountId) journal.push({ accountId: l.consumptionAccountId, debit: amount, memo: input.purpose });
    else journal.push({ accountKey: "EXP_MISC", debit: amount, memo: input.purpose });
  }
  if (journal.length >= 2) {
    await postJournalEntry(tx, {
      date: input.date, description: `Stock issue ${mv.transaction.number}: ${input.purpose}`, sourceType: "INVENTORY_CONSUMPTION",
      sourceId: mv.transaction.id, userId: ctx.userId, lines: journal,
    });
  }
  await completeIdempotencyKey(tx, input.idempotencyKey, mv.transaction.id);
  return { duplicate: false as const, transaction: mv.transaction };
}

