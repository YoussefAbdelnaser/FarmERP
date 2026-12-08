import { z } from "zod";
import type { Tx } from "@/core/db";
import { DomainError } from "@/core/errors";
import { d, cost, qty, roundMoney } from "@/core/money";
import { todayCairo, formatDate } from "@/core/dates";
import { writeAudit } from "@/core/audit";
import { claimIdempotencyKey, completeIdempotencyKey } from "@/core/idempotency";
import { postJournalEntry } from "@/core/ledger/post";
import { groupCostCenterId } from "../shared/cost-centers";
import type { ServiceContext } from "../shared/context";
import { zDate, zDecimal, zId, zInt, zOptText } from "../shared/schemas";
import { animalTotalCosts } from "./costs";

export const GroupInput = z.object({
  code: z.string().trim().min(1).max(30),
  name: z.string().trim().min(1).max(100),
  speciesId: zId,
  startDate: zDate,
  projectedSaleDate: zDate.optional(),
  expectedPricePerKg: zDecimal({ dp: 4, min0: true }).optional(),
  notes: zOptText(1000),
});

export async function saveGroup(tx: Tx, ctx: ServiceContext, raw: z.input<typeof GroupInput>, groupId?: string) {
  const input = GroupInput.parse(raw);
  const data = {
    code: input.code, name: input.name, speciesId: input.speciesId, startDate: input.startDate,
    projectedSaleDate: input.projectedSaleDate ?? null,
    expectedPricePerKg: input.expectedPricePerKg ? cost(input.expectedPricePerKg) : null, notes: input.notes ?? null,
  };
  const before = groupId ? await tx.animalGroup.findUniqueOrThrow({ where: { id: groupId } }) : null;
  if (before && before.speciesId !== input.speciesId && (await tx.animalGroupMembership.count({ where: { groupId } })) > 0) {
    throw new DomainError("SPECIES_LOCKED", "The species cannot change once the group has animals");
  }
  const group = groupId ? await tx.animalGroup.update({ where: { id: groupId }, data }) : await tx.animalGroup.create({ data });
  await groupCostCenterId(tx, group.id);
  await writeAudit(tx, { userId: ctx.userId, action: groupId ? "update" : "create", entityType: "AnimalGroup", entityId: group.id, before, after: group });
  return group;
}

export const AnimalUpdateInput = z.object({
  tag: z.string().trim().min(1).max(40),
  breedId: zId.optional().nullable(),
  sex: z.enum(["MALE", "FEMALE"]),
  birthDate: zDate.optional().nullable(),
  estimatedAgeMonths: zInt({ min: 0, max: 400 }),
  notes: zOptText(2000),
});

/** Edit descriptive fields. Purchase data, weights and costs change only through their own workflows. */
export async function updateAnimal(tx: Tx, ctx: ServiceContext, animalId: string, raw: z.input<typeof AnimalUpdateInput>) {
  const input = AnimalUpdateInput.parse(raw);
  const before = await tx.animal.findUniqueOrThrow({ where: { id: animalId } });
  if (input.tag !== before.tag) {
    const clash = await tx.animal.findFirst({ where: { speciesId: before.speciesId, tag: input.tag, deletedAt: null, NOT: { id: animalId } } });
    if (clash) throw new DomainError("DUPLICATE_TAG", `Ear tag ${input.tag} is already used`);
  }
  const after = await tx.animal.update({
    where: { id: animalId },
    data: {
      tag: input.tag, breedId: input.breedId ?? null, sex: input.sex, birthDate: input.birthDate ?? null,
      estimatedAgeMonths: input.estimatedAgeMonths ?? null, notes: input.notes ?? null,
    },
  });
  await writeAudit(tx, { userId: ctx.userId, action: "update", entityType: "Animal", entityId: animalId, before, after });
  return after;
}

export const WeighInInput = z.object({
  date: zDate,
  method: z.enum(["SCALE", "ESTIMATE"]).default("SCALE"),
  entries: z.array(z.object({ animalId: zId, weightKg: zDecimal({ dp: 3, positive: true }), notes: zOptText(300) })).min(1).max(1000),
});

/**
 * Bulk weigh-in: one weight per animal for the date. Re-entering a date replaces that
 * day's weight (the old value is kept in the audit log).
 */
export async function recordWeighIn(tx: Tx, ctx: ServiceContext, raw: z.input<typeof WeighInInput>) {
  const input = WeighInInput.parse(raw);
  if (input.date > todayCairo()) throw new DomainError("FUTURE_DATE", "Weights cannot be recorded for a future date");
  const ids = input.entries.map((e) => e.animalId);
  if (new Set(ids).size !== ids.length) throw new DomainError("DUPLICATE_ANIMAL", "An animal appears twice in this weigh-in");
  const animals = await tx.animal.findMany({ where: { id: { in: ids } } });
  const byId = new Map(animals.map((a) => [a.id, a]));
  let saved = 0;
  for (const e of input.entries) {
    const a = byId.get(e.animalId);
    if (!a || a.deletedAt) throw new DomainError("ANIMAL_NOT_FOUND", "Animal not found");
    if (a.purchaseDate && input.date < a.purchaseDate) {
      throw new DomainError("BEFORE_ARRIVAL", `${a.tag}: the date is before the animal arrived (${formatDate(a.purchaseDate)})`, { tag: a.tag });
    }
    if (a.status !== "ACTIVE" && a.statusDate && input.date > a.statusDate) {
      throw new DomainError("NOT_ACTIVE", `${a.tag} is no longer on the farm`, { tag: a.tag });
    }
    const w = d(e.weightKg);
    if (w.gt(2000)) throw new DomainError("WEIGHT_RANGE", `${a.tag}: ${e.weightKg} kg looks wrong`, { tag: a.tag });
    const existing = await tx.animalWeight.findUnique({ where: { animalId_weighDate: { animalId: a.id, weighDate: input.date } } });
    if (existing) {
      await tx.animalWeight.update({ where: { id: existing.id }, data: { weightKg: qty(w), method: input.method, notes: e.notes ?? existing.notes } });
      await writeAudit(tx, { userId: ctx.userId, action: "update", entityType: "AnimalWeight", entityId: existing.id,
        before: { weightKg: existing.weightKg.toString() }, after: { weightKg: qty(w) } });
    } else {
      await tx.animalWeight.create({
        data: { animalId: a.id, weighDate: input.date, weightKg: qty(w), method: input.method, verification: "VERIFIED", notes: e.notes ?? null, createdById: ctx.userId },
      });
    }
    saved++;
  }
  return { saved };
}

export const TransferInput = z.object({
  animalIds: z.array(zId).min(1).max(500),
  toGroupId: zId,
  date: zDate,
  reason: z.string().trim().min(2).max(300),
  idempotencyKey: z.string().max(100).optional(),
});

/**
 * Move animals to another group. History is kept (the old membership is closed, a new one opened)
 * and each animal's accumulated cost moves with it to the new group's cost centre.
 */
export async function transferAnimals(tx: Tx, ctx: ServiceContext, raw: z.input<typeof TransferInput>) {
  const input = TransferInput.parse(raw);
  const claim = await claimIdempotencyKey(tx, input.idempotencyKey, "transfer");
  if (claim.duplicate) return { moved: 0 };
  const to = await tx.animalGroup.findUniqueOrThrow({ where: { id: input.toGroupId } });
  if (to.status !== "ACTIVE") throw new DomainError("GROUP_CLOSED", `Group ${to.code} is closed`);
  const toCc = await groupCostCenterId(tx, to.id);
  const animals = await tx.animal.findMany({ where: { id: { in: input.animalIds } } });
  const costs = await animalTotalCosts(tx, input.animalIds, { asOf: new Date(input.date.getTime() - 86_400_000), includeUnverified: true });

  let moved = 0;
  for (const a of animals) {
    if (a.status !== "ACTIVE") throw new DomainError("NOT_ACTIVE", `${a.tag} is not active`);
    if (a.speciesId !== to.speciesId) throw new DomainError("SPECIES_MISMATCH", `${a.tag} is a different species from group ${to.code}`);
    if (a.currentGroupId === to.id) continue;
    const open = await tx.animalGroupMembership.findFirst({ where: { animalId: a.id, toDate: null } });
    if (open && input.date < open.fromDate) throw new DomainError("BEFORE_MEMBERSHIP", `${a.tag} joined its current group after this date`);
    if (open) await tx.animalGroupMembership.update({ where: { id: open.id }, data: { toDate: input.date } });
    await tx.animalGroupMembership.create({ data: { animalId: a.id, groupId: to.id, fromDate: input.date, reason: input.reason } });
    await tx.animal.update({ where: { id: a.id }, data: { currentGroupId: to.id } });

    const amount = roundMoney(costs.get(a.id)?.total ?? 0);
    if (open && amount.gt(0)) {
      const fromCc = await groupCostCenterId(tx, open.groupId);
      await postJournalEntry(tx, {
        date: input.date, description: `Transfer ${a.tag} to ${to.code}: ${input.reason}`, sourceType: "ANIMAL_TRANSFER", sourceId: a.id,
        userId: ctx.userId,
        lines: [
          { accountKey: "LIVESTOCK", debit: amount, costCenterId: toCc, memo: a.tag },
          { accountKey: "LIVESTOCK", credit: amount, costCenterId: fromCc, memo: a.tag },
        ],
      });
    }
    await writeAudit(tx, { userId: ctx.userId, action: "transfer", entityType: "Animal", entityId: a.id,
      before: { groupId: open?.groupId }, after: { groupId: to.id, cost: amount.toFixed(2) }, reason: input.reason });
    moved++;
  }
  await completeIdempotencyKey(tx, input.idempotencyKey, to.id);
  return { moved };
}

export const MarketPriceInput = z.object({
  speciesId: zId,
  effectiveDate: zDate,
  pricePerKg: zDecimal({ dp: 4, positive: true }),
  source: zOptText(200),
});

/** Word-of-mouth market price per kg live weight. Used only for ESTIMATED values. */
export async function setMarketPrice(tx: Tx, ctx: ServiceContext, raw: z.input<typeof MarketPriceInput>) {
  const input = MarketPriceInput.parse(raw);
  const row = await tx.marketPrice.upsert({
    where: { speciesId_effectiveDate: { speciesId: input.speciesId, effectiveDate: input.effectiveDate } },
    create: { speciesId: input.speciesId, effectiveDate: input.effectiveDate, pricePerKg: cost(input.pricePerKg), source: input.source ?? null },
    update: { pricePerKg: cost(input.pricePerKg), source: input.source ?? null },
  });
  await writeAudit(tx, { userId: ctx.userId, action: "set", entityType: "MarketPrice", entityId: row.id, after: row });
  return row;
}

export async function saveBreed(tx: Tx, speciesId: string, name: string) {
  const n = name.trim();
  if (!n) throw new DomainError("NAME_REQUIRED", "Breed name is required");
  return tx.breed.upsert({ where: { speciesId_name: { speciesId, name: n } }, create: { speciesId, name: n }, update: {} });
}

