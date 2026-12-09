import { Prisma } from "@/generated/prisma/client";
import type { Tx } from "@/core/db";
import { prisma } from "@/core/db";
import { d, type Decimal } from "@/core/money";

type Client = Tx | typeof prisma;

/**
 * Accumulated cost per animal (derived, never stored):
 *   acquisition cost (its purchase price)
 * + every group-level cost posted to the LIVESTOCK account of a group the animal belonged to,
 *   split equally among the animals that were in that group on the cost's date.
 * Transfers and sales are excluded here because they only move or release costs already counted.
 */
const EXCLUDED_SOURCES = ["PURCHASE", "ANIMAL_TRANSFER", "SALE", "ANIMAL_DEATH"];

export async function allocatedGroupCosts(
  db: Client,
  opts: { animalIds?: string[]; asOf?: Date; includeUnverified?: boolean } = {},
): Promise<Map<string, Decimal>> {
  const asOf = opts.asOf ?? new Date("9999-12-31");
  const animalFilter = opts.animalIds?.length
    ? Prisma.sql`AND p."animalId" IN (${Prisma.join(opts.animalIds.map((id) => Prisma.sql`${id}::uuid`))})`
    : Prisma.empty;
  const verification = opts.includeUnverified ? Prisma.empty : Prisma.sql`AND e."verification" = 'VERIFIED'`;
  const rows = await db.$queryRaw<{ animalId: string; amount: string }[]>`
    WITH costs AS (
      SELECT cc."groupId" AS "groupId", e."entryDate" AS day, SUM(l."debit" - l."credit") AS amount
      FROM "journal_lines" l
      JOIN "journal_entries" e ON e."id" = l."entryId"
      JOIN "accounts" a ON a."id" = l."accountId"
      JOIN "cost_centers" cc ON cc."id" = l."costCenterId"
      WHERE a."systemKey" = 'LIVESTOCK' AND cc."groupId" IS NOT NULL
        AND e."sourceType"::text NOT IN (${Prisma.join(EXCLUDED_SOURCES)})
        AND e."entryDate" <= ${asOf} ${verification}
      GROUP BY 1, 2
    ),
    present AS (
      SELECT c."groupId", c.day, c.amount, m."animalId"
      FROM costs c
      JOIN "animal_group_memberships" m ON m."groupId" = c."groupId"
        AND m."fromDate" <= c.day AND (m."toDate" IS NULL OR m."toDate" > c.day)
    ),
    heads AS (SELECT "groupId", day, COUNT(*) AS n FROM present GROUP BY 1, 2)
    SELECT p."animalId" AS "animalId", SUM(p.amount / h.n)::text AS amount
    FROM present p JOIN heads h ON h."groupId" = p."groupId" AND h.day = p.day
    WHERE TRUE ${animalFilter}
    GROUP BY p."animalId"`;
  return new Map(rows.map((r) => [r.animalId, d(r.amount)]));
}

/** Purchase price + allocated group costs, per animal. */
export async function animalTotalCosts(db: Client, animalIds: string[], opts: { asOf?: Date; includeUnverified?: boolean } = {}) {
  const [animals, allocated] = await Promise.all([
    db.animal.findMany({ where: { id: { in: animalIds } }, select: { id: true, purchasePrice: true } }),
    allocatedGroupCosts(db, { animalIds, ...opts }),
  ]);
  return new Map(animals.map((a) => {
    const acquisition = d(a.purchasePrice);
    const operating = allocated.get(a.id) ?? d(0);
    return [a.id, { acquisition, operating, total: acquisition.plus(operating) }];
  }));
}

/**
 * An animal's share of group feed, by ingredient: each day's feeding cost of every group the animal was in,
 * split equally among the animals present that day (the same rule as allocatedGroupCosts, so the feed part
 * here plus "other" equals the animal's operating cost). Feeding entries are always verified.
 */
export async function animalFeedByIngredient(db: Client, animalId: string): Promise<{ ingredientId: string; name: string; nameAr: string | null; kg: Decimal; cost: Decimal }[]> {
  const rows = await db.$queryRaw<{ ingredientId: string; name: string; nameAr: string | null; kg: string; cost: string }[]>`
    WITH feed AS (
      SELECT r."groupId", r."feedDate" AS day, l."ingredientId", SUM(l."actualQty") AS kg, SUM(COALESCE(l."totalCost", 0)) AS cost
      FROM "feeding_run_lines" l JOIN "feeding_runs" r ON r."id" = l."runId"
      WHERE r."groupId" IN (SELECT "groupId" FROM "animal_group_memberships" WHERE "animalId" = ${animalId}::uuid)
      GROUP BY 1, 2, 3
    ),
    heads AS (
      SELECT g."groupId", g.day, COUNT(*) AS n
      FROM (SELECT DISTINCT "groupId", day FROM feed) g
      JOIN "animal_group_memberships" m ON m."groupId" = g."groupId" AND m."fromDate" <= g.day AND (m."toDate" IS NULL OR m."toDate" > g.day)
      GROUP BY 1, 2
    )
    SELECT f."ingredientId" AS "ingredientId", i."name", i."nameAr",
      SUM(f.kg / h.n)::text AS kg, SUM(f.cost / h.n)::text AS cost
    FROM feed f
    JOIN heads h ON h."groupId" = f."groupId" AND h.day = f.day
    JOIN "animal_group_memberships" m ON m."animalId" = ${animalId}::uuid AND m."groupId" = f."groupId"
      AND m."fromDate" <= f.day AND (m."toDate" IS NULL OR m."toDate" > f.day)
    JOIN "feed_ingredients" fi ON fi."id" = f."ingredientId"
    JOIN "inventory_items" i ON i."id" = fi."itemId"
    GROUP BY 1, 2, 3
    ORDER BY i."name"`;
  return rows.map((r) => ({ ingredientId: r.ingredientId, name: r.name, nameAr: r.nameAr, kg: d(r.kg), cost: d(r.cost) }));
}
