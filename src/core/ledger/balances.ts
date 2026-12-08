import type { Tx } from "../db";
import { prisma } from "../db";
import { d, type Decimal } from "../money";
import type { AccountType } from "@/generated/prisma/enums";

type Client = Tx | typeof prisma;

/** Assets and expenses carry debit balances; liabilities, equity and revenue carry credit balances. */
export const isDebitNormal = (type: AccountType) => type === "ASSET" || type === "EXPENSE";

export interface BalanceFilter {
  from?: Date;
  to?: Date;
  /** Include entries still awaiting verification (excluded from official reports by default). */
  includeUnverified?: boolean;
}

function entryWhere(f: BalanceFilter) {
  return {
    entryDate: { gte: f.from, lte: f.to },
    ...(f.includeUnverified ? {} : { verification: "VERIFIED" as const }),
  };
}

/** Net balance of one account in its normal direction. */
export async function accountBalance(db: Client, accountId: string, f: BalanceFilter = {}): Promise<Decimal> {
  const account = await db.account.findUniqueOrThrow({ where: { id: accountId }, select: { type: true } });
  const agg = await db.journalLine.aggregate({
    where: { accountId, entry: entryWhere(f) },
    _sum: { debit: true, credit: true },
  });
  const net = d(agg._sum.debit).minus(d(agg._sum.credit));
  return isDebitNormal(account.type) ? net : net.neg();
}

/** What a supplier is owed (positive = we owe them). */
export async function supplierBalance(db: Client, supplierId: string, f: BalanceFilter = {}): Promise<Decimal> {
  const agg = await db.journalLine.aggregate({
    where: { supplierId, account: { systemKey: { in: ["ACCOUNTS_PAYABLE", "SUPPLIER_ADVANCES"] } }, entry: entryWhere(f) },
    _sum: { debit: true, credit: true },
  });
  return d(agg._sum.credit).minus(d(agg._sum.debit));
}

/** What a customer owes us (positive = receivable). */
export async function customerBalance(db: Client, customerId: string, f: BalanceFilter = {}): Promise<Decimal> {
  const agg = await db.journalLine.aggregate({
    where: { customerId, account: { systemKey: { in: ["ACCOUNTS_RECEIVABLE", "CUSTOMER_ADVANCES"] } }, entry: entryWhere(f) },
    _sum: { debit: true, credit: true },
  });
  return d(agg._sum.debit).minus(d(agg._sum.credit));
}

/** Accumulated cost booked to a cost centre (debits minus credits), optionally limited to some accounts. */
export async function costCenterTotal(db: Client, costCenterId: string, f: BalanceFilter & { accountKeys?: string[] } = {}): Promise<Decimal> {
  const agg = await db.journalLine.aggregate({
    where: {
      costCenterId,
      entry: entryWhere(f),
      ...(f.accountKeys ? { account: { systemKey: { in: f.accountKeys } } } : {}),
    },
    _sum: { debit: true, credit: true },
  });
  return d(agg._sum.debit).minus(d(agg._sum.credit));
}

/** Trial balance: every account with its debit/credit totals. Debits always equal credits. */
export async function trialBalance(db: Client, f: BalanceFilter = {}) {
  const grouped = await db.journalLine.groupBy({
    by: ["accountId"],
    where: { entry: entryWhere(f) },
    _sum: { debit: true, credit: true },
  });
  const accounts = await db.account.findMany({ where: { id: { in: grouped.map((g) => g.accountId) } } });
  const byId = new Map(accounts.map((a) => [a.id, a]));
  return grouped
    .map((g) => {
      const a = byId.get(g.accountId)!;
      const debit = d(g._sum.debit), credit = d(g._sum.credit);
      const net = debit.minus(credit);
      return { account: a, debit, credit, balance: isDebitNormal(a.type) ? net : net.neg() };
    })
    .sort((x, y) => x.account.code.localeCompare(y.account.code));
}
