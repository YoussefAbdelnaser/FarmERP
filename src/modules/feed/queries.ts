import "server-only";
import { prisma } from "@/core/db";
import { d } from "@/core/money";

export async function listPlans() {
  return prisma.feedingPlan.findMany({
    include: { group: true, phases: { include: { items: { include: { ingredient: { include: { item: true } } } } }, orderBy: { sequence: "asc" } } },
    orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
  });
}

export async function getPlan(id: string) {
  return prisma.feedingPlan.findUnique({
    where: { id },
    include: { group: true, phases: { include: { items: true }, orderBy: { sequence: "asc" } } },
  });
}

export async function ingredientOptions() {
  const rows = await prisma.feedIngredient.findMany({ include: { item: { include: { balances: true } } }, orderBy: { item: { name: "asc" } } });
  return rows.filter((r) => !r.item.deletedAt).map((r) => ({
    id: r.id, itemId: r.itemId, name: r.item.name, nameAr: r.item.nameAr, unit: r.item.unit,
    stock: r.item.balances.reduce((a, b) => a.plus(d(b.quantity)), d(0)).toFixed(3),
  }));
}

export async function recentRuns(groupId?: string, take = 60) {
  return prisma.feedingRun.findMany({
    where: groupId ? { groupId } : {},
    include: { group: true, lines: { include: { ingredient: { include: { item: true } } } } },
    orderBy: [{ feedDate: "desc" }, { createdAt: "desc" }],
    take,
  });
}
