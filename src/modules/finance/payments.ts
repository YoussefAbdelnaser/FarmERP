import { z } from "zod";
import type { Tx } from "@/core/db";
import { DomainError } from "@/core/errors";
import { d, money, sum } from "@/core/money";
import { nextNumber } from "@/core/sequence";
import { writeAudit } from "@/core/audit";
import { claimIdempotencyKey, completeIdempotencyKey } from "@/core/idempotency";
import { postJournalEntry } from "@/core/ledger/post";
import { todayCairo } from "@/core/dates";
import type { ServiceContext } from "../shared/context";
import { zDate, zDecimal, zId, zOptText } from "../shared/schemas";

/**
 * Money received from customers (IN) or paid to suppliers (OUT), through cash, bank, InstaPay or
 * Vodafone Cash. A payment can settle several invoices at once or part of one; any amount not
 * matched to an invoice stays on the party's balance (an advance).
 */
export const PaymentInput = z.object({
  direction: z.enum(["IN", "OUT"]),
  customerId: zId.optional(),
  supplierId: zId.optional(),
  cashAccountId: zId,
  amount: zDecimal({ dp: 2, positive: true }),
  date: zDate,
  reference: zOptText(60),
  notes: zOptText(500),
  allocations: z.array(z.object({ saleId: zId.optional(), purchaseId: zId.optional(), amount: zDecimal({ dp: 2, positive: true }) })).max(200).default([]),
  verification: z.enum(["VERIFIED", "UNVERIFIED"]).default("VERIFIED"),
  idempotencyKey: z.string().max(100).optional(),
}).refine((v) => (v.direction === "IN" ? !!v.customerId && !v.supplierId : !!v.supplierId && !v.customerId), { message: "party_required", path: ["customerId"] });

/** Unpaid amount of each sale / purchase (total minus payments allocated to it). */
export async function outstandingSales(tx: Tx, ids: string[]) {
  const [sales, alloc] = await Promise.all([
    tx.sale.findMany({ where: { id: { in: ids } }, select: { id: true, total: true, customerId: true, number: true } }),
    tx.paymentAllocation.groupBy({ by: ["saleId"], where: { saleId: { in: ids } }, _sum: { amount: true } }),
  ]);
  const paid = new Map(alloc.map((a) => [a.saleId!, d(a._sum.amount)]));
  return new Map(sales.map((s) => [s.id, { ...s, open: d(s.total).minus(paid.get(s.id) ?? 0) }]));
}
export async function outstandingPurchases(tx: Tx, ids: string[]) {
  const [rows, alloc] = await Promise.all([
    tx.purchase.findMany({ where: { id: { in: ids } }, select: { id: true, total: true, supplierId: true, number: true, verification: true } }),
    tx.paymentAllocation.groupBy({ by: ["purchaseId"], where: { purchaseId: { in: ids } }, _sum: { amount: true } }),
  ]);
  const paid = new Map(alloc.map((a) => [a.purchaseId!, d(a._sum.amount)]));
  return new Map(rows.map((s) => [s.id, { ...s, open: d(s.total).minus(paid.get(s.id) ?? 0) }]));
}

export async function recordPayment(tx: Tx, ctx: ServiceContext, raw: z.input<typeof PaymentInput>) {
  const p = PaymentInput.parse(raw);
  const claim = await claimIdempotencyKey(tx, p.idempotencyKey, "payment");
  if (claim.duplicate) return tx.payment.findUniqueOrThrow({ where: { id: claim.resultId! } });
  if (p.date > todayCairo()) throw new DomainError("FUTURE_DATE", "The payment date is in the future");
  const cash = await tx.cashAccount.findUnique({ where: { id: p.cashAccountId } });
  if (!cash || !cash.isActive) throw new DomainError("CASH_ACCOUNT_NOT_FOUND", "Money account not found");

  let verification = p.verification;
  const allocated = sum(p.allocations.map((a) => a.amount));
  if (allocated.gt(p.amount)) throw new DomainError("OVERALLOCATED", "More is matched to invoices than the payment amount");
  if (p.direction === "IN") {
    const open = await outstandingSales(tx, p.allocations.map((a) => a.saleId!).filter(Boolean));
    for (const a of p.allocations) {
      const s = a.saleId ? open.get(a.saleId) : undefined;
      if (!s || s.customerId !== p.customerId) throw new DomainError("INVOICE_NOT_FOUND", "Sale not found for this customer");
      if (d(a.amount).gt(s.open)) throw new DomainError("OVERPAYMENT", `More than the ${money(s.open)} still due on ${s.number}`);
    }
  } else {
    const open = await outstandingPurchases(tx, p.allocations.map((a) => a.purchaseId!).filter(Boolean));
    for (const a of p.allocations) {
      const s = a.purchaseId ? open.get(a.purchaseId) : undefined;
      if (!s || s.supplierId !== p.supplierId) throw new DomainError("INVOICE_NOT_FOUND", "Purchase not found for this supplier");
      if (d(a.amount).gt(s.open)) throw new DomainError("OVERPAYMENT", `More than the ${money(s.open)} still due on ${s.number}`);
      // Paying a purchase still awaiting verification stays out of official figures with it, until it is verified.
      if (s.verification === "UNVERIFIED") verification = "UNVERIFIED";
    }
  }

  const number = await nextNumber(tx, p.direction === "IN" ? "REC" : "PAY", p.date);
  const payment = await tx.payment.create({
    data: {
      number, direction: p.direction, paymentDate: p.date, partyType: p.direction === "IN" ? "CUSTOMER" : "SUPPLIER",
      customerId: p.customerId ?? null, supplierId: p.supplierId ?? null, cashAccountId: cash.id, amount: money(p.amount),
      reference: p.reference ?? null, notes: p.notes ?? null, idempotencyKey: p.idempotencyKey ?? null, createdById: ctx.userId,
      allocations: { create: p.allocations.map((a) => ({ saleId: a.saleId ?? null, purchaseId: a.purchaseId ?? null, amount: money(a.amount) })) },
    },
  });
  const lines = p.direction === "IN"
    ? [{ accountId: cash.accountId, debit: p.amount, memo: number }, { accountKey: "ACCOUNTS_RECEIVABLE", credit: p.amount, customerId: p.customerId, memo: number }]
    : [{ accountKey: "ACCOUNTS_PAYABLE", debit: p.amount, supplierId: p.supplierId, memo: number }, { accountId: cash.accountId, credit: p.amount, memo: number }];
  const entry = await postJournalEntry(tx, {
    date: p.date, description: `${p.direction === "IN" ? "Receipt" : "Payment"} ${number}`, sourceType: "PAYMENT", sourceId: payment.id,
    userId: ctx.userId, verification, lines,
  });
  await tx.payment.update({ where: { id: payment.id }, data: { journalEntryId: entry.id } });
  await writeAudit(tx, { userId: ctx.userId, action: "post", entityType: "Payment", entityId: payment.id, after: { number, amount: money(p.amount), direction: p.direction } });
  await completeIdempotencyKey(tx, p.idempotencyKey, payment.id);
  return payment;
}
