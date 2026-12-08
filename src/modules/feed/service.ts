import { z } from "zod";
import type { Tx } from "@/core/db";
import { DomainError } from "@/core/errors";
import { d, qty, cost, money, roundQty } from "@/core/money";
import { daysBetween, formatDate, todayCairo } from "@/core/dates";
import { writeAudit } from "@/core/audit";
import { claimIdempotencyKey, completeIdempotencyKey } from "@/core/idempotency";
import { postJournalEntry } from "@/core/ledger/post";
import type { DraftLine } from "@/core/ledger/validate";
import { postInventoryMovement } from "@/core/inventory/engine";
import { kgPerUnit } from "@/core/units";
import { groupCostCenterId } from "../shared/cost-centers";
import { can, type ServiceContext } from "../shared/context";
import { zDate, zDecimal, zId, zOptText } from "../shared/schemas";

export const PlanInput = z.object({
  groupId: zId,
  name: z.string().trim().min(1).max(100),
  notes: zOptText(1000),
  phases: z.array(z.object({
    name: z.string().trim().min(1).max(100),
    startDate: zDate,
    endDate: zDate.optional(),
    feedingsPerDay: z.coerce.number().int().min(1).max(6).default(2),
    items: z.array(z.object({ ingredientId: zId, qtyPerHeadPerDay: zDecimal({ dp: 3, min0: true }) })).min(1).max(30),
  })).min(1).max(24),
});

/**
 * Save a phased feeding plan for a group. Phases must not overlap; the last phase may be open-ended.
 * Editing a plan never changes past feeding runs (each run keeps its own planned quantities).
 * A group has one active plan: saving a new plan deactivates the previous one.
 */
export async function savePlan(tx: Tx, ctx: ServiceContext, raw: z.input<typeof PlanInput>, planId?: string) {
  const input = PlanInput.parse(raw);
  const phases = [...input.phases].sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
  for (const [i, p] of phases.entries()) {
    if (p.endDate && p.endDate < p.startDate) throw new DomainError("PHASE_DATES", `${p.name}: end date is before start date`);
    const next = phases[i + 1];
    if (next) {
      if (!p.endDate) throw new DomainError("PHASE_OPEN", `${p.name}: only the last phase can be open-ended`);
      if (next.startDate <= p.endDate) throw new DomainError("PHASE_OVERLAP", `${p.name} overlaps ${next.name}`);
    }
    const ids = p.items.map((x) => x.ingredientId);
    if (new Set(ids).size !== ids.length) throw new DomainError("DUPLICATE_INGREDIENT", `${p.name}: an ingredient is listed twice`);
  }
  const startDate = phases[0].startDate;
  const endDate = phases.at(-1)!.endDate ?? null;

  let plan;
  if (planId) {
    plan = await tx.feedingPlan.update({ where: { id: planId }, data: { name: input.name, notes: input.notes ?? null, startDate, endDate } });
    // Runs reference phases; detach them before replacing the phases (runs keep their own quantities).
    const oldPhases = await tx.feedingPlanPhase.findMany({ where: { planId }, select: { id: true } });
    await tx.feedingRun.updateMany({ where: { phaseId: { in: oldPhases.map((p) => p.id) } }, data: { phaseId: null } });
    await tx.feedingPlanPhase.deleteMany({ where: { planId } });
  } else {
    await tx.feedingPlan.updateMany({ where: { groupId: input.groupId, isActive: true }, data: { isActive: false } });
    plan = await tx.feedingPlan.create({ data: { groupId: input.groupId, name: input.name, notes: input.notes ?? null, startDate, endDate, isActive: true } });
  }
  for (const [i, p] of phases.entries()) {
    await tx.feedingPlanPhase.create({
      data: {
        planId: plan.id, sequence: i + 1, name: p.name, startDate: p.startDate, endDate: p.endDate ?? null, feedingsPerDay: p.feedingsPerDay,
        items: { create: p.items.map((x) => ({ ingredientId: x.ingredientId, qtyPerHeadPerDay: qty(x.qtyPerHeadPerDay) })) },
      },
    });
  }
  await writeAudit(tx, { userId: ctx.userId, action: planId ? "update" : "create", entityType: "FeedingPlan", entityId: plan.id, after: input });
  return plan;
}

/** Animals in a group on a date (membership covering that day). */
export async function headCountOn(tx: Tx, groupId: string, date: Date): Promise<number> {
  return tx.animalGroupMembership.count({
    where: { groupId, fromDate: { lte: date }, OR: [{ toDate: null }, { toDate: { gt: date } }] },
  });
}

/** What the active plan says the group should eat on a date: head count × quantity per head. */
export async function plannedFeeding(tx: Tx, groupId: string, date: Date) {
  const headCount = await headCountOn(tx, groupId, date);
  const phase = await tx.feedingPlanPhase.findFirst({
    where: { plan: { groupId, isActive: true }, startDate: { lte: date }, OR: [{ endDate: null }, { endDate: { gte: date } }] },
    include: { items: { include: { ingredient: { include: { item: { include: { balances: true } } } } } } },
  });
  const lines = (phase?.items ?? []).map((it) => {
    // Plans are in kg; show stock and cost per kg too, whatever unit the item is kept in.
    const f = kgPerUnit(it.ingredient.item.unit);
    const stock = it.ingredient.item.balances.reduce((a, b) => a.plus(d(b.quantity)), d(0)).times(f);
    const avg = d(it.ingredient.item.balances.find((b) => d(b.quantity).gt(0))?.avgCost ?? it.ingredient.item.lastPurchasePrice ?? 0).div(f);
    return {
      ingredientId: it.ingredientId,
      itemId: it.ingredient.itemId,
      name: it.ingredient.item.name,
      nameAr: it.ingredient.item.nameAr,
      perHead: d(it.qtyPerHeadPerDay),
      plannedQty: roundQty(d(it.qtyPerHeadPerDay).times(headCount)),
      stock,
      avgCost: d(avg),
    };
  });
  return { headCount, phase: phase ? { id: phase.id, name: phase.name } : null, lines };
}

export const FeedingRunInput = z.object({
  groupId: zId,
  date: zDate,
  session: z.string().trim().min(1).max(20).default("DAY"),
  lines: z.array(z.object({
    ingredientId: zId,
    plannedQty: zDecimal({ dp: 3, min0: true }),
    actualQty: zDecimal({ dp: 3, min0: true }),
  })).min(1).max(30),
  notes: zOptText(500),
  overrideReason: zOptText(300),
  idempotencyKey: z.string().max(100).optional(),
});

/**
 * Feeding run (section 19 workflow): confirm actual quantities, deduct them from stock at
 * weighted-average cost, record planned vs actual, and add the cost to the group (capitalised
 * in the livestock asset). One run per group, date and session.
 */
export async function postFeedingRun(tx: Tx, ctx: ServiceContext, raw: z.input<typeof FeedingRunInput>) {
  const input = FeedingRunInput.parse(raw);
  const claim = await claimIdempotencyKey(tx, input.idempotencyKey, "feeding_run");
  if (claim.duplicate) return tx.feedingRun.findUniqueOrThrow({ where: { id: claim.resultId! } });
  if (input.date > todayCairo()) throw new DomainError("FUTURE_DATE", "Feeding cannot be recorded for a future date");

  const group = await tx.animalGroup.findUniqueOrThrow({ where: { id: input.groupId } });
  const existing = await tx.feedingRun.findUnique({ where: { groupId_feedDate_session: { groupId: group.id, feedDate: input.date, session: input.session } } });
  if (existing) throw new DomainError("DUPLICATE_RUN", `Feeding for ${group.code} on ${formatDate(input.date)} is already recorded`);
  const headCount = await headCountOn(tx, group.id, input.date);
  if (headCount === 0) throw new DomainError("NO_ANIMALS", `Group ${group.code} has no animals on ${formatDate(input.date)}`);

  const plan = await plannedFeeding(tx, group.id, input.date);
  const ccId = await groupCostCenterId(tx, group.id);
  const ingredients = await tx.feedIngredient.findMany({ where: { id: { in: input.lines.map((l) => l.ingredientId) } }, include: { item: true } });
  const byId = new Map(ingredients.map((i) => [i.id, i]));
  if (byId.size !== new Set(input.lines.map((l) => l.ingredientId)).size) throw new DomainError("INGREDIENT_NOT_FOUND", "Unknown feed ingredient");

  const run = await tx.feedingRun.create({
    data: {
      groupId: group.id, phaseId: plan.phase?.id ?? null, feedDate: input.date, session: input.session, headCount,
      status: "POSTED", notes: input.notes ?? null, createdById: ctx.userId,
    },
  });

  // Quantities here are kg; convert to the item's stock unit (e.g. tons) before deducting.
  const consumed = input.lines
    .map((l) => ({ l, ing: byId.get(l.ingredientId)! }))
    .map(({ l, ing }) => ({ itemId: ing.itemId, stockQty: roundQty(d(l.actualQty).div(kgPerUnit(ing.item.unit))) }))
    .filter((x) => x.stockQty.gt(0));
  let movement = null;
  if (consumed.length > 0) {
    movement = await postInventoryMovement(tx, {
      type: "FEEDING", date: input.date, sourceType: "FEEDING_RUN", sourceId: run.id, userId: ctx.userId,
      notes: `Feeding ${group.code} ${formatDate(input.date)}`,
      allowNegative: !!input.overrideReason && can(ctx, "stock.override_negative"),
      lines: consumed.map((x) => ({
        itemId: x.itemId, quantity: x.stockQty.neg(), costCenterId: ccId,
        negativeOverrideReason: input.overrideReason,
      })),
    });
  }
  const costByItem = new Map((movement?.lines ?? []).map((l) => [l.itemId, l]));
  const journal: DraftLine[] = [];
  let total = d(0);
  for (const l of input.lines) {
    const ing = byId.get(l.ingredientId)!;
    const m = costByItem.get(ing.itemId);
    const lineCost = m ? m.totalCost.abs() : d(0);
    await tx.feedingRunLine.create({
      data: {
        runId: run.id, ingredientId: ing.id, plannedQty: qty(l.plannedQty), actualQty: qty(l.actualQty),
        unitCost: m ? cost(d(m.unitCost).div(kgPerUnit(ing.item.unit))) : null, totalCost: m ? money(lineCost) : null,
      },
    });
    if (m && lineCost.gt(0)) {
      journal.push({ accountId: m.inventoryAccountId, credit: lineCost, memo: ing.item.name });
      total = total.plus(lineCost);
    }
  }
  if (total.gt(0)) {
    journal.push({ accountKey: "LIVESTOCK", debit: total, costCenterId: ccId, memo: `Feed ${group.code}` });
    const entry = await postJournalEntry(tx, {
      date: input.date, description: `Feeding ${group.code} ${formatDate(input.date)}`, sourceType: "FEEDING_RUN", sourceId: run.id,
      userId: ctx.userId, lines: journal,
    });
    await tx.feedingRun.update({ where: { id: run.id }, data: { journalEntryId: entry.id, inventoryTxnId: movement?.transaction.id ?? null } });
  } else if (movement) {
    await tx.feedingRun.update({ where: { id: run.id }, data: { inventoryTxnId: movement.transaction.id } });
  }
  await completeIdempotencyKey(tx, input.idempotencyKey, run.id);
  return run;
}

export const BackfillInput = z.object({
  groupId: zId,
  from: zDate,
  to: zDate,
});

/**
 * Record feeding for a range of past days exactly as planned (actual = planned), skipping days
 * already recorded. For catching up from paper records when no deviations were noted.
 */
export async function backfillFeedingByPlan(tx: Tx, ctx: ServiceContext, raw: z.input<typeof BackfillInput>) {
  const input = BackfillInput.parse(raw);
  const days = daysBetween(input.from, input.to);
  if (days < 0) throw new DomainError("DATE_RANGE", "The end date is before the start date");
  if (days > 366) throw new DomainError("DATE_RANGE", "Backfill at most one year at a time");
  if (input.to > todayCairo()) throw new DomainError("FUTURE_DATE", "The range cannot include future dates");
  let posted = 0, skipped = 0;
  for (let i = 0; i <= days; i++) {
    const date = new Date(input.from.getTime() + i * 86_400_000);
    const exists = await tx.feedingRun.findFirst({ where: { groupId: input.groupId, feedDate: date } });
    const plan = await plannedFeeding(tx, input.groupId, date);
    if (exists || plan.headCount === 0 || plan.lines.length === 0) { skipped++; continue; }
    await postFeedingRun(tx, ctx, {
      groupId: input.groupId, date, notes: "Recorded from feeding plan",
      lines: plan.lines.map((l) => ({ ingredientId: l.ingredientId, plannedQty: l.plannedQty.toFixed(3), actualQty: l.plannedQty.toFixed(3) })),
    });
    posted++;
  }
  return { posted, skipped };
}
