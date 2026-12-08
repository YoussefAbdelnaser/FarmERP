import { z } from "zod";
import type { Tx } from "@/core/db";
import { DomainError } from "@/core/errors";
import { money } from "@/core/money";
import { nextNumber } from "@/core/sequence";
import { writeAudit } from "@/core/audit";
import { claimIdempotencyKey, completeIdempotencyKey } from "@/core/idempotency";
import { postJournalEntry } from "@/core/ledger/post";
import { todayCairo } from "@/core/dates";
import { groupCostCenterId } from "../shared/cost-centers";
import type { ServiceContext } from "../shared/context";
import { zDate, zDecimal, zId, zOptText } from "../shared/schemas";

/**
 * Direct expenses (machinery hire, fuel, electricity, transport, vet visits...). Paid now from a money
 * account, or owed to a supplier. An expense charged to an animal group is capitalised into that
 * group's livestock cost (like feed) instead of hitting profit now; it reaches profit when the animals are sold.
 */
export const ExpenseInput = z.object({
  date: zDate,
  categoryId: zId,
  description: z.string().trim().min(2).max(300),
  amount: zDecimal({ dp: 2, positive: true }),
  cashAccountId: zId.optional(),
  supplierId: zId.optional(),
  recipientName: zOptText(120),
  groupId: zId.optional(),
  notes: zOptText(1000),
  idempotencyKey: z.string().max(100).optional(),
}).refine((v) => !!v.cashAccountId !== !!v.supplierId, { message: "pay_now_or_supplier", path: ["cashAccountId"] });

export async function recordExpense(tx: Tx, ctx: ServiceContext, raw: z.input<typeof ExpenseInput>) {
  const e = ExpenseInput.parse(raw);
  const claim = await claimIdempotencyKey(tx, e.idempotencyKey, "expense");
  if (claim.duplicate) return tx.expense.findUniqueOrThrow({ where: { id: claim.resultId! } });
  if (e.date > todayCairo()) throw new DomainError("FUTURE_DATE", "The date is in the future");
  const cat = await tx.expenseCategory.findFirst({ where: { id: e.categoryId, deletedAt: null }, include: { account: true } });
  if (!cat) throw new DomainError("CATEGORY_NOT_FOUND", "Expense category not found");
  const capitalised = !!e.groupId || cat.account.systemKey === "LIVESTOCK";
  if (capitalised && !e.groupId) throw new DomainError("GROUP_REQUIRED", "Choose the animal group this cost belongs to");
  const cc = e.groupId ? await groupCostCenterId(tx, e.groupId) : null;
  const cash = e.cashAccountId ? await tx.cashAccount.findUnique({ where: { id: e.cashAccountId } }) : null;
  if (e.cashAccountId && (!cash || !cash.isActive)) throw new DomainError("CASH_ACCOUNT_NOT_FOUND", "Money account not found");

  const number = await nextNumber(tx, "EXP", e.date);
  const expense = await tx.expense.create({ data: {
    number, expenseDate: e.date, categoryId: cat.id, description: e.description, amount: money(e.amount), cashAccountId: cash?.id ?? null,
    supplierId: e.supplierId ?? null, recipientName: e.recipientName ?? null, costCenterId: cc, notes: e.notes ?? null, status: "POSTED",
    idempotencyKey: e.idempotencyKey ?? null, createdById: ctx.userId,
  } });
  const entry = await postJournalEntry(tx, {
    date: e.date, description: `Expense ${number}: ${e.description}`, sourceType: "EXPENSE", sourceId: expense.id, userId: ctx.userId,
    lines: [
      capitalised ? { accountKey: "LIVESTOCK", debit: e.amount, costCenterId: cc, memo: e.description } : { accountId: cat.accountId, debit: e.amount, costCenterId: cc, memo: e.description },
      cash ? { accountId: cash.accountId, credit: e.amount, memo: number } : { accountKey: "ACCOUNTS_PAYABLE", credit: e.amount, supplierId: e.supplierId, memo: number },
    ],
  });
  await tx.expense.update({ where: { id: expense.id }, data: { journalEntryId: entry.id } });
  await writeAudit(tx, { userId: ctx.userId, action: "post", entityType: "Expense", entityId: expense.id, after: { number, amount: money(e.amount), category: cat.key } });
  await completeIdempotencyKey(tx, e.idempotencyKey, expense.id);
  return expense;
}

/**
 * Money movements that are not sales, purchases or expenses:
 *  - TRANSFER between two money accounts (e.g. bank -> cash box, cash -> Vodafone Cash);
 *  - OPENING balance of a money account on the records start date;
 *  - CAPITAL put in by the owner, or DRAWING taken out by the owner.
 */
export const MoneyMoveInput = z.object({
  kind: z.enum(["TRANSFER", "OPENING", "CAPITAL", "DRAWING"]),
  date: zDate,
  amount: zDecimal({ dp: 2, positive: true }),
  fromAccountId: zId.optional(),
  toAccountId: zId.optional(),
  reference: zOptText(120),
});

export async function recordMoneyMove(tx: Tx, ctx: ServiceContext, raw: z.input<typeof MoneyMoveInput>) {
  const m = MoneyMoveInput.parse(raw);
  if (m.date > todayCairo()) throw new DomainError("FUTURE_DATE", "The date is in the future");
  const get = async (id?: string) => {
    if (!id) throw new DomainError("CASH_ACCOUNT_NOT_FOUND", "Choose a money account");
    const c = await tx.cashAccount.findUnique({ where: { id } });
    if (!c || !c.isActive) throw new DomainError("CASH_ACCOUNT_NOT_FOUND", "Money account not found");
    return c;
  };
  let lines;
  let label: string;
  if (m.kind === "TRANSFER") {
    const [from, to] = [await get(m.fromAccountId), await get(m.toAccountId)];
    if (from.id === to.id) throw new DomainError("SAME_ACCOUNT", "Choose two different accounts");
    lines = [{ accountId: to.accountId, debit: m.amount }, { accountId: from.accountId, credit: m.amount }];
    label = `Transfer ${from.name} → ${to.name}`;
  } else if (m.kind === "DRAWING") {
    const from = await get(m.fromAccountId);
    lines = [{ accountKey: "OWNER_DRAWINGS", debit: m.amount }, { accountId: from.accountId, credit: m.amount }];
    label = `Owner drawing from ${from.name}`;
  } else {
    const to = await get(m.toAccountId);
    lines = [{ accountId: to.accountId, debit: m.amount }, { accountKey: m.kind === "OPENING" ? "OPENING_EQUITY" : "OWNER_CAPITAL", credit: m.amount }];
    label = m.kind === "OPENING" ? `Opening balance ${to.name}` : `Owner capital into ${to.name}`;
  }
  const entry = await postJournalEntry(tx, {
    date: m.date, description: m.reference ? `${label} (${m.reference})` : label,
    sourceType: m.kind === "OPENING" ? "OPENING_BALANCE" : "MANUAL_JOURNAL", userId: ctx.userId, lines,
  });
  await writeAudit(tx, { userId: ctx.userId, action: "post", entityType: "JournalEntry", entityId: entry.id, after: { kind: m.kind, amount: money(m.amount) } });
  return entry;
}

