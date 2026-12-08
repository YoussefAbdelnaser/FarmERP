import "server-only";
import { prisma } from "@/core/db";
import { d, type Decimal } from "@/core/money";
import { summariseWeights } from "@/core/calc/livestock";
import { todayCairo } from "@/core/dates";
import { animalTotalCosts } from "./costs";

/** Latest word-of-mouth price per kg for each species (as of a date). */
export async function latestMarketPrices(asOf = todayCairo()) {
  const rows = await prisma.marketPrice.findMany({ where: { effectiveDate: { lte: asOf } }, orderBy: { effectiveDate: "desc" } });
  const map = new Map<string, { pricePerKg: Decimal; date: Date }>();
  for (const r of rows) if (!map.has(r.speciesId)) map.set(r.speciesId, { pricePerKg: d(r.pricePerKg), date: r.effectiveDate });
  return map;
}

export interface AnimalRow {
  id: string; tag: string; sex: string; status: string; verification: string;
  speciesId: string; speciesKey: string; speciesName: string; speciesNameAr: string | null;
  groupId: string | null; groupCode: string | null; breed: string | null;
  purchaseDate: Date | null; arrivalWeight: Decimal | null; currentWeight: Decimal | null; lastWeighDate: Date | null;
  latestAdg: Decimal | null; lifetimeAdg: Decimal | null; daysOnFarm: number | null;
  acquisition: Decimal; operating: Decimal; totalCost: Decimal;
  costPerKgGained: Decimal | null; estimatedValue: Decimal | null; estimatedMargin: Decimal | null;
}

/**
 * Livestock register with performance and cost. Costs include unverified (historical) entries so the
 * owner sees the full picture while verifying; official reports use verified figures only.
 */
export async function listAnimals(filter: { groupId?: string; status?: "ACTIVE" | "ALL" } = {}): Promise<AnimalRow[]> {
  const animals = await prisma.animal.findMany({
    where: {
      deletedAt: null,
      ...(filter.status === "ALL" ? {} : { status: "ACTIVE" }),
      ...(filter.groupId ? { currentGroupId: filter.groupId } : {}),
    },
    include: { species: true, breed: true, currentGroup: true, weights: { orderBy: { weighDate: "asc" } } },
    orderBy: [{ currentGroup: { code: "asc" } }, { tag: "asc" }],
  });
  if (!animals.length) return [];
  const [costs, prices] = await Promise.all([
    animalTotalCosts(prisma, animals.map((a) => a.id), { includeUnverified: true }),
    latestMarketPrices(),
  ]);
  const today = todayCairo();
  return animals.map((a) => {
    const s = summariseWeights(a.weights.map((w) => ({ date: w.weighDate, weightKg: w.weightKg })), { startDate: a.purchaseDate, asOf: today });
    const c = costs.get(a.id) ?? { acquisition: d(0), operating: d(0), total: d(0) };
    const price = prices.get(a.speciesId)?.pricePerKg ?? (a.currentGroup?.expectedPricePerKg ? d(a.currentGroup.expectedPricePerKg) : null);
    const estimatedValue = price && s.currentWeight ? s.currentWeight.times(price) : null;
    return {
      id: a.id, tag: a.tag, sex: a.sex, status: a.status, verification: a.verification,
      speciesId: a.speciesId, speciesKey: a.species.key, speciesName: a.species.name, speciesNameAr: a.species.nameAr,
      groupId: a.currentGroupId, groupCode: a.currentGroup?.code ?? null, breed: a.breed?.name ?? null,
      purchaseDate: a.purchaseDate, arrivalWeight: s.firstWeight, currentWeight: s.currentWeight,
      lastWeighDate: a.weights.at(-1)?.weighDate ?? null,
      latestAdg: s.latestAdg, lifetimeAdg: s.lifetimeAdg, daysOnFarm: s.daysOnFeed,
      acquisition: c.acquisition, operating: c.operating, totalCost: c.total,
      costPerKgGained: s.totalGain && s.totalGain.gt(0) ? c.operating.div(s.totalGain) : null,
      estimatedValue, estimatedMargin: estimatedValue ? estimatedValue.minus(c.total) : null,
    };
  });
}

export interface GroupSummary {
  id: string; code: string; name: string; status: string; speciesId: string; speciesName: string; speciesNameAr: string | null;
  startDate: Date; projectedSaleDate: Date | null; heads: number; totalWeight: Decimal; avgWeight: Decimal | null;
  avgAdg: Decimal | null; totalCost: Decimal; estimatedValue: Decimal | null; hasPlan: boolean;
}

export async function listGroups(): Promise<GroupSummary[]> {
  const [groups, animals] = await Promise.all([
    prisma.animalGroup.findMany({ where: { deletedAt: null }, include: { species: true, feedingPlans: { where: { isActive: true }, select: { id: true } } }, orderBy: { code: "asc" } }),
    listAnimals(),
  ]);
  return groups.map((g) => {
    const members = animals.filter((a) => a.groupId === g.id);
    const weights = members.map((a) => a.currentWeight).filter((w): w is Decimal => !!w);
    const adgs = members.map((a) => a.lifetimeAdg).filter((w): w is Decimal => !!w);
    const values = members.map((a) => a.estimatedValue);
    const totalWeight = weights.reduce((x, y) => x.plus(y), d(0));
    return {
      id: g.id, code: g.code, name: g.name, status: g.status, speciesId: g.speciesId, speciesName: g.species.name, speciesNameAr: g.species.nameAr,
      startDate: g.startDate, projectedSaleDate: g.projectedSaleDate, heads: members.length, totalWeight,
      avgWeight: weights.length ? totalWeight.div(weights.length) : null,
      avgAdg: adgs.length ? adgs.reduce((x, y) => x.plus(y), d(0)).div(adgs.length) : null,
      totalCost: members.reduce((x, a) => x.plus(a.totalCost), d(0)),
      estimatedValue: values.length && values.every((v) => v) ? values.reduce((x, y) => x!.plus(y!), d(0)) : null,
      hasPlan: g.feedingPlans.length > 0,
    };
  });
}

export async function getAnimal(id: string) {
  const a = await prisma.animal.findFirst({
    where: { id, deletedAt: null },
    include: {
      species: true, breed: true, supplier: true, currentGroup: true,
      weights: { orderBy: { weighDate: "asc" } },
      memberships: { include: { group: true }, orderBy: { fromDate: "asc" } },
      statusEvents: { orderBy: { eventDate: "asc" } },
      purchaseLine: { include: { purchase: true } },
    },
  });
  if (!a) return null;
  const row = (await listAnimals({ status: "ALL" })).find((r) => r.id === id)!;
  return { animal: a, row };
}

export async function livestockSummary() {
  const animals = await listAnimals();
  const bySpecies = new Map<string, { name: string; nameAr: string | null; heads: number; weight: Decimal }>();
  for (const a of animals) {
    const s = bySpecies.get(a.speciesId) ?? { name: a.speciesName, nameAr: a.speciesNameAr, heads: 0, weight: d(0) };
    s.heads += 1;
    s.weight = s.weight.plus(a.currentWeight ?? 0);
    bySpecies.set(a.speciesId, s);
  }
  const weights = animals.map((a) => a.currentWeight).filter((w): w is Decimal => !!w);
  const adgs = animals.map((a) => a.lifetimeAdg).filter((w): w is Decimal => !!w);
  const totalWeight = weights.reduce((x, y) => x.plus(y), d(0));
  const values = animals.map((a) => a.estimatedValue).filter((w): w is Decimal => !!w);
  return {
    heads: animals.length,
    bySpecies: [...bySpecies.values()],
    totalWeight,
    avgWeight: weights.length ? totalWeight.div(weights.length) : null,
    avgAdg: adgs.length ? adgs.reduce((x, y) => x.plus(y), d(0)).div(adgs.length) : null,
    totalCost: animals.reduce((x, a) => x.plus(a.totalCost), d(0)),
    estimatedValue: values.length === animals.length && values.length ? values.reduce((x, y) => x.plus(y), d(0)) : null,
    dueWeighIn: animals.filter((a) => !a.lastWeighDate || a.lastWeighDate < new Date(Date.UTC(todayCairo().getUTCFullYear(), todayCairo().getUTCMonth(), 1))).length,
  };
}
