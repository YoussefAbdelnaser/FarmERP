import "server-only";
import { prisma } from "@/core/db";
import { d, type Decimal } from "@/core/money";

export interface StatementRow { id: string; date: Date; number: string; description: string; debit: Decimal; credit: Decimal; balance: Decimal; verified: boolean; sourceType: string }

/**
 * Running statement of a supplier (positive balance = we owe them) or a customer (positive = they owe us),
 * read from the payables / receivables lines of the ledger. Unverified historical entries are shown and flagged.
 */
export async function partyStatement(party: { supplierId?: string; customerId?: string }): Promise<StatementRow[]> {
  const isSupplier = !!party.supplierId;
  const lines = await prisma.journalLine.findMany({
    where: {
      ...(isSupplier ? { supplierId: party.supplierId } : { customerId: party.customerId }),
      account: { systemKey: { in: isSupplier ? ["ACCOUNTS_PAYABLE", "SUPPLIER_ADVANCES"] : ["ACCOUNTS_RECEIVABLE", "CUSTOMER_ADVANCES"] } },
    },
    include: { entry: true },
    orderBy: [{ entry: { entryDate: "asc" } }, { entry: { createdAt: "asc" } }],
  });
  let bal = d(0);
  return lines.map((l) => {
    const delta = isSupplier ? d(l.credit).minus(d(l.debit)) : d(l.debit).minus(d(l.credit));
    bal = bal.plus(delta);
    return { id: l.id, date: l.entry.entryDate, number: l.entry.number, description: l.entry.description, debit: d(l.debit), credit: d(l.credit), balance: bal, verified: l.entry.verification === "VERIFIED", sourceType: l.entry.sourceType };
  });
}

export interface OpenDoc { id: string; number: string; date: Date; total: Decimal; paid: Decimal; open: Decimal; partyId: string; partyName: string; verified: boolean }

export async function openSales(customerId?: string): Promise<OpenDoc[]> {
  const sales = await prisma.sale.findMany({
    where: customerId ? { customerId } : {}, include: { customer: true, allocations: { select: { amount: true } } }, orderBy: { saleDate: "asc" },
  });
  return sales.map((s) => {
    const paid = s.allocations.reduce((a, x) => a.plus(d(x.amount)), d(0));
    return { id: s.id, number: s.number, date: s.saleDate, total: d(s.total), paid, open: d(s.total).minus(paid), partyId: s.customerId, partyName: s.customer.name, verified: true };
  }).filter((s) => s.open.gt(0));
}

export async function openPurchases(supplierId?: string): Promise<OpenDoc[]> {
  const rows = await prisma.purchase.findMany({
    where: supplierId ? { supplierId } : {}, include: { supplier: true, allocations: { select: { amount: true } } }, orderBy: { purchaseDate: "asc" },
  });
  return rows.map((s) => {
    const paid = s.allocations.reduce((a, x) => a.plus(d(x.amount)), d(0));
    return { id: s.id, number: s.number, date: s.purchaseDate, total: d(s.total), paid, open: d(s.total).minus(paid), partyId: s.supplierId, partyName: s.supplier.name, verified: s.verification === "VERIFIED" };
  }).filter((s) => s.open.gt(0));
}

/** Money accounts with their balance (all entries, unverified included and counted separately). */
export async function moneyAccounts() {
  const accounts = await prisma.cashAccount.findMany({ where: { isActive: true }, orderBy: { createdAt: "asc" } });
  const sums = await prisma.journalLine.groupBy({ by: ["accountId"], where: { accountId: { in: accounts.map((a) => a.accountId) }, entry: { verification: "VERIFIED" } }, _sum: { debit: true, credit: true } });
  const map = new Map(sums.map((s) => [s.accountId, d(s._sum.debit).minus(d(s._sum.credit))]));
  return accounts.map((a) => ({ id: a.id, name: a.name, kind: a.kind, details: a.details, accountId: a.accountId, balance: map.get(a.accountId) ?? d(0) }));
}

export async function moneyStatement(cashAccountId: string) {
  const acc = await prisma.cashAccount.findUnique({ where: { id: cashAccountId } });
  if (!acc) return null;
  const lines = await prisma.journalLine.findMany({
    where: { accountId: acc.accountId }, include: { entry: true }, orderBy: [{ entry: { entryDate: "asc" } }, { entry: { createdAt: "asc" } }],
  });
  let bal = d(0);
  const rows = lines.map((l) => {
    if (l.entry.verification === "VERIFIED") bal = bal.plus(d(l.debit)).minus(d(l.credit));
    return { id: l.id, date: l.entry.entryDate, number: l.entry.number, description: l.entry.description, in: d(l.debit), out: d(l.credit), balance: bal, verified: l.entry.verification === "VERIFIED" };
  });
  return { account: acc, rows };
}

export async function partyBalances(kind: "supplier" | "customer") {
  const keys = kind === "supplier" ? ["ACCOUNTS_PAYABLE", "SUPPLIER_ADVANCES"] : ["ACCOUNTS_RECEIVABLE", "CUSTOMER_ADVANCES"];
  const field = kind === "supplier" ? "supplierId" : "customerId";
  const sums = await prisma.journalLine.groupBy({ by: [field], where: { account: { systemKey: { in: keys } }, [field]: { not: null } }, _sum: { debit: true, credit: true } });
  return new Map(sums.map((s) => {
    const net = d(s._sum.debit).minus(d(s._sum.credit));
    return [(s as Record<string, unknown>)[field] as string, kind === "supplier" ? net.neg() : net];
  }));
}
