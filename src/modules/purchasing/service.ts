import { z } from "zod";
import type { Tx } from "@/core/db";
import { DomainError } from "@/core/errors";
import { d, money, cost, qty, roundMoney, sum, type Decimal } from "@/core/money";
import { nextNumber } from "@/core/sequence";
import { writeAudit } from "@/core/audit";
import { claimIdempotencyKey, completeIdempotencyKey } from "@/core/idempotency";
import { allocate } from "@/core/ledger/validate";
import { postJournalEntry } from "@/core/ledger/post";
import type { DraftLine } from "@/core/ledger/validate";
import { postInventoryMovement } from "@/core/inventory/engine";
import { groupCostCenterId } from "../shared/cost-centers";
import { recordPayment } from "../finance/payments";
import type { ServiceContext } from "../shared/context";
import { zDate, zDecimal, zId, zInt, zOptText } from "../shared/schemas";

/**
 * Purchase workflow (section 19 of the spec): one atomic transaction that
 * creates the purchase, receives stock at landed cost, registers purchased animals
 * in their batch, posts the journal entry (asset / payable) and, optionally, the payment.
 * Purchases are never expensed: stock and livestock are assets until consumed or sold.
 */
const InventoryLine = z.object({
  kind: z.literal("INVENTORY"),
  itemId: zId,
  quantity: zDecimal({ dp: 3, positive: true }),
  unitPrice: zDecimal({ dp: 4, min0: true }),
  discount: zDecimal({ dp: 2, min0: true }).default("0"),
});

const AnimalInput = z.object({
  tag: z.string().trim().min(1).max(40),
  breedId: zId.optional(),
  sex: z.enum(["MALE", "FEMALE"]),
  birthDate: zDate.optional(),
  estimatedAgeMonths: zInt({ min: 0, max: 400 }),
  weightKg: zDecimal({ dp: 3, positive: true }).optional(),
  /** Individual price if known; otherwise the line total is split equally per head. */
  price: zDecimal({ dp: 2, min0: true }).optional(),
  notes: zOptText(),
});

const LivestockLine = z.object({
  kind: z.literal("LIVESTOCK"),
  groupId: zId.optional(),
  newGroup: z.object({
    code: z.string().trim().min(1).max(30),
    name: z.string().trim().min(1).max(100),
    speciesId: zId,
    projectedSaleDate: zDate.optional(),
    expectedPricePerKg: zDecimal({ dp: 4, min0: true }).optional(),
  }).optional(),
  description: z.string().trim().max(200).optional(),
  /** Price for the whole lot; or leave empty and give each animal a price. */
  lotPrice: zDecimal({ dp: 2, min0: true }).optional(),
  /** Bought by live weight: each animal's price = its arrival weight × this price per kg. */
  pricePerKg: zDecimal({ dp: 4, positive: true }).optional(),
  animals: z.array(AnimalInput).min(1).max(500),
});

export const PurchaseInput = z.object({
  supplierId: zId.optional(),
  newSupplierName: z.string().trim().min(1).max(120).optional(),
  purchaseDate: zDate,
  supplierInvoiceNo: zOptText(60),
  discount: zDecimal({ dp: 2, min0: true }).default("0"),
  additionalCosts: zDecimal({ dp: 2, min0: true }).default("0"),
  dueDate: zDate.optional(),
  notes: zOptText(1000),
  /** Historical records awaiting the owner's verification stay out of official reports. */
  historical: z.boolean().default(false),
  payment: z.object({ cashAccountId: zId, amount: zDecimal({ dp: 2, positive: true }), reference: zOptText(60) }).optional(),
  lines: z.array(z.discriminatedUnion("kind", [InventoryLine, LivestockLine])).min(1).max(200),
  idempotencyKey: z.string().max(100).optional(),
}).refine((v) => v.supplierId || v.newSupplierName, { message: "supplier_required", path: ["supplierId"] });

export type PurchaseInputT = z.input<typeof PurchaseInput>;

async function resolveSupplier(tx: Tx, input: z.output<typeof PurchaseInput>): Promise<string> {
  if (input.supplierId) {
    const s = await tx.supplier.findUnique({ where: { id: input.supplierId } });
    if (!s || s.deletedAt) throw new DomainError("SUPPLIER_NOT_FOUND", "Supplier not found");
    return s.id;
  }
  const name = input.newSupplierName!;
  const existing = await tx.supplier.findFirst({ where: { name: { equals: name, mode: "insensitive" }, deletedAt: null } });
  if (existing) return existing.id;
  const code = await nextNumber(tx, "SUP", input.purchaseDate);
  return (await tx.supplier.create({ data: { code, name } })).id;
}

function lineGross(line: { kind: string } & Record<string, unknown>): Decimal {
  if (line.kind === "INVENTORY") {
    const l = line as z.output<typeof InventoryLine>;
    return roundMoney(d(l.quantity).times(l.unitPrice)).minus(l.discount);
  }
  const l = line as z.output<typeof LivestockLine>;
  if (l.lotPrice !== undefined) return d(l.lotPrice);
  if (l.animals.every((a) => a.price !== undefined)) return sum(l.animals.map((a) => a.price!));
  throw new DomainError("PRICE_REQUIRED", "Enter a price for the whole lot or for every animal");
}

export async function recordPurchase(tx: Tx, ctx: ServiceContext, raw: PurchaseInputT) {
  const input = PurchaseInput.parse(raw);
  for (const line of input.lines) {
    if (line.kind !== "LIVESTOCK" || line.pricePerKg === undefined) continue;
    if (line.lotPrice !== undefined) throw new DomainError("PRICE_REQUIRED", "Use either a lot price or a price per kg, not both");
    for (const a of line.animals) {
      if (!a.weightKg) throw new DomainError("WEIGHT_REQUIRED", `Animal ${a.tag} needs an arrival weight to be priced per kg`);
      a.price = money(d(a.weightKg).times(line.pricePerKg));
    }
    line.description ??= `Live weight at ${line.pricePerKg} EGP/kg`;
  }
  const claim = await claimIdempotencyKey(tx, input.idempotencyKey, "purchase");
  if (claim.duplicate) return tx.purchase.findUniqueOrThrow({ where: { id: claim.resultId! } });

  const supplierId = await resolveSupplier(tx, input);
  if (input.supplierInvoiceNo) {
    const dup = await tx.purchase.findFirst({ where: { supplierId, supplierInvoiceNo: input.supplierInvoiceNo } });
    if (dup) throw new DomainError("DUPLICATE_INVOICE", `Invoice ${input.supplierInvoiceNo} from this supplier is already recorded (${dup.number})`);
  }

  // Line totals and landed cost: header discount and extra costs are spread by line value.
  const gross = input.lines.map((l) => roundMoney(lineGross(l)));
  if (gross.some((g) => g.isNegative())) throw new DomainError("NEGATIVE_LINE", "A line discount is larger than the line");
  const subtotal = sum(gross);
  const total = subtotal.minus(input.discount).plus(input.additionalCosts);
  if (total.isNegative()) throw new DomainError("NEGATIVE_TOTAL", "Discount is larger than the purchase");
  const adjust = d(input.additionalCosts).minus(input.discount);
  const shares = subtotal.isZero() ? gross.map(() => "0.00") : allocate(adjust, gross);
  const landed = gross.map((g, i) => g.plus(shares[i]));

  const verification = input.historical ? "UNVERIFIED" as const : "VERIFIED" as const;
  const number = await nextNumber(tx, "PUR", input.purchaseDate);
  const purchase = await tx.purchase.create({
    data: {
      number, supplierId, purchaseDate: input.purchaseDate, supplierInvoiceNo: input.supplierInvoiceNo ?? null,
      status: "POSTED", subtotal: money(subtotal), discount: money(input.discount), additionalCosts: money(input.additionalCosts),
      total: money(total), dueDate: input.dueDate ?? null, notes: input.notes ?? null, verification,
      idempotencyKey: input.idempotencyKey ?? null, createdById: ctx.userId, postedAt: new Date(),
    },
  });

  const journal: DraftLine[] = [];
  const receipts: { itemId: string; quantity: string; unitCost: Decimal }[] = [];
  const createdAnimals: string[] = [];

  for (const [i, line] of input.lines.entries()) {
    if (line.kind === "INVENTORY") {
      const item = await tx.inventoryItem.findUnique({ where: { id: line.itemId }, include: { category: true } });
      if (!item || item.deletedAt) throw new DomainError("ITEM_NOT_FOUND", "Inventory item not found");
      await tx.purchaseLine.create({
        data: {
          purchaseId: purchase.id, kind: "INVENTORY", itemId: item.id, description: item.name,
          quantity: qty(line.quantity), unitPrice: cost(line.unitPrice), discount: money(line.discount),
          lineTotal: money(gross[i]), landedCost: money(landed[i]),
        },
      });
      // Unrounded landed unit cost so quantity × unit cost reproduces the landed total exactly.
      receipts.push({ itemId: item.id, quantity: line.quantity, unitCost: landed[i].div(line.quantity) });
      await tx.inventoryItem.update({ where: { id: item.id }, data: { lastPurchasePrice: cost(landed[i].div(line.quantity)) } });
      journal.push({ accountId: item.category.inventoryAccountId, debit: landed[i], memo: item.name });
      continue;
    }

    // Livestock: batch, animals, arrival weights, acquisition cost per head.
    let groupId = line.groupId;
    if (!groupId) {
      if (!line.newGroup) throw new DomainError("GROUP_REQUIRED", "Choose a livestock group or create a new one");
      const g = await tx.animalGroup.create({
        data: {
          code: line.newGroup.code, name: line.newGroup.name, speciesId: line.newGroup.speciesId,
          startDate: input.purchaseDate, projectedSaleDate: line.newGroup.projectedSaleDate ?? null,
          expectedPricePerKg: line.newGroup.expectedPricePerKg ? cost(line.newGroup.expectedPricePerKg) : null,
        },
      });
      groupId = g.id;
    }
    const group = await tx.animalGroup.findUniqueOrThrow({ where: { id: groupId } });
    if (group.status !== "ACTIVE") throw new DomainError("GROUP_CLOSED", `Group ${group.code} is closed`);
    const costCenterId = await groupCostCenterId(tx, group.id);

    const head = line.animals.length;
    const pl = await tx.purchaseLine.create({
      data: {
        purchaseId: purchase.id, kind: "LIVESTOCK", costCenterId,
        description: line.description ?? `${head} head - ${group.name}`,
        quantity: qty(head), unitPrice: cost(gross[i].div(head)), lineTotal: money(gross[i]), landedCost: money(landed[i]),
      },
    });

    const priceWeights = line.lotPrice === undefined && line.animals.every((a) => a.price !== undefined && d(a.price).gt(0))
      ? line.animals.map((a) => a.price!)
      : line.animals.map(() => 1);
    const perHead = allocate(landed[i], priceWeights);

    for (const [k, a] of line.animals.entries()) {
      const clash = await tx.animal.findFirst({ where: { speciesId: group.speciesId, tag: a.tag, deletedAt: null } });
      if (clash) throw new DomainError("DUPLICATE_TAG", `Ear tag ${a.tag} is already used`, { tag: a.tag });
      const animal = await tx.animal.create({
        data: {
          tag: a.tag, speciesId: group.speciesId, breedId: a.breedId ?? null, sex: a.sex,
          birthDate: a.birthDate ?? null, estimatedAgeMonths: a.estimatedAgeMonths ?? null,
          purchaseDate: input.purchaseDate, purchaseWeightKg: a.weightKg ? qty(a.weightKg) : null,
          purchasePrice: perHead[k], supplierId, purchaseLineId: pl.id, currentGroupId: group.id,
          status: "ACTIVE", statusDate: input.purchaseDate, verification, notes: a.notes ?? null,
        },
      });
      await tx.animalGroupMembership.create({
        data: { animalId: animal.id, groupId: group.id, fromDate: input.purchaseDate, reason: `Purchase ${number}` },
      });
      await tx.animalStatusEvent.create({
        data: { animalId: animal.id, status: "ACTIVE", eventDate: input.purchaseDate, reason: "Purchased", sourceType: "PURCHASE", sourceId: purchase.id },
      });
      if (a.weightKg) {
        await tx.animalWeight.create({
          data: { animalId: animal.id, weighDate: input.purchaseDate, weightKg: qty(a.weightKg), method: "SCALE", isArrival: true, verification, createdById: ctx.userId },
        });
      }
      createdAnimals.push(animal.id);
    }
    journal.push({ accountKey: "LIVESTOCK", debit: landed[i], costCenterId, memo: `${head} head ${group.code}` });
  }

  if (receipts.length > 0) {
    await postInventoryMovement(tx, {
      type: "PURCHASE_RECEIPT", date: input.purchaseDate, sourceType: "PURCHASE", sourceId: purchase.id,
      notes: number, userId: ctx.userId, lines: receipts,
    });
  }

  journal.push({ accountKey: "ACCOUNTS_PAYABLE", credit: total, supplierId, memo: number });
  const entry = await postJournalEntry(tx, {
    date: input.purchaseDate, description: `Purchase ${number}`, sourceType: "PURCHASE", sourceId: purchase.id,
    userId: ctx.userId, verification, lines: journal,
  });
  await tx.purchase.update({ where: { id: purchase.id }, data: { journalEntryId: entry.id } });

  if (input.payment) {
    if (d(input.payment.amount).gt(total)) throw new DomainError("OVERPAYMENT", "Payment is larger than the purchase total");
    await paySupplier(tx, ctx, {
      supplierId, cashAccountId: input.payment.cashAccountId, amount: input.payment.amount, date: input.purchaseDate,
      reference: input.payment.reference, allocations: [{ purchaseId: purchase.id, amount: input.payment.amount }], verification,
    });
  }

  await writeAudit(tx, { userId: ctx.userId, action: "post", entityType: "Purchase", entityId: purchase.id,
    after: { number, total: money(total), animals: createdAnimals.length, historical: input.historical } });
  await completeIdempotencyKey(tx, input.idempotencyKey, purchase.id);
  return purchase;
}

/** Pay a supplier from a cash/bank/wallet account, optionally against specific purchases. */
export async function paySupplier(tx: Tx, ctx: ServiceContext, p: {
  supplierId: string; cashAccountId: string; amount: string; date: Date; reference?: string;
  allocations?: { purchaseId: string; amount: string }[]; verification?: "VERIFIED" | "UNVERIFIED";
}) {
  return recordPayment(tx, ctx, { direction: "OUT", supplierId: p.supplierId, cashAccountId: p.cashAccountId, amount: p.amount, date: p.date,
    reference: p.reference, allocations: p.allocations ?? [], verification: p.verification ?? "VERIFIED" });
}

/** Owner confirms a historical purchase: it and everything it created join the official figures. */
export async function verifyPurchase(tx: Tx, ctx: ServiceContext, purchaseId: string) {
  const p = await tx.purchase.findUniqueOrThrow({ where: { id: purchaseId }, include: { lines: { include: { animals: true } }, allocations: true } });
  if (p.verification === "VERIFIED") return p;
  const animalIds = p.lines.flatMap((l) => l.animals.map((a) => a.id));
  const paymentIds = p.allocations.map((a) => a.paymentId);
  const payments = await tx.payment.findMany({ where: { id: { in: paymentIds } }, select: { journalEntryId: true } });
  const entryIds = [p.journalEntryId, ...payments.map((x) => x.journalEntryId)].filter((x): x is string => !!x);
  await tx.journalEntry.updateMany({ where: { id: { in: entryIds } }, data: { verification: "VERIFIED" } });
  await tx.animal.updateMany({ where: { id: { in: animalIds } }, data: { verification: "VERIFIED" } });
  await tx.animalWeight.updateMany({ where: { animalId: { in: animalIds }, isArrival: true }, data: { verification: "VERIFIED" } });
  const updated = await tx.purchase.update({ where: { id: p.id }, data: { verification: "VERIFIED" } });
  await writeAudit(tx, { userId: ctx.userId, action: "verify", entityType: "Purchase", entityId: p.id });
  return updated;
}
