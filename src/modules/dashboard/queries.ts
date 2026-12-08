import "server-only";
import { prisma } from "@/core/db";
import { d, type Decimal } from "@/core/money";
import { todayCairo } from "@/core/dates";

/**
 * Dashboard figures, read straight from the ledger and stock tables (never from cached totals).
 * Only VERIFIED journal entries count; unverified historical data is reported separately.
 */
const VERIFIED = { verification: "VERIFIED" as const };

async function balanceBySystemKeys(keys: string[], creditNormal = false): Promise<Decimal> {
  const agg = await prisma.journalLine.aggregate({
    where: { account: { systemKey: { in: keys } }, entry: VERIFIED },
    _sum: { debit: true, credit: true },
  });
  const net = d(agg._sum.debit).minus(d(agg._sum.credit));
  return creditNormal ? net.neg() : net;
}

export interface MonthPoint { month: string; revenue: number; expenses: number }

export async function getDashboardData(year = todayCairo().getUTCFullYear()) {
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const yearEnd = new Date(Date.UTC(year, 11, 31));
  const today = todayCairo();
  const in30 = new Date(today.getTime() + 30 * 86_400_000);

  const cashAccounts = await prisma.cashAccount.findMany({ where: { isActive: true }, select: { accountId: true } });
  const cashAgg = await prisma.journalLine.aggregate({
    where: { accountId: { in: cashAccounts.map((c) => c.accountId) }, entry: VERIFIED },
    _sum: { debit: true, credit: true },
  });

  const [receivables, payables, livestock, stockAgg, monthly, animalsBySpecies, species, items, expiring, unverifiedEntries, unverifiedAnimals, entryCount] =
    await Promise.all([
      balanceBySystemKeys(["ACCOUNTS_RECEIVABLE"]),
      balanceBySystemKeys(["ACCOUNTS_PAYABLE"], true),
      balanceBySystemKeys(["LIVESTOCK"]),
      prisma.stockBalance.aggregate({ _sum: { totalValue: true } }),
      prisma.$queryRaw<{ month: number; type: string; amount: string }[]>`
        SELECT EXTRACT(MONTH FROM e."entryDate")::int AS month, a."type"::text AS type,
               SUM(CASE WHEN a."type" = 'REVENUE' THEN l."credit" - l."debit" ELSE l."debit" - l."credit" END)::text AS amount
        FROM "journal_lines" l
        JOIN "journal_entries" e ON e."id" = l."entryId"
        JOIN "accounts" a ON a."id" = l."accountId"
        WHERE e."verification" = 'VERIFIED' AND a."type" IN ('REVENUE','EXPENSE')
          AND e."entryDate" BETWEEN ${yearStart} AND ${yearEnd}
        GROUP BY 1, 2 ORDER BY 1`,
      prisma.animal.groupBy({ by: ["speciesId"], where: { status: "ACTIVE", deletedAt: null }, _count: true }),
      prisma.species.findMany({ where: { deletedAt: null } }),
      prisma.inventoryItem.findMany({
        where: { deletedAt: null, isActive: true, minStock: { gt: 0 } },
        select: { id: true, name: true, nameAr: true, minStock: true, unit: true, balances: { select: { quantity: true } } },
      }),
      prisma.inventoryLot.count({ where: { quantity: { gt: 0 }, expiryDate: { lte: in30 } } }),
      prisma.journalEntry.count({ where: { verification: "UNVERIFIED" } }),
      prisma.animal.count({ where: { verification: "UNVERIFIED", deletedAt: null } }),
      prisma.journalEntry.count(),
    ]);

  const months: MonthPoint[] = Array.from({ length: 12 }, (_, i) => ({ month: String(i + 1).padStart(2, "0"), revenue: 0, expenses: 0 }));
  let revenueYtd = d(0), expensesYtd = d(0);
  for (const row of monthly) {
    const amount = d(row.amount);
    const point = months[row.month - 1];
    if (row.type === "REVENUE") { point.revenue = amount.toNumber(); revenueYtd = revenueYtd.plus(amount); }
    else { point.expenses = amount.toNumber(); expensesYtd = expensesYtd.plus(amount); }
  }

  const speciesById = new Map(species.map((s) => [s.id, s]));
  const lowStock = items
    .map((i) => ({ ...i, qty: i.balances.reduce((a, b) => a.plus(d(b.quantity)), d(0)) }))
    .filter((i) => i.qty.lt(d(i.minStock)));

  return {
    year,
    hasEntries: entryCount > 0,
    cash: d(cashAgg._sum.debit).minus(d(cashAgg._sum.credit)),
    receivables,
    payables,
    livestockInvestment: livestock,
    inventoryValue: d(stockAgg._sum.totalValue),
    revenueYtd,
    expensesYtd,
    netYtd: revenueYtd.minus(expensesYtd),
    months,
    animals: animalsBySpecies.map((g) => ({ species: speciesById.get(g.speciesId)!, count: g._count })),
    totalAnimals: animalsBySpecies.reduce((a, g) => a + g._count, 0),
    lowStock,
    expiringLots: expiring,
    unverified: unverifiedEntries + unverifiedAnimals,
  };
}
