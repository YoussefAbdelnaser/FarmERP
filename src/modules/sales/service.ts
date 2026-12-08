import { z } from "zod";
import type { Tx } from "@/core/db";
import { DomainError } from "@/core/errors";
import { d, money, sum, roundMoney, type Decimal } from "@/core/money";
import { nextNumber } from "@/core/sequence";
import { writeAudit } from "@/core/audit";
import { claimIdempotencyKey, completeIdempotencyKey } from "@/core/idempotency";
import { allocate, type DraftLine } from "@/core/ledger/validate";
import { postJournalEntry } from "@/core/ledger/post";
import { postInventoryMovement } from "@/core/inventory/engine";
import { todayCairo } from "@/core/dates";
import { animalTotalCosts } from "../livestock/costs";
import { groupCostCenterId } from "../shared/cost-centers";
import type { ServiceContext } from "../shared/context";
import { zDate, zDecimal, zId, zOptText } from "../shared/schemas";
import { recordPayment } from "../finance/payments";

/**
 * Sales (section 19 workflow). One transaction: the sale, revenue to accounts receivable, and the
 * cost of what was sold released from its asset account:
 *  - an animal's accumulated cost (purchase price + its share of group feed, vet and other costs)
 *    leaves the LIVESTOCK account of its group cost centre into cost of livestock sold;
 *  - stock items leave inventory at weighted average cost into cost of inventory sold.
 * The animal is marked sold, leaves its group and keeps its full history.
 */
const AnimalLine = z.object({
  kind: z.literal("LIVESTOCK"),
  animalId: zId,
  /** Sale (live) weight. Recorded as the animal's final weigh-in. */
  weightKg: zDecimal({ dp: 3, positive: true }).optional(),
  pricePerKg: zDecimal({ dp: 4, positive: true }).optional(),
  price: zDecimal({ dp: 2, min0: true }).optional(),
});
const StockLine = z.object({
  kind: z.literal("INVENTORY"),
  itemId: zId,
  quantity: zDecimal({ dp: 3, positive: true }),
  unitPrice: zDecimal({ dp: 4, min0: true }),
  revenue: z.enum(["CROP", "FRUIT", "OTHER"]).default("OTHER"),
});
const OtherLine = z.object({
  kind: z.enum(["CROP", "FRUIT", "LAND_RENT", "OTHER"]),
  description: z.string().trim().min(1).max(200),
  quantity: zDecimal({ dp: 3, positive: true }).default("1"),
  unitPrice: zDecimal({ dp: 4, min0: true }),
});

export const SaleInput = z.object({
  customerId: zId.optional(),
  newCustomerName: z.string().trim().min(1).max(120).optional(),
  saleDate: zDate,
  dueDate: zDate.optional(),
  discount: zDecimal({ dp: 2, min0: true }).default("0"),
  notes: zOptText(1000),
  receipt: z.object({ cashAccountId: zId, amount: zDecimal({ dp: 2, positive: true }), reference: zOptText(60) }).optional(),
  lines: z.array(z.union([AnimalLine, StockLine, OtherLine])).min(1).max(300),
  idempotencyKey: z.string().max(100).optional(),
}).refine((v) => v.customerId || v.newCustomerName, { message: "customer_required", path: ["customerId"] });
export type SaleInputT = z.input<typeof SaleInput>;

const REVENUE: Record<string, string> = { LIVESTOCK: "REV_LIVESTOCK", CROP: "REV_CROPS", FRUIT: "REV_FRUIT", LAND_RENT: "REV_LAND_RENT", OTHER: "REV_OTHER_PRODUCTS" };

export async function resolveCustomer(tx: Tx, customerId: string | undefined, newName: string | undefined): Promise<string> {
  if (customerId) {
    const c = await tx.customer.findFirst({ where: { id: customerId, deletedAt: null } });
    if (!c) throw new DomainError("CUSTOMER_NOT_FOUND", "Customer not found");
    return c.id;
  }
  const name = newName!.trim();
  const existing = await tx.customer.findFirst({ where: { name: { equals: name, mode: "insensitive" }, deletedAt: null } });
  if (existing) return existing.id;
  const code = await nextNumber(tx, "CUS", todayCairo());
  return (await tx.customer.create({ data: { code, name } })).id;
}

export async function recordSale(tx: Tx, ctx: ServiceContext, raw: SaleInputT) {
  const input = SaleInput.parse(raw);
  const claim = await claimIdempotencyKey(tx, input.idempotencyKey, "sale");
  if (claim.duplicate) return tx.sale.findUniqueOrThrow({ where: { id: claim.resultId! } });
  const customerId = await resolveCustomer(tx, input.customerId, input.newCustomerName);
  const date = input.saleDate;
  if (date > todayCairo()) throw new DomainError("FUTURE_DATE", "The sale date is in the future");

  // Animals: validate and price.
  const animalIds = input.lines.filter((l) => l.kind === "LIVESTOCK").map((l) => (l as z.output<typeof AnimalLine>).animalId);
  if (new Set(animalIds).size !== animalIds.length) throw new DomainError("DUPLICATE_ANIMAL", "The same animal appears twice");
  const animals = new Map((await tx.animal.findMany({ where: { id: { in: animalIds }, deletedAt: null }, include: { currentGroup: true } })).map((a) => [a.id, a]));
  for (const id of animalIds) {
    const a = animals.get(id);
    if (!a) throw new DomainError("ANIMAL_NOT_FOUND", "Animal not found");
    if (a.status !== "ACTIVE") throw new DomainError("NOT_ACTIVE", `Animal ${a.tag} is not active`);
    if (a.verification !== "VERIFIED") throw new DomainError("ANIMAL_UNVERIFIED", `Animal ${a.tag} comes from a purchase that is not verified yet`);
    if (a.purchaseDate && date < a.purchaseDate) throw new DomainError("BEFORE_ARRIVAL", `Animal ${a.tag} arrived after this date`);
  }
  // Cost up to the day before the sale; costs from the sale day on stay with the animals still in the group
  // (the same cut-off as transfers, so group totals always equal the sum of their animals).
  const dayBefore = new Date(date.getTime() - 86_400_000);
  const costs = animalIds.length ? await animalTotalCosts(tx, animalIds, { asOf: dayBefore, includeUnverified: true }) : new Map();

  const priced = input.lines.map((l) => {
    if (l.kind === "LIVESTOCK") {
      const a = animals.get(l.animalId)!;
      let total: Decimal;
      if (l.price !== undefined) total = d(l.price);
      else if (l.pricePerKg !== undefined) {
        if (!l.weightKg) throw new DomainError("WEIGHT_REQUIRED", `Animal ${a.tag} needs a sale weight to be priced per kg`);
        total = roundMoney(d(l.weightKg).times(l.pricePerKg));
      } else throw new DomainError("PRICE_REQUIRED", `Enter a price for animal ${a.tag}`);
      return { line: l, total, description: `${a.tag}${l.weightKg ? ` · ${l.weightKg} kg` : ""}`, quantity: "1" };
    }
    const total = roundMoney(d(l.quantity).times(l.unitPrice));
    return { line: l, total, description: l.kind === "INVENTORY" ? "" : l.description, quantity: l.quantity };
  });
  const subtotal = sum(priced.map((p) => p.total));
  const discount = d(input.discount);
  if (discount.gt(subtotal)) throw new DomainError("NEGATIVE_TOTAL", "The discount is more than the sale");
  const total = subtotal.minus(discount);
  const discountShares = subtotal.gt(0) ? allocate(discount, priced.map((p) => p.total)) : priced.map(() => "0");

  const number = await nextNumber(tx, "SAL", date);
  const sale = await tx.sale.create({
    data: {
      number, customerId, saleDate: date, status: "POSTED", subtotal: money(subtotal), discount: money(discount), total: money(total),
      dueDate: input.dueDate ?? null, notes: input.notes ?? null, idempotencyKey: input.idempotencyKey ?? null, createdById: ctx.userId, postedAt: new Date(),
    },
  });

  const journal: DraftLine[] = [{ accountKey: "ACCOUNTS_RECEIVABLE", debit: total, customerId, memo: number }];
  const stockLines = priced.filter((p) => p.line.kind === "INVENTORY");
  const issued = stockLines.length
    ? (await postInventoryMovement(tx, {
        type: "SALE_ISSUE", date, sourceType: "SALE", sourceId: sale.id, notes: `Sale ${number}`, userId: ctx.userId,
        lines: stockLines.map((p) => { const l = p.line as z.output<typeof StockLine>; return { itemId: l.itemId, quantity: d(l.quantity).neg().toString() }; }),
      })).lines
    : [];
  const items = new Map((await tx.inventoryItem.findMany({ where: { id: { in: stockLines.map((p) => (p.line as z.output<typeof StockLine>).itemId) } } })).map((i) => [i.id, i]));

  let stockIdx = 0;
  for (const [i, p] of priced.entries()) {
    const net = p.total.minus(discountShares[i]);
    const l = p.line;
    if (l.kind === "LIVESTOCK") {
      const a = animals.get(l.animalId)!;
      const c = costs.get(a.id) ?? { total: d(a.purchasePrice) };
      const groupId = a.currentGroupId;
      const cc = groupId ? await groupCostCenterId(tx, groupId) : null;
      await tx.saleLine.create({ data: {
        saleId: sale.id, kind: "LIVESTOCK", animalId: a.id, costCenterId: cc, description: p.description, quantity: "1",
        weightKg: l.weightKg ?? null, pricePerKg: l.pricePerKg ?? null, unitPrice: money(p.total), lineTotal: money(p.total), costOfSales: money(c.total),
      } });
      journal.push({ accountKey: "REV_LIVESTOCK", credit: net, costCenterId: cc, customerId, memo: a.tag });
      journal.push({ accountKey: "COGS_LIVESTOCK", debit: c.total, costCenterId: cc, memo: a.tag });
      journal.push({ accountKey: "LIVESTOCK", credit: c.total, costCenterId: cc, memo: a.tag });
      // Animal leaves the herd; history stays.
      await tx.animalGroupMembership.updateMany({ where: { animalId: a.id, toDate: null }, data: { toDate: date, reason: `Sold ${number}` } });
      await tx.animal.update({ where: { id: a.id }, data: { status: "SOLD", statusDate: date, currentGroupId: null } });
      await tx.animalStatusEvent.create({ data: { animalId: a.id, status: "SOLD", eventDate: date, reason: `Sale ${number}`, sourceType: "SALE", sourceId: sale.id } });
      if (l.weightKg) {
        await tx.animalWeight.upsert({
          where: { animalId_weighDate: { animalId: a.id, weighDate: date } },
          create: { animalId: a.id, weighDate: date, weightKg: l.weightKg, method: "SCALE", verification: "VERIFIED", notes: `Sale ${number}`, createdById: ctx.userId },
          update: { weightKg: l.weightKg, notes: `Sale ${number}` },
        });
      }
    } else if (l.kind === "INVENTORY") {
      const mv = issued[stockIdx++];
      const cogs = mv.totalCost.neg();
      const item = items.get(l.itemId)!;
      await tx.saleLine.create({ data: {
        saleId: sale.id, kind: "INVENTORY", itemId: l.itemId, description: item.name, quantity: l.quantity, unitPrice: l.unitPrice,
        lineTotal: money(p.total), costOfSales: money(cogs),
      } });
      journal.push({ accountKey: REVENUE[l.revenue], credit: net, customerId, memo: item.name });
      journal.push({ accountKey: "COGS_INVENTORY", debit: cogs, memo: item.name });
      journal.push({ accountId: mv.inventoryAccountId, credit: cogs, memo: item.name });
    } else {
      await tx.saleLine.create({ data: { saleId: sale.id, kind: l.kind, description: l.description, quantity: l.quantity, unitPrice: l.unitPrice, lineTotal: money(p.total) } });
      journal.push({ accountKey: REVENUE[l.kind], credit: net, customerId, memo: l.description });
    }
  }

  const entry = await postJournalEntry(tx, { date, description: `Sale ${number}`, sourceType: "SALE", sourceId: sale.id, userId: ctx.userId, lines: journal });
  await tx.sale.update({ where: { id: sale.id }, data: { journalEntryId: entry.id } });

  if (input.receipt) {
    await recordPayment(tx, ctx, {
      direction: "IN", customerId, cashAccountId: input.receipt.cashAccountId, amount: input.receipt.amount, date,
      reference: input.receipt.reference, allocations: [{ saleId: sale.id, amount: input.receipt.amount }],
    });
  }
  await writeAudit(tx, { userId: ctx.userId, action: "post", entityType: "Sale", entityId: sale.id, after: { number, total: money(total), animals: animalIds.length } });
  await completeIdempotencyKey(tx, input.idempotencyKey, sale.id);
  return sale;
}
