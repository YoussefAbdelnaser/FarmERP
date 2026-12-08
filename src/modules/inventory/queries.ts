import "server-only";
import { prisma } from "@/core/db";
import { d, type Decimal } from "@/core/money";
import { daysOfStockRemaining } from "@/core/inventory/wac";
import { todayCairo } from "@/core/dates";

/** Average daily use of each item over the last `days` days (feeding + issues). */
export async function averageDailyUse(days = 30): Promise<Map<string, Decimal>> {
  const since = new Date(todayCairo().getTime() - days * 86_400_000);
  const rows = await prisma.inventoryTransactionLine.groupBy({
    by: ["itemId"],
    where: { quantity: { lt: 0 }, transaction: { txnDate: { gte: since }, type: { in: ["FEEDING", "CONSUMPTION", "VET_USE", "FIELD_USE"] } } },
    _sum: { quantity: true },
  });
  return new Map(rows.map((r) => [r.itemId, d(r._sum.quantity).neg().div(days)]));
}

export interface ItemRow {
  id: string; sku: string; name: string; nameAr: string | null; unit: string; categoryId: string; categoryKey: string;
  categoryName: string; categoryNameAr: string | null; isFeed: boolean; quantity: Decimal; avgCost: Decimal; value: Decimal;
  minStock: Decimal; low: boolean; lastPurchasePrice: Decimal | null; dailyUse: Decimal | null; daysLeft: Decimal | null; ingredientId: string | null;
}

export async function listItems(filter: { feedOnly?: boolean } = {}): Promise<ItemRow[]> {
  const [items, use] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: { deletedAt: null, ...(filter.feedOnly ? { category: { isFeed: true } } : {}) },
      include: { category: true, balances: true, feedIngredient: { select: { id: true } } },
      orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
    }),
    averageDailyUse(),
  ]);
  return items.map((i) => {
    const quantity = i.balances.reduce((a, b) => a.plus(d(b.quantity)), d(0));
    const value = i.balances.reduce((a, b) => a.plus(d(b.totalValue)), d(0));
    const daily = use.get(i.id) ?? null;
    return {
      id: i.id, sku: i.sku, name: i.name, nameAr: i.nameAr, unit: i.unit, categoryId: i.categoryId, categoryKey: i.category.key,
      categoryName: i.category.name, categoryNameAr: i.category.nameAr, isFeed: i.category.isFeed,
      quantity, value, avgCost: quantity.gt(0) ? value.div(quantity) : d(i.balances[0]?.avgCost ?? 0),
      minStock: d(i.minStock), low: d(i.minStock).gt(0) && quantity.lt(d(i.minStock)),
      lastPurchasePrice: i.lastPurchasePrice ? d(i.lastPurchasePrice) : null,
      dailyUse: daily, daysLeft: daily ? daysOfStockRemaining(quantity, daily) : null, ingredientId: i.feedIngredient?.id ?? null,
    };
  });
}

export async function getItem(id: string) {
  const item = await prisma.inventoryItem.findFirst({
    where: { id, deletedAt: null },
    include: { category: true, feedIngredient: true, balances: true },
  });
  if (!item) return null;
  const movements = await prisma.inventoryTransactionLine.findMany({
    where: { itemId: id },
    include: { transaction: true, costCenter: true },
    orderBy: [{ transaction: { txnDate: "desc" } }, { transaction: { createdAt: "desc" } }],
    take: 200,
  });
  return { item, movements };
}

export const formOptions = async () => {
  const [categories, items, suppliers, cashAccounts, groups, species, breeds] = await Promise.all([
    prisma.inventoryCategory.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
    prisma.inventoryItem.findMany({ where: { deletedAt: null, isActive: true }, include: { balances: true, category: true }, orderBy: { name: "asc" } }),
    prisma.supplier.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
    prisma.cashAccount.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    prisma.animalGroup.findMany({ where: { deletedAt: null, status: "ACTIVE" }, orderBy: { code: "asc" } }),
    prisma.species.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
    prisma.breed.findMany({ where: { deletedAt: null }, orderBy: { name: "asc" } }),
  ]);
  return {
    categories: categories.map((c) => ({ id: c.id, key: c.key, name: c.name, nameAr: c.nameAr, isFeed: c.isFeed })),
    items: items.map((i) => {
      const q = i.balances.reduce((a, b) => a.plus(d(b.quantity)), d(0));
      const v = i.balances.reduce((a, b) => a.plus(d(b.totalValue)), d(0));
      return { id: i.id, sku: i.sku, name: i.name, nameAr: i.nameAr, unit: i.unit, isFeed: i.category.isFeed, stock: q.toFixed(3), avgCost: (q.gt(0) ? v.div(q) : d(0)).toFixed(4) };
    }),
    suppliers: suppliers.map((s) => ({ id: s.id, name: s.name })),
    cashAccounts: cashAccounts.map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
    groups: groups.map((g) => ({ id: g.id, code: g.code, name: g.name, speciesId: g.speciesId })),
    species: species.map((s) => ({ id: s.id, key: s.key, name: s.name, nameAr: s.nameAr })),
    breeds: breeds.map((b) => ({ id: b.id, speciesId: b.speciesId, name: b.name })),
  };
};
export type FormOptions = Awaited<ReturnType<typeof formOptions>>;
